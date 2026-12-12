import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, intOrNull, safeHandler } from '@/lib/api'

const STATUSES = ['draft', 'scheduled', 'publishing', 'published', 'failed', 'cancelled']
const VISIBILITIES = ['public', 'unlisted', 'private']

function buildUpdate(body) {
  const data = {}
  if (body.title !== undefined) data.title = text(body.title, '')
  if (body.description !== undefined) data.description = text(body.description)
  if (body.caption !== undefined) data.caption = text(body.caption)
  if (body.hashtags !== undefined) data.hashtags = text(body.hashtags)
  if (body.category !== undefined) data.category = text(body.category)
  if (body.tags !== undefined) data.tags = text(body.tags)
  if (body.visibility !== undefined) data.visibility = VISIBILITIES.includes(body.visibility) ? body.visibility : 'private'
  if (body.contentType !== undefined) data.contentType = ['normal', 'short'].includes(body.contentType) ? body.contentType : 'normal'
  if (body.madeForKids !== undefined) data.madeForKids = body.madeForKids === true || body.madeForKids === 'yes'
  if (body.status !== undefined) data.status = STATUSES.includes(body.status) ? body.status : 'draft'
  if (body.channelId !== undefined) data.channelId = text(body.channelId)
  if (body.fileUrl !== undefined) data.fileUrl = text(body.fileUrl)
  if (body.filePath !== undefined) data.filePath = text(body.filePath)
  if (body.thumbnailUrl !== undefined) data.thumbnailUrl = text(body.thumbnailUrl)
  if (body.durationMs !== undefined) data.durationMs = intOrNull(body.durationMs)
  if (body.width !== undefined) data.width = intOrNull(body.width)
  if (body.height !== undefined) data.height = intOrNull(body.height)
  if (body.format !== undefined) data.format = text(body.format)
  if (body.sizeBytes !== undefined) data.sizeBytes = intOrNull(body.sizeBytes)
  if (body.publishedAt !== undefined) data.publishedAt = body.publishedAt ? new Date(body.publishedAt) : null
  return data
}

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const video = await prisma.video.findUnique({
    where: { id: params.id, userId: user.id },
    include: { channel: true, publications: { orderBy: { updatedAt: 'desc' } }, project: true },
  })
  if (!video) return fail('Vídeo não encontrado.', 404)
  return ok(video)
})

export const PUT = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const existing = await prisma.video.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Vídeo não encontrado.', 404)
  const data = buildUpdate(body)
  if (data.title !== undefined && !data.title.trim()) return fail('Título do vídeo é obrigatório.', 400)
  const updated = await prisma.video.update({
    where: { id: params.id },
    data,
    include: { channel: true, publications: { orderBy: { updatedAt: 'desc' }, take: 1 } },
  })
  return ok(updated)
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const existing = await prisma.video.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Vídeo não encontrado.', 404)
  await prisma.video.delete({ where: { id: params.id } })
  return ok({ ok: true })
})
