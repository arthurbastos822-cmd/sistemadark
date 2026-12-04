import { prisma } from '@/lib/prisma'
import { ok, fail, readJson, text, safeHandler } from '@/lib/api'

export const GET = safeHandler(async (req, { params }) => {
  const agent = await prisma.aiAgent.findUnique({ where: { id: params.id } })
  if (!agent) return fail('Agente não encontrado.', 404)
  const conversations = await prisma.conversation.findMany({
    where: { agentId: params.id },
    orderBy: { updatedAt: 'desc' },
    include: { _count: { select: { messages: true } } },
  })
  return ok(conversations)
})

export const POST = safeHandler(async (req, { params }) => {
  const agent = await prisma.aiAgent.findUnique({ where: { id: params.id }, include: { channel: true } })
  if (!agent) return fail('Agente não encontrado.', 404)
  const body = await readJson(req)
  const conversation = await prisma.conversation.create({
    data: {
      agentId: agent.id,
      channelId: agent.channelId,
      title: text(body.title, `Conversa com ${agent.name}`),
    },
    include: { messages: true, agent: { include: { channel: true } } },
  })
  return ok(conversation, { status: 201 })
})
