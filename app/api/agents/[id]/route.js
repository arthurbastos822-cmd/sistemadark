import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, bool, intOrNull, jsonOrNull, safeHandler } from '@/lib/api'
import { hasAiKey } from '@/lib/integrations/ai'
import { serializeMascotConfig } from '@/lib/mascot'

const STATUSES = ['active', 'inactive', 'draft']

function buildUpdate(body) {
  const data = {}
  if (body.name !== undefined) data.name = text(body.name, '')
  if (body.description !== undefined) data.description = text(body.description)
  if (body.channelId !== undefined) data.channelId = text(body.channelId)
  if (body.role !== undefined) data.role = text(body.role)
  if (body.instructions !== undefined) data.instructions = text(body.instructions, '')
  if (body.personality !== undefined) data.personality = text(body.personality)
  if (body.objective !== undefined) data.objective = text(body.objective)
  if (body.tone !== undefined) data.tone = text(body.tone)
  if (body.language !== undefined) data.language = text(body.language, 'pt-BR')
  if (body.rules !== undefined) data.rules = text(body.rules)
  if (body.allowedTopics !== undefined) data.allowedTopics = text(body.allowedTopics)
  if (body.forbiddenTopics !== undefined) data.forbiddenTopics = text(body.forbiddenTopics)
  if (body.responseFormat !== undefined) data.responseFormat = text(body.responseFormat)
  if (body.model !== undefined) data.model = text(body.model, 'claude-3-5-sonnet-latest')
  if (body.apiProvider !== undefined) data.apiProvider = text(body.apiProvider, 'anthropic')
  if (body.apiConfig !== undefined) data.apiConfig = jsonOrNull(body.apiConfig)
  if (body.status !== undefined) data.status = STATUSES.includes(body.status) ? body.status : 'active'
  if (body.rateLimit !== undefined) data.rateLimit = intOrNull(body.rateLimit)
  if (body.notes !== undefined) data.notes = text(body.notes)
  if (body.mascotConfig !== undefined) data.mascotConfig = serializeMascotConfig(body.mascotConfig)
  if (body.isPrimary !== undefined) data.isPrimary = bool(body.isPrimary)
  return data
}

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const agent = await prisma.aiAgent.findUnique({
    where: { id: params.id, userId: user.id },
    include: {
      channel: true,
      conversations: { orderBy: { updatedAt: 'desc' }, take: 5, include: { _count: { select: { messages: true } } } },
      _count: { select: { conversations: true } },
    },
  })
  if (!agent) return fail('Agente não encontrado.', 404)
  return ok(agent)
})

export const PUT = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const existing = await prisma.aiAgent.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Agente não encontrado.', 404)
  const data = buildUpdate(body)
  if (data.name !== undefined && !data.name.trim()) return fail('Nome do agente é obrigatório.', 400)
  if (data.instructions !== undefined && !data.instructions.trim()) return fail('Instruções principais são obrigatórias.', 400)
  if (data.channelId) {
    const channel = await prisma.channel.findUnique({ where: { id: data.channelId, userId: user.id } })
    if (!channel) return fail('Canal não encontrado.', 404)
  }
  if (data.channelId === null) data.isPrimary = false
  if (data.apiProvider !== undefined || data.model !== undefined) {
    const provider = data.apiProvider ?? existing.apiProvider
    const model = data.model ?? existing.model
    data.connected = provider !== 'mock' && model !== 'mock-local' && hasAiKey()
  }

  const agent = await prisma.$transaction(async tx => {
    const channelId = data.channelId !== undefined ? data.channelId : existing.channelId
    if (channelId && data.isPrimary) {
      await tx.aiAgent.updateMany({ where: { channelId, isPrimary: true, NOT: { id: params.id } }, data: { isPrimary: false } })
    }
    return tx.aiAgent.update({
      where: { id: params.id },
      data,
      include: { channel: true, _count: { select: { conversations: true } } },
    })
  })
  return ok(agent)
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const existing = await prisma.aiAgent.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Agente não encontrado.', 404)
  await prisma.aiAgent.delete({ where: { id: params.id } })
  return ok({ ok: true })
})
