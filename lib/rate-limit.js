/**
 * lib/rate-limit.js — Rate limiter com janela deslizante, memória em processo.
 *
 * Uso:
 *   import { rateLimit, tooManyRequests } from '@/lib/rate-limit'
 *
 *   const check = rateLimit({ key: userId, limit: 60, windowMs: 60_000 })
 *   if (!check.ok) return tooManyRequests(check.retryAfter)
 *
 * Chaves são compostas por prefixo + identificador único.
 * Limpeza automática de entradas expiradas a cada chamada.
 */

const stores = new Map() // key → { count, resetAt }
const CLEANUP_INTERVAL_MS = 60_000
let lastCleanup = 0

/** Retorna { ok, remaining, retryAfter } ou lança erro se excedido. */
export function rateLimit({ key, limit = 60, windowMs = 60_000 }) {
  nowCleanup()
  const now = Date.now()
  const entry = stores.get(key)

  if (!entry || now > entry.resetAt) {
    // Nova janela
    const newEntry = { count: 1, resetAt: now + windowMs }
    stores.set(key, newEntry)
    return { ok: true, remaining: limit - 1, retryAfter: 0 }
  }

  if (entry.count >= limit) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000)
    return { ok: false, remaining: 0, retryAfter: Math.max(retryAfter, 1) }
  }

  entry.count++
  return { ok: true, remaining: limit - entry.count, retryAfter: 0 }
}

/** Constrói resposta 429 compatível com Next.js. */
export function tooManyRequests(retryAfter) {
  const { NextResponse } = require('next/server')
  return NextResponse.json(
    { error: 'Muitas requisições. Tente novamente em instantes.' },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfter),
        'X-RateLimit-Limit': '60',
        'X-RateLimit-Remaining': '0',
      },
    }
  )
}

function nowCleanup() {
  const now = Date.now()
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return
  lastCleanup = now
  for (const [key, entry] of stores) {
    if (now > entry.resetAt) stores.delete(key)
  }
}

/** Reseta o store inteiro (útil em testes). */
export function resetRateLimitStore() {
  stores.clear()
}
