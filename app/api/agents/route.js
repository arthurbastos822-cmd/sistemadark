import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, bool, intOrNull, jsonOrNull, safeHandler } from '@/lib/api'
import { hasAiKey } from '@/lib/integrations/ai'
import { serializeMascotConfig, autoMascotConfig } from '@/lib/mascot'

const STATUSES = ['active', 'inactive', 'draft']
const SORTS = ['name', 'createdAt', 'lastActivityAt']

function agentData(body, { creating = false } = {}) {
  const data = {}
  if (creating || body.name !== undefined) data.name = text(body.name, '')
  if (body.description !== undefined) data.description = text(body.description)
  if (body.channelId !== undefined) data.channelId = text(body.channelId)
  if (body.role !== undefined) data.role = text(body.role)
  if (creating || body.instructions !== undefined) data.instructions = text(body.instructions, '')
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

function validate(data) {
  const errors = []
  if (!data.name || !data.name.trim()) errors.push('Nome do agente é obrigatório.')
  if (!data.instructions || !data.instructions.trim()) errors.push('Instruções principais são obrigatórias.')
  if (data.status && !STATUSES.includes(data.status)) errors.push('Status inválido.')
  return errors
}

function connectedFor(data) {
  return data.apiProvider !== 'mock' && data.model !== 'mock-local' && hasAiKey()
}

const MAX_LIMIT = 100
const DEFAULT_LIMIT = 20

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const search = text(searchParams.get('search'), '')
  const channelId = text(searchParams.get('channelId'), '')
  const status = text(searchParams.get('status'), '')
  const sort = SORTS.includes(searchParams.get('sort')) ? searchParams.get('sort') : 'createdAt'
  const order = searchParams.get('order') === 'asc' ? 'asc' : 'desc'

  // Pagination
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const rawLimit = parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
  const limit = Math.min(MAX_LIMIT, Math.max(1, rawLimit > 0 ? rawLimit : DEFAULT_LIMIT))
  const cursor = searchParams.get('cursor') || undefined
  const take = limit + 1

  const where = { userId: user.id }
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { description: { contains: search } },
      { role: { contains: search } },
    ]
  }
  if (channelId === 'none') where.channelId = null
  else if (channelId) where.channelId = channelId
  if (status && STATUSES.includes(status)) where.status = status

  const agents = await prisma.aiAgent.findMany({
    where,
    include: { channel: true, avatars: true, _count: { select: { conversations: true } } },
    orderBy: sort === 'name' ? { name: order } : { [sort]: order },
    take,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : { skip: (page - 1) * limit }),
  })

  const hasNextPage = agents.length > limit
  const items = hasNextPage ? agents.slice(0, limit) : agents
  const nextCursor = hasNextPage ? items[items.length - 1].id : null

  return ok({
    items,
    pagination: { page, limit, hasNextPage, nextCursor, total: null },
  })
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const data = agentData(body, { creating: true })
  const errors = validate(data)
  if (errors.length) return fail(errors.join(' '), 400)
  if (data.channelId) {
    const channel = await prisma.channel.findUnique({ where: { id: data.channelId, userId: user.id } })
    if (!channel) return fail('Canal não encontrado.', 404)
  }
  data.connected = connectedFor(data)
  if (!data.channelId) data.isPrimary = false

  const agent = await prisma.$transaction(async tx => {
    if (data.channelId && data.isPrimary) {
      await tx.aiAgent.updateMany({ where: { channelId: data.channelId, isPrimary: true }, data: { isPrimary: false } })
    }
    // agente novo já nasce com um boneco próprio, a menos que o pedido traga um
    if (data.mascotConfig === undefined) {
      const count = await tx.aiAgent.count({ where: { userId: user.id } })
      data.mascotConfig = serializeMascotConfig(
        autoMascotConfig(`${data.name || 'agente'}:${data.role || ''}`, count)
      )
    }
    return tx.aiAgent.create({ data: { ...data, userId: user.id }, include: { channel: true, _count: { select: { conversations: true } } } })
  })
  return ok(agent, { status: 201 })
})
