/**
 * lib/auth-route.js — Guard de autenticação para rotas API Next.js.
 *
 * Uso:
 *   import { requireAuth, assertOwner } from '@/lib/auth-route'
 *
 *   export const GET = async (req) => {
 *     const user = requireAuth(req)           // 401 se não autenticado
 *     const thing = await getThing(user.id)   // escopo pelo usuário
 *     ...
 *   }
 *
 *   export const PUT = async (req, { params }) => {
 *     const user = requireAuth(req)
 *     const record = await db.find(...params.id)
 *     assertOwner(record, user.id, 'Recurso')  // 403 se não for dono
 *     ...
 *   }
 */
import { parseSessionCookie, verifyToken } from '@/lib/auth'

export function requireAuth(request) {
  const cookieHeader = request.headers.get('cookie') || ''
  const raw = parseSessionCookie(cookieHeader)
  const user = raw ? verifyToken(raw) : null
  if (!user) {
    const err = Object.assign(new Error('Não autorizado. Faça login.'), { code: 'UNAUTHORIZED' })
    throw err
  }
  return user
}

/**
 * Lança 403 se record.userId não bater com expectedUserId.
 * record pode ser null → lança NOT_FOUND.
 */
export function assertOwner(record, userId, label = 'Recurso') {
  if (!record) {
    const err = Object.assign(new Error(`${label} não encontrado.`), { code: 'NOT_FOUND', status: 404 })
    throw err
  }
  if (record.userId !== userId) {
    const err = Object.assign(new Error(`Sem permissão para ${label.toLowerCase()}.`), { code: 'FORBIDDEN', status: 403 })
    throw err
  }
  return record
}

/**
 * Versão non-throwing: retorna { ok, user, error }.
 * Útil quando se quer responder JSON manualmente.
 */
export function tryAuth(request) {
  const cookieHeader = request.headers.get('cookie') || ''
  const raw = parseSessionCookie(cookieHeader)
  const user = raw ? verifyToken(raw) : null
  if (!user) return { ok: false, user: null, error: 'Não autorizado.' }
  return { ok: true, user, error: null }
}

/**
 * Filtra um array de registros, retornando apenas os do userId.
 * Útil para listar dados globais mas isolados por usuário.
 */
export function filterByUser(records, userId) {
  if (!records) return []
  return Array.isArray(records)
    ? records.filter(r => r && r.userId === userId)
    : records.userId === userId ? records : null
}
