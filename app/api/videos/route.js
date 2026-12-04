import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, intOrNull, safeHandler } from '@/lib/api'
import { validateVideoForPlatform } from '@/lib/integrations/platforms'
import { requiredString, optionalString, maxLength, enumValue, positiveInt, validUrl } from '@/lib/validators'

const STATUSES = ['draft', 'scheduled', 'publishing', 'published', 'failed', 'cancelled']
const VISIBILITIES = ['public', 'unlisted', 'private']

function videoData(body, creating = false) {
  const data = {}
  if (creating || body.title !== undefined) {
    const titleErr = requiredString(body.title, 'title')
    if (titleErr) throw { status: 400, message: titleErr }
    data.title = text(body.title, '')
  }
  if (body.description !== undefined) {
    const descErr = optionalString(body.description, 'description', 5000)
    if (descErr) throw { status: 400, message: descErr }
    data.description = text(body.description)
  }
  if (body.caption !== undefined) data.caption = text(body.caption)
  if (body.hashtags !== undefined) data.hashtags = text(body.hashtags)
  if (body.category !== undefined) data.category = text(body.category)
  if (body.tags !== undefined) data.tags = text(body.tags)
  if (body.visibility !== undefined) {
    const visErr = enumValue(body.visibility, VISIBILITIES, 'visibility')
    if (visErr) throw { status: 400, message: visErr }
    data.visibility = body.visibility
  }
  if (body.status !== undefined) {
    const statusErr = enumValue(body.status, STATUSES, 'status')
    if (statusErr) throw { status: 400, message: statusErr }
    data.status = body.status
  }
  if (body.channelId !== undefined) data.channelId = text(body.channelId)
  if (body.fileUrl !== undefined) {
    const urlErr = validUrl(body.fileUrl, 'fileUrl')
    if (urlErr) throw { status: 400, message: urlErr }
    data.fileUrl = text(body.fileUrl)
  }
  if (body.filePath !== undefined) data.filePath = text(body.filePath)
  if (body.thumbnailUrl !== undefined) {
    const urlErr = validUrl(body.thumbnailUrl, 'thumbnailUrl')
    if (urlErr) throw { status: 400, message: urlErr }
    data.thumbnailUrl = text(body.thumbnailUrl)
  }
  if (body.durationMs !== undefined) {
    const durErr = positiveInt(body.durationMs, 'durationMs')
    if (durErr) throw { status: 400, message: durErr }
    data.durationMs = intOrNull(body.durationMs)
  }
  if (body.format !== undefined) data.format = text(body.format)
  if (body.sizeBytes !== undefined) {
    const sizeErr = positiveInt(body.sizeBytes, 'sizeBytes')
    if (sizeErr) throw { status: 400, message: sizeErr }
    data.sizeBytes = intOrNull(body.sizeBytes)
  }
  if (body.source !== undefined) data.source = text(body.source, 'upload')
  return data
}

const MAX_LIMIT = 100
const DEFAULT_LIMIT = 20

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

  // Pagination
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const rawLimit = parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
  const limit = Math.min(MAX_LIMIT, Math.max(1, rawLimit > 0 ? rawLimit : DEFAULT_LIMIT))
  const cursor = searchParams.get('cursor') || undefined
  const take = limit + 1

  const videos = await prisma.video.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : { skip: (page - 1) * limit }),
    include: { channel: true, publications: { orderBy: { updatedAt: 'desc' }, take: 1 } },
  })

  const hasNextPage = videos.length > limit
  const items = hasNextPage ? videos.slice(0, limit) : videos
  const nextCursor = hasNextPage ? items[items.length - 1].id : null

  return ok({
    items,
    pagination: { page, limit, hasNextPage, nextCursor, total: null },
  })
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const data = videoData(body, true)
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
