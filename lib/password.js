/**
 * lib/password.js — Verificação de senha local (Node runtime).
 *
 * Formato armazenado: scrypt:<saltHex>:<hashHex>
 * Usa scrypt nativo do Node, com comparação timing-safe.
 * Só deve ser importado por rotas Node.js (não pelo middleware Edge).
 */
import crypto from 'crypto'

const KEY_LENGTH = 64

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, KEY_LENGTH).toString('hex')
  return `scrypt:${salt}:${hash}`
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false
  const [scheme, salt, expected] = stored.split(':')
  if (scheme !== 'scrypt' || !salt || !expected) return false
  try {
    const actual = crypto.scryptSync(String(password), salt, KEY_LENGTH).toString('hex')
    const a = Buffer.from(actual, 'hex')
    const b = Buffer.from(expected, 'hex')
    if (a.length !== b.length) return false
    return crypto.timingSafeEqual(a, b)
  } catch {
    return false
  }
}
