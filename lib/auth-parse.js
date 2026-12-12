/**
 * lib/auth-parse.js — Puro JavaScript, sem dependências de runtime.
 * Usado pelo middleware (Edge Runtime) para parsing leve de cookies.
 * NÃO verifica assinaturas HMAC (isso é feito pelas rotas API em Node.js).
 */

const COOKIE_NAME = '_session'
const TOKEN_VERSION = 1
const TOKEN_PREFIX = `v${TOKEN_VERSION}.`

function b64urlToBytes(s) {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4))
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + pad
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

async function hmacKey() {
  const secret = process.env.SECRET_AUTH_KEY || process.env.NEXTAUTH_SECRET || ''
  if (!secret) return null
  const enc = new TextEncoder()
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
}

/**
 * Verifica assinatura HMAC-SHA256 do token (Edge Runtime compatível via Web Crypto).
 * Retorna payload validado ou null se inválido/expirado/sem segredo.
 */
export async function verifyTokenEdge(token) {
  if (!token || !String(token).startsWith(TOKEN_PREFIX)) return null
  const rest = String(token).slice(TOKEN_PREFIX.length)
  const [encoded, sig] = rest.split('.')
  if (!encoded || !sig) return null
  try {
    const key = await hmacKey()
    if (!key) return null
    const enc = new TextEncoder()
    const mac = await crypto.subtle.sign('HMAC', key, enc.encode(encoded))
    const expected = btoa(String.fromCharCode(...new Uint8Array(mac)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    if (expected.length !== sig.length) return null
    let diff = 0
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i)
    if (diff !== 0) return null
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(encoded)))
    if (!payload || typeof payload.sub !== 'string') return null
    if (payload.exp && payload.exp < Date.now()) return null
    return {
      id: payload.sub,
      email: payload.email || null,
      name: payload.name || null,
      role: payload.role || 'editor',
      tenantId: payload.tenantId || null,
      exp: payload.exp,
    }
  } catch {
    return null
  }
}

export function parseSessionCookie(cookieHeader) {
  if (!cookieHeader) return null
  const cookies = cookieHeader.split(';').map(c => c.trim())
  const found = cookies.find(c => c.startsWith(`${COOKIE_NAME}=`))
  if (!found) return null
  const value = found.slice(`${COOKIE_NAME}=`.length)
  return value || null
}

/**
 * Parseia o token SEM verificar assinatura ( Edge-only, lightweight ).
 * Retorna payload parcial ou null se formato inválido.
 */
export function parseTokenPayload(token) {
  if (!token || !String(token).startsWith(TOKEN_PREFIX)) return null
  const [encoded] = String(token).slice(TOKEN_PREFIX.length).split('.')
  if (!encoded) return null
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    if (!payload || typeof payload.sub !== 'string') return null
    // Verifica expiração mas NÃO verifica assinatura
    if (payload.exp && payload.exp < Date.now()) return null
    return {
      id: payload.sub,
      email: payload.email || null,
      name: payload.name || null,
      role: payload.role || 'editor',
      tenantId: payload.tenantId || null,
      exp: payload.exp,
    }
  } catch {
    return null
  }
}
