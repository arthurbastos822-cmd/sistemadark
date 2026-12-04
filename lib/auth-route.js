/**
 * lib/auth-route.js — Guard de autenticação para rotas API Next.js.
 *
 * Sistema single-user: retorna usuário padrão sem exigir login.
 * Mantém a mesma interface para não quebrar rotas existentes.
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Cache do usuário padrão para evitar queries repetidas
let defaultUserCache = null

async function getDefaultUser() {
  if (defaultUserCache) return defaultUserCache

  // Busca usuário existente (preferencialmente admin)
  let user = await prisma.user.findFirst({
    where: { role: 'admin' },
    orderBy: { createdAt: 'asc' }
  })

  if (!user) {
    // Fallback: qualquer usuário
    user = await prisma.user.findFirst({
      orderBy: { createdAt: 'asc' }
    })
  }

  if (!user) {
    // Último recurso: cria usuário solo
    user = await prisma.user.create({
      data: {
        email: 'solo@staghorn.local',
        name: 'Usuário Solo',
        role: 'admin',
        passwordHash: null,
      }
    })
  }

  defaultUserCache = user
  return user
}

export async function requireAuth(request) {
  const user = await getDefaultUser()
  return user
}

/**
 * Lança 403 se record.userId não bater com expectedUserId.
 * Sistema single-user: sempre permite (todos os dados pertencem ao usuário único).
 */
export function assertOwner(record, userId, label = 'Recurso') {
  if (!record) {
    const err = Object.assign(new Error(`${label} não encontrado.`), { code: 'NOT_FOUND', status: 404 })
    throw err
  }
  // Single-user: não verifica ownership
  return record
}

/**
 * Versão non-throwing: retorna { ok, user, error }.
 * Sistema single-user: sempre retorna o usuário padrão.
 */
export async function tryAuth(request) {
  const user = await getDefaultUser()
  return { ok: true, user, error: null }
}

/**
 * Filtra um array de registros, retornando apenas os do userId.
 * Sistema single-user: não filtra (retorna todos).
 */
export function filterByUser(records, userId) {
  if (!records) return []
  return Array.isArray(records) ? records : records
}
