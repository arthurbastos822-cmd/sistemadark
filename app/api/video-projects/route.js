import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, jsonOrNull, safeHandler } from '@/lib/api'
import { projectWithParsed } from '@/lib/integrations/video'

const MAX_LIMIT = 100
const DEFAULT_LIMIT = 20

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const where = { userId: user.id }
  const channelId = text(searchParams.get('channelId'), '')
  const status = text(searchParams.get('status'), '')
  if (channelId) where.channelId = channelId
  if (status) where.status = status

  // Pagination
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const rawLimit = parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
  const limit = Math.min(MAX_LIMIT, Math.max(1, rawLimit > 0 ? rawLimit : DEFAULT_LIMIT))
  const cursor = searchParams.get('cursor') || undefined
  const take = limit + 1

  const projects = await prisma.videoProject.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    take,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : { skip: (page - 1) * limit }),
    include: { channel: true, _count: { select: { scenes: true } } },
  })

  const hasNextPage = projects.length > limit
  const items = hasNextPage ? projects.slice(0, limit) : projects
  const nextCursor = hasNextPage ? items[items.length - 1].id : null

  return ok({
    items: items.map(projectWithParsed),
    pagination: { page, limit, hasNextPage, nextCursor, total: null },
  })
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const channelId = text(body.channelId, '')
  if (!channelId) return fail('Selecione um canal para o projeto.', 400)
  const channel = await prisma.channel.findUnique({ where: { id: channelId, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  const project = await prisma.videoProject.create({
    data: {
      channelId,
      title: text(body.title, `Novo projeto · ${channel.name}`),
      theme: text(body.theme),
      prompt: text(body.prompt),
      settings: jsonOrNull(body.settings),
      status: 'draft',
      userId: user.id,
    },
    include: { channel: true, scenes: true },
  })
  return ok(projectWithParsed(project), { status: 201 })
})
