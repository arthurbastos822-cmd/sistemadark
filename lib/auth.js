/**
 * lib/auth.js — Utilitários de autenticação stateless via cookie criptografado.
 *
 * Estrutura do token (base64url):
 *   v1.<base64url({sub,role,email,name,tenantId,exp})>.<hmac-sha256-signature-base64url>
 * Assinatura HMAC-SHA256 com SECRET_AUTH_KEY do ambiente.
 *
 * Cookie: _session, httpOnly, sameSite=lax, path=/
 *
 * NOTA: usa o módulo nativo 'crypto' do Node.js. Só deve ser importado
 * por rotas que rodam em Node.js runtime. Para Edge Runtime (middleware),
 * use lib/auth-parse.js.
 */

import crypto from 'crypto'

const COOKIE_NAME = '_session'
const TOKEN_VERSION = 1
const DEFAULT_EXPIRY_MS = 24 * 60 * 60 * 1000 // 24h
const TOKEN_PREFIX = `v${TOKEN_VERSION}.`

// ── Key management ────────────────────────────────────────────────────────────

export function secretKey() {
  const key = process.env.SECRET_AUTH_KEY || process.env.NEXTAUTH_SECRET || ''
  if (!key) throw new Error('SECRET_AUTH_KEY não definida no .env.local')
  return key
}

// ── Token signing ─────────────────────────────────────────────────────────────

export function signToken(payload) {
  const now = Date.now()
  const exp = payload.exp ? Math.max(payload.exp, now + 1) : now + DEFAULT_EXPIRY_MS
  const part = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url')
  const sig = crypto.createHmac('sha256', secretKey()).update(part).digest('base64url')
  return `${TOKEN_PREFIX}${part}.${sig}`
}

// ── Token verification ───────────────────────────────────────────────────────

export function verifyToken(token) {
  if (!token || !String(token).startsWith(TOKEN_PREFIX)) return null
  const [encoded, sig] = String(token).slice(TOKEN_PREFIX.length).split('.')
  if (!encoded || !sig) return null
  try {
    const expected = crypto.createHmac('sha256', secretKey()).update(encoded).digest('base64url')
    // Timing-safe comparison of base64url-encoded signatures
    let equal = expected.length === sig.length
    if (expected.length === sig.length) {
      for (let i = 0; i < expected.length; i++) {
        if (expected.charCodeAt(i) !== sig.charCodeAt(i)) equal = false
      }
    }
    if (!equal) return null
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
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

// ── Cookie parsing ────────────────────────────────────────────────────────────

export function parseSessionCookie(cookieHeader) {
  if (!cookieHeader) return null
  const cookies = cookieHeader.split(';').map(c => c.trim())
  const found = cookies.find(c => c.startsWith(`${COOKIE_NAME}=`))
  if (!found) return null
  const value = found.slice(`${COOKIE_NAME}=`.length)
  return value || null
}

// ── Cookie serialization ──────────────────────────────────────────────────────

export function sessionCookieString(token, options = {}) {
  const { maxAge = DEFAULT_EXPIRY_MS, secure = process.env.NODE_ENV === 'production', sameSite = 'lax' } = options
  const attrs = [
    `${COOKIE_NAME}=${token}`,
    `Path=/`,
    `HttpOnly`,
    `SameSite=${sameSite}`,
    `MaxAge=${Math.round(maxAge / 1000)}`,
  ]
  if (secure) attrs.push('Secure')
  return attrs.join('; ')
}

export function clearSessionCookieString() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=lax; MaxAge=0`
}

// ── User key derivation ───────────────────────────────────────────────────────

export function deriveUserKey(userId, tenantId = null) {
  const source = `${userId}:${tenantId || 'default'}:${secretKey()}`
  return crypto.createHash('sha256').update(source).digest('hex')
}
