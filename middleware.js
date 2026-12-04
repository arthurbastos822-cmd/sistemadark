/**
 * middleware.js — Headers de segurança e rate limiting (sem autenticação).
 *
 * Sistema single-user: todas as rotas são públicas.
 * Apenas aplica headers de segurança e rate limiting em rotas sensíveis.
 */
import { NextResponse } from 'next/server'

// ── Contagem de requisições por IP para rate limiting edge (simples) ──
const rateLimitStore = new Map() // ip → { count, resetAt }
const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX = 120

function checkRateLimitEdge(ip) {
  const now = Date.now()
  let entry = rateLimitStore.get(ip)
  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS }
    rateLimitStore.set(ip, entry)
    return null
  }
  entry.count++
  if (entry.count > RATE_LIMIT_MAX) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000)
    return retryAfter
  }
  return null
}

// Limpeza periódica
setInterval(() => {
  const now = Date.now()
  for (const [ip, entry] of rateLimitStore) {
    if (now > entry.resetAt) rateLimitStore.delete(ip)
  }
}, 30_000)

// Rotas com rate limit mais estrito (expostas publicamente ou sensíveis)
const STRICT_RATE_LIMIT_PATHS = [
  '/api/oauth/google/',
  '/api/upload',
  '/api/export',
]

function isStrictRateLimited(path) {
  return STRICT_RATE_LIMIT_PATHS.some(prefix => path.startsWith(prefix))
}

// ── Headers de segurança ──
function securityHeaders(isProductionHttps) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'X-DNS-Prefetch-Control': 'off',
    'X-XSS-Protection': '0',
    'Surrogate-Control': 'no-store',
  }

  // CSP simplificado — compatível com sistema atual (inline scripts no client)
  headers['Content-Security-Policy'] =
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://*.googleapis.com https://*.youtube.com https://api.anthropic.com https://api.openai.com wss://*; media-src 'self' blob: data: https:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"

  if (isProductionHttps) {
    headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload'
  }

  return headers
}

export function middleware(request) {
  const { pathname } = request.nextUrl
  const isProductionHttps = process.env.NODE_ENV === 'production' && request.headers.get('x-forwarded-proto') === 'https'

  // Rate limiting para rotas sensíveis
  if (isStrictRateLimited(pathname)) {
    // Tenta obter IP real; fallback para conexão
    const forwarded = request.headers.get('x-forwarded-for')
    const ip = (forwarded || request.headers.get('x-real-ip') || request.ip || 'unknown').split(',')[0].trim()
    const retryAfter = checkRateLimitEdge(ip)
    if (retryAfter !== null) {
      const res = new NextResponse(
        JSON.stringify({ error: 'Muitas requisições. Aguarde alguns segundos.' }),
        { status: 429, headers: { 'Retry-After': String(retryAfter), 'content-type': 'application/json' } }
      )
      Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => res.headers.set(k, v))
      return res
    }
  }

  // Aplica headers de segurança em todas as respostas
  const response = NextResponse.next()
  Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => response.headers.set(k, v))

  return response
}

export const config = {
  matcher: ['/api/:path*', '/', '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'] ,
}
