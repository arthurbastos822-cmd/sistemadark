/**
 * lib/auth-parse.js — Puro JavaScript, sem dependências de runtime.
 * Usado pelo middleware (Edge Runtime) para parsing leve de cookies.
 * NÃO verifica assinaturas HMAC (isso é feito pelas rotas API em Node.js).
 */

const COOKIE_NAME = '_session'
const TOKEN_VERSION = 1
const TOKEN_PREFIX = `v${TOKEN_VERSION}.`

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
