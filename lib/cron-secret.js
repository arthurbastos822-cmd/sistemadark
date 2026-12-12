import { createHash, timingSafeEqual } from 'crypto'

// Verificação do segredo do cron com comparação em tempo constante.
// O endpoint de processamento só opera se CRON_SECRET estiver definido —
// sem segredo, a rota responde 403 (funcionalidade desligada, não aberta).

function safeEqual(a, b) {
  const ha = createHash('sha256').update(String(a)).digest()
  const hb = createHash('sha256').update(String(b)).digest()
  return timingSafeEqual(ha, hb)
}

export function cronSecretConfigured() {
  return Boolean(process.env.CRON_SECRET)
}

export function verifyCronSecret(req) {
  if (!cronSecretConfigured()) return false
  const expected = process.env.CRON_SECRET
  const candidates = []
  const header = req.headers.get?.('authorization') || ''
  if (header.startsWith('Bearer ')) candidates.push(header.slice(7))
  const custom = req.headers.get?.('x-cron-secret')
  if (custom) candidates.push(custom)
  try {
    const query = new URL(req.url).searchParams.get('secret')
    if (query) candidates.push(query)
  } catch {
    // URL inválida não deve derrubar a verificação.
  }
  return candidates.some(candidate => candidate && safeEqual(candidate, expected))
}
