import { prisma } from '@/lib/prisma'
import { requireAuth, assertOwner } from '@/lib/auth-route'
import { ok, fail, readJson, text, safeHandler } from '@/lib/api'

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const agent = await prisma.aiAgent.findUnique({ where: { id: params.id, userId: user.id } })
  if (!agent) return fail('Agente não encontrado.', 404)
  const conversations = await prisma.conversation.findMany({
    where: { agentId: params.id },
    orderBy: { updatedAt: 'desc' },
    include: { _count: { select: { messages: true } } },
  })
  return ok(conversations)
})

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const agent = await prisma.aiAgent.findUnique({ where: { id: params.id, userId: user.id }, include: { channel: true } })
  if (!agent) return fail('Agente não encontrado.', 404)
  assertOwner(agent, user.id, 'Agente')
  const body = await readJson(req)
  const conversation = await prisma.conversation.create({
    data: {
      agentId: agent.id,
      channelId: agent.channelId,
      userId: user.id,
      title: text(body.title, `Conversa com ${agent.name}`),
    },
    include: { messages: true, agent: { include: { channel: true } } },
  })
  return ok(conversation, { status: 201 })
})