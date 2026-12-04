import { prisma } from '@/lib/prisma'
import { ok, fail, safeHandler } from '@/lib/api'
import { requireAuth, assertOwner } from '@/lib/auth-route'
import { testAgentConnection } from '@/lib/integrations/ai'

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const agent = await prisma.aiAgent.findUnique({ where: { id: params.id, userId: user.id } })
  if (!agent) return fail('Agente não encontrado.', 404)
  assertOwner(agent, user.id, 'Agente')
  const result = await testAgentConnection(agent)
  await prisma.aiAgent.update({ where: { id: agent.id }, data: { connected: result.ok && result.mode === 'live' } })
  return ok(result)
})
