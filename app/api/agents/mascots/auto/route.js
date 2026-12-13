import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, readJson, safeHandler } from '@/lib/api'
import { autoMascotConfig, serializeMascotConfig } from '@/lib/mascot'

/**
 * POST /api/agents/mascots/auto
 * Gera e grava um boneco para cada agente do usuário.
 * body: { salt?: number, onlyEmpty?: boolean }
 */
export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = (await readJson(req)) || {}
  const salt = Number.isFinite(Number(body.salt)) ? Number(body.salt) : 0
  const onlyEmpty = body.onlyEmpty === true

  const agents = await prisma.aiAgent.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'asc' },
    select: { id: true, role: true, mascotConfig: true },
  })

  const updates = []
  agents.forEach((agent, index) => {
    if (onlyEmpty && agent.mascotConfig) return
    const config = autoMascotConfig(`${agent.id}:${agent.role || ''}`, index, salt)
    updates.push(
      prisma.aiAgent.update({
        where: { id: agent.id },
        data: { mascotConfig: serializeMascotConfig(config) },
      })
    )
  })

  if (updates.length) await prisma.$transaction(updates)

  return ok({ updated: updates.length, total: agents.length })
})
