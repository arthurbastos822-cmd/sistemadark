/**
 * middleware.js — Proteção de rotas Next.js (Edge Runtime).
 *
 * Injeta request.auth = { user, sessionId } quando cookie válido presente.
 * Bloqueia rotas privadas sem auth (401) e rotas que requerem admin com 403.
 * Adiciona headers de segurança em todas as respostas.
 * Aplica rate limiting em rotas sensíveis (OAuth, upload, exports).
 *
 * Rotas públicas listadas explicitamente.
 * Usa lib/auth-parse.js (sem dependências nativas) por rodar em Edge.
 */
import { NextResponse } from 'next/server'
import { parseSessionCookie, verifyTokenEdge } from '@/lib/auth-parse'

// ── Configuração Single-User ──

function isSingleUserModeEnabled() {
  return process.env.SINGLE_USER_MODE === 'true'
}

function isLocalOnlyEnabled() {
  return process.env.SINGLE_USER_LOCAL_ONLY !== 'false' // default true
}

function isLocalHost(request) {
  const hostname = request.headers.get('host')?.split(':')[0] || ''
  return ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname)
}

function shouldUseAutoSession(request) {
  if (!isSingleUserModeEnabled()) return false
  if (isLocalOnlyEnabled() && !isLocalHost(request)) return false
  return true
}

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

// Limpeza preguiçosa: remove entradas expiradas a cada N chamadas
let rateLimitCleanupCounter = 0
function maybeCleanupRateLimit() {
  rateLimitCleanupCounter++
  if (rateLimitCleanupCounter % 100 !== 0) return
  const now = Date.now()
  for (const [ip, entry] of rateLimitStore) {
    if (now > entry.resetAt) rateLimitStore.delete(ip)
  }
}

// ── Rotas ├──

// Rotas que NÃO exigem autenticação
// /api/cron/ é pública mas protegida por CRON_SECRET dentro da rota.
const PUBLIC_PATHS = [
  '/api/oauth/',
  '/api/cron/',
  '/api/health',
  '/api/diagnose',
  '/login',
  '/register',
  '/api/auth/',
  '/api/auth/auto-session', // rota interna de auto-sessão
]

// Rotas com rate limit mais estrito (expostas publicamente ou sensíveis)
const STRICT_RATE_LIMIT_PATHS = [
  '/api/oauth/google/',
  '/api/upload',
  '/api/export',
]

// Rotas que exigem ADMIN (além de autenticado)
const ADMIN_ONLY_PATHS = [
  // placeholders para futuras rotas de administração
]

function isPublic(path) {
  return PUBLIC_PATHS.some(prefix => path.startsWith(prefix))
}

function isAdminOnly(path) {
  return ADMIN_ONLY_PATHS.some(prefix => path.startsWith(prefix))
}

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

export async function middleware(request) {
  maybeCleanupRateLimit()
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

  // Rotas públicas passam direto (mas ainda recebem headers)
  if (isPublic(pathname)) {
    const response = NextResponse.next()
    Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => response.headers.set(k, v))
    return response
  }

  // Extrai cookie de sessão
  const cookieHeader = request.headers.get('cookie') || ''
  const rawToken = parseSessionCookie(cookieHeader)
  const user = rawToken ? await verifyTokenEdge(rawToken) : null

  // Cria response modificado com dados do auth
  const response = NextResponse.next()

  // Injeta dados do usuário na request (disponível nas rotas API via ctx)
  // Next.js middleware não permite alterar request diretamente, mas podemos
  // passar headers customizados que serão lidos pela API route.
  if (user) {
    response.headers.set('x-user-id', user.id)
    response.headers.set('x-user-email', user.email || '')
    response.headers.set('x-user-name', user.name || '')
    response.headers.set('x-user-role', user.role || 'editor')
    response.headers.set('x-user-tenant-id', user.tenantId || '')
  }

  // Sem auth → bloqueia (retorna 401 para APIs, redireciona para login/auto-session para páginas)
  if (!user) {
    if (pathname.startsWith('/api/')) {
      const res = new NextResponse(
        JSON.stringify({ error: 'Não autorizado. Faça login.' }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      )
      Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => res.headers.set(k, v))
      return res
    }
    // Para páginas: em modo single-user local, redireciona para auto-session;
    // caso contrário, redireciona para /login
    if (shouldUseAutoSession(request)) {
      const url = new URL('/api/auth/auto-session', request.url)
      url.searchParams.set('callbackUrl', pathname)
      const redirect = NextResponse.redirect(url)
      Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => redirect.headers.set(k, v))
      return redirect
    }
    // Fluxo normal: redireciona para /login
    const url = new URL('/login', request.url)
    url.searchParams.set('callbackUrl', pathname)
    const redirect = NextResponse.redirect(url)
    Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => redirect.headers.set(k, v))
    return redirect
  }

  // Verifica admin se necessário
  if (isAdminOnly(pathname) && user.role !== 'admin') {
    const status = pathname.startsWith('/api/') ? 403 : 403
    const res = new NextResponse(
      JSON.stringify({ error: status === 403 ? 'Perfil insuficiente. Necessário ser admin.' : 'Perfil insuficiente.' }),
      { status, headers: { 'content-type': 'application/json' } }
    )
    Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => res.headers.set(k, v))
    return res
  }

  // Adiciona headers de segurança
  Object.entries(securityHeaders(isProductionHttps)).forEach(([k, v]) => response.headers.set(k, v))

  return response
}

export const config = {
  matcher: ['/api/:path*', '/', '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
