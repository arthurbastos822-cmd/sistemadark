import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, bool, dateOrNull, safeHandler } from '@/lib/api'
import { publishPublication, channelPublishReadiness } from '@/lib/publications'
import { requiredString, optionalString, positiveInt, paginationParams, validUrl, enumValue, maxLength } from '@/lib/validators'

const STATUSES = ['scheduled', 'publishing', 'published', 'simulated', 'failed', 'cancelled', 'needs_auth']
const FREQUENCIES = ['once', 'daily', 'weekly', 'monthly']

const MAX_LIMIT = 100
const DEFAULT_LIMIT = 20

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const where = { userId: user.id }
  const status = text(searchParams.get('status'), '')
  const channelId = text(searchParams.get('channelId'), '')
  const videoId = text(searchParams.get('videoId'), '')
  const from = dateOrNull(searchParams.get('from'))
  const to = dateOrNull(searchParams.get('to'))
  if (status && STATUSES.includes(status)) where.status = status
  if (channelId) where.channelId = channelId
  if (videoId) where.videoId = videoId
  if (from || to) where.scheduledAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }

  // Pagination
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
  const rawLimit = parseInt(searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
  const limit = Math.min(MAX_LIMIT, Math.max(1, rawLimit > 0 ? rawLimit : DEFAULT_LIMIT))
  const cursor = searchParams.get('cursor') || undefined
  const take = limit + 1

  const publications = await prisma.publication.findMany({
    where,
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
    take,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : { skip: (page - 1) * limit }),
    include: { video: true, channel: true },
  })

  const hasNextPage = publications.length > limit
  const items = hasNextPage ? publications.slice(0, limit) : publications
  const nextCursor = hasNextPage ? items[items.length - 1].id : null

  return ok({
    items,
    pagination: { page, limit, hasNextPage, nextCursor, total: null },
  })
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)

  // Validation using validators
  const errVideoId = requiredString(body.videoId, 'videoId')
  if (errVideoId) return fail(errVideoId, 400)

  const videoId = text(body.videoId, '')
  const video = await prisma.video.findUnique({ where: { id: videoId, userId: user.id }, include: { channel: true } })
  if (!video) return fail('Vídeo não encontrado.', 404)

  const channelId = text(body.channelId, video.channelId || '')
  const errChannelId = requiredString(channelId, 'channelId')
  if (errChannelId) return fail(errChannelId, 400)

  const channel = await prisma.channel.findUnique({ where: { id: channelId, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)

  // Impede publicar no canal errado: o vídeo tem dono (canal de origem).
  if (video.channelId && video.channelId !== channel.id) {
    return fail('Este vídeo pertence a outro canal. Selecione o canal de origem do vídeo ou outro vídeo da biblioteca.', 400, { code: 'CHANNEL_MISMATCH' })
  }

  const scheduledAt = dateOrNull(body.scheduledAt)
  const publishNow = bool(body.publishNow)
  const allowSimulation = bool(body.allowSimulation)

  if (!publishNow) {
    if (!scheduledAt) return fail('Informe a data e o horário do agendamento.', 400)
    if (scheduledAt.getTime() < Date.now() - 60_000) return fail('A data do agendamento deve estar no futuro.', 400)
    // Antiduplicidade: mesmo vídeo + canal no mesmo horário (mesmo minuto).
    const duplicate = await prisma.publication.findFirst({
      where: {
        videoId,
        channelId,
        status: 'scheduled',
        scheduledAt: { gte: new Date(scheduledAt.getTime() - 60_000), lte: new Date(scheduledAt.getTime() + 60_000) },
      },
      select: { id: true },
    })
    if (duplicate) {
      return fail('Já existe um agendamento deste vídeo neste canal nesse horário.', 409, { code: 'DUPLICATE_SCHEDULE', existingId: duplicate.id })
    }
  }

  // Validar timezone
  const timezoneErr = optionalString(body.timezone, 'timezone', 50)
  if (timezoneErr) return fail(timezoneErr, 400)
  const timezone = text(body.timezone, 'America/Sao_Paulo')

  // Validar frequency
  const freqErr = enumValue(body.frequency, FREQUENCIES, 'frequency')
  if (freqErr) return fail(freqErr, 400)
  const frequency = text(body.frequency)

  const readiness = await channelPublishReadiness(channel)
  if (publishNow && !readiness.connected && !allowSimulation) {
    return fail(
      `O canal "${channel.name}" não está conectado à plataforma (${readiness.reason || 'credenciais ausentes'}). Publique em modo demonstração para testar a interface.`,
      409,
      { code: 'CHANNEL_DISCONNECTED', requiresConfirmation: true, reason: readiness.reason },
    )
  }

  const publication = await prisma.publication.create({
    data: {
      videoId,
      channelId,
      platform: channel.platform,
      status: publishNow ? 'publishing' : 'scheduled',
      scheduledAt: publishNow ? new Date() : scheduledAt,
      timezone,
      frequency,
      userId: user.id,
      videoTitle: video.title,
      attempts: 0,
      nextRetryAt: null,
    },
    include: { video: true, channel: true },
  })

  if (!publishNow) {
    await prisma.video.update({ where: { id: videoId }, data: { status: 'scheduled' } })
    return ok({ publication, warning: readiness.connected ? null : readiness.reason }, { status: 201 })
  }

  const result = await publishPublication(publication.id)
  if (result.needsAuth) return fail(result.error, 409, { code: 'AUTH_REQUIRED', publication: result.publication, retry: false })
  if (result.retry) return ok({ publication: result.publication, simulated: false, retry: true, message: result.message || 'Falha transitória: próxima tentativa automática em breve.' }, { status: 201 })
  if (result.error) return fail(result.error, 502, { publication: result.publication })
  return ok({ publication: result.publication, simulated: result.simulated, message: result.message }, { status: 201 })
})
