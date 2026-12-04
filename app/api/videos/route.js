import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, intOrNull, safeHandler } from '@/lib/api'
import { validateVideoForPlatform } from '@/lib/integrations/platforms'

const STATUSES = ['draft', 'scheduled', 'publishing', 'published', 'failed', 'cancelled']
const VISIBILITIES = ['public', 'unlisted', 'private']

function videoData(body, creating = false) {
  const data = {}
  if (creating || body.title !== undefined) data.title = text(body.title, '')
  if (body.description !== undefined) data.description = text(body.description)
  if (body.caption !== undefined) data.caption = text(body.caption)
  if (body.hashtags !== undefined) data.hashtags = text(body.hashtags)
  if (body.category !== undefined) data.category = text(body.category)
  if (body.tags !== undefined) data.tags = text(body.tags)
  if (body.visibility !== undefined) data.visibility = VISIBILITIES.includes(body.visibility) ? body.visibility : 'private'
  if (body.status !== undefined) data.status = STATUSES.includes(body.status) ? body.status : 'draft'
  if (body.channelId !== undefined) data.channelId = text(body.channelId)
  if (body.fileUrl !== undefined) data.fileUrl = text(body.fileUrl)
  if (body.filePath !== undefined) data.filePath = text(body.filePath)
  if (body.thumbnailUrl !== undefined) data.thumbnailUrl = text(body.thumbnailUrl)
  if (body.durationMs !== undefined) data.durationMs = intOrNull(body.durationMs)
  if (body.format !== undefined) data.format = text(body.format)
  if (body.sizeBytes !== undefined) data.sizeBytes = intOrNull(body.sizeBytes)
  if (body.source !== undefined) data.source = text(body.source, 'upload')
  return data
}

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const where = { userId: user.id }
  const channelId = text(searchParams.get('channelId'), '')
  const status = text(searchParams.get('status'), '')
  const search = text(searchParams.get('search'), '')
  if (channelId) where.channelId = channelId
  if (status && STATUSES.includes(status)) where.status = status
  if (search) where.title = { contains: search }
  const videos = await prisma.video.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: { channel: true, publications: { orderBy: { updatedAt: 'desc' }, take: 1 } },
  })
  return ok(videos)
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const data = videoData(body, true)
  if (!data.title) return fail('Título do vídeo é obrigatório.', 400)
  if (!data.channelId) return fail('Selecione um canal.', 400)
  const channel = await prisma.channel.findUnique({ where: { id: data.channelId, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  const platformErrors = validateVideoForPlatform({ platformId: channel.platform, format: data.format, sizeBytes: data.sizeBytes })
  if (platformErrors.length) return fail(platformErrors.join(' '), 400)
  if (!data.fileUrl && !data.filePath) return fail('Envie um arquivo de vídeo ou informe uma URL.', 400)
  const video = await prisma.video.create({
    data: { ...data, userId: user.id },
    include: { channel: true, publications: { orderBy: { updatedAt: 'desc' }, take: 1 } },
  })
  return ok(video, { status: 201 })
})
