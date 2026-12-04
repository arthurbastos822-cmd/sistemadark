import { prisma } from '@/lib/prisma'
import { requireAuth, assertOwner } from '@/lib/auth-route'
import { ok, fail, readJson, text, bool, safeHandler } from '@/lib/api'

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')
  const agents = await prisma.aiAgent.findMany({
    where: { channelId: params.id },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    include: { _count: { select: { conversations: true } } },
  })
  return ok(agents)
})

export const POST = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')
  const body = await readJson(req)
  const agentId = text(body.agentId, '')
  if (!agentId) return fail('Selecione um agente para associar.', 400)
  const agent = await prisma.aiAgent.findUnique({ where: { id: agentId, userId: user.id } })
  if (!agent) return fail('Agente não encontrado.', 404)
  assertOwner(agent, user.id, 'Agente')
  const isPrimary = bool(body.isPrimary)
  const updated = await prisma.$transaction(async tx => {
    if (isPrimary) {
      await tx.aiAgent.updateMany({ where: { channelId: params.id, isPrimary: true }, data: { isPrimary: false } })
    }
    return tx.aiAgent.update({
      where: { id: agentId },
      data: { channelId: params.id, isPrimary },
      include: { channel: true, _count: { select: { conversations: true } } },
    })
  })
  return ok(updated)
})

export const PATCH = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')
  const body = await readJson(req)
  const agentId = text(body.agentId, '')
  if (!agentId) return fail('Informe o agente.', 400)
  const agent = await prisma.aiAgent.findFirst({ where: { id: agentId, channelId: params.id, userId: user.id } })
  if (!agent) return fail('Agente não pertence a este canal.', 404)
  assertOwner(agent, user.id, 'Agente')
  const updated = await prisma.$transaction(async tx => {
    await tx.aiAgent.updateMany({ where: { channelId: params.id, isPrimary: true }, data: { isPrimary: false } })
    return tx.aiAgent.update({ where: { id: agentId }, data: { isPrimary: true }, include: { channel: true } })
  })
  return ok(updated)
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')
  const { searchParams } = new URL(req.url)
  const agentId = text(searchParams.get('agentId'), '')
  if (!agentId) return fail('Informe o agente.', 400)
  const agent = await prisma.aiAgent.findFirst({ where: { id: agentId, channelId: params.id, userId: user.id } })
  if (!agent) return fail('Agente não pertence a este canal.', 404)
  assertOwner(agent, user.id, 'Agente')
  const updated = await prisma.aiAgent.update({
    where: { id: agentId },
    data: { channelId: null, isPrimary: false },
  })
  return ok(updated)
})
