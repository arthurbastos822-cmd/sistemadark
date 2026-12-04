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
import { parseSessionCookie, verifyToken } from './auth.js'

export function requireAuth(request) {
  const cookieHeader = request.headers.get('cookie') || ''
  const raw = parseSessionCookie(cookieHeader)
  const user = raw ? verifyToken(raw) : null
  if (!user) {
    const err = Object.assign(new Error('Não autorizado. Faça login.'), { code: 'UNAUTHORIZED', status: 401 })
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
 * Converte um erro de rota em { status, message } sem mascarar a causa.
 * Mapeia códigos de auth/ownership para o status HTTP correto; para o resto,
 * usa `fallbackStatus` (padrão 500) e devolve a mensagem real em modo dev.
 * Importa NextResponse só aqui para não acoplar o resto do módulo.
 */
export function errorResponse(error, fallbackMessage = 'Erro interno', fallbackStatus = 500) {
  const code = error?.code
  const status = error?.status
    || (code === 'UNAUTHORIZED' ? 401
      : code === 'FORBIDDEN' ? 403
        : code === 'NOT_FOUND' ? 404
          : fallbackStatus)
  const message = status >= 500 ? fallbackMessage : (error?.message || fallbackMessage)
  return { status, body: { error: message, code: code || null } }
}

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
