import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, bool, dateOrNull, safeHandler } from '@/lib/api'
import { publishPublication, channelPublishReadiness } from '@/lib/publications'

const STATUSES = ['scheduled', 'publishing', 'published', 'failed', 'cancelled']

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
  const publications = await prisma.publication.findMany({
    where,
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
    include: { video: true, channel: true },
  })
  return ok(publications)
})

export const POST = safeHandler(async req => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const videoId = text(body.videoId, '')
  if (!videoId) return fail('Selecione um vídeo.', 400)
  const video = await prisma.video.findUnique({ where: { id: videoId, userId: user.id }, include: { channel: true } })
  if (!video) return fail('Vídeo não encontrado.', 404)
  const channelId = text(body.channelId, video.channelId || '')
  if (!channelId) return fail('Selecione um canal.', 400)
  const channel = await prisma.channel.findUnique({ where: { id: channelId, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  const scheduledAt = dateOrNull(body.scheduledAt)
  const publishNow = bool(body.publishNow)
  const allowSimulation = bool(body.allowSimulation)

  if (!publishNow) {
    if (!scheduledAt) return fail('Informe a data e o horário do agendamento.', 400)
    if (scheduledAt.getTime() < Date.now() - 60_000) return fail('A data do agendamento deve estar no futuro.', 400)
  }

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
      timezone: text(body.timezone, 'America/Sao_Paulo'),
      frequency: text(body.frequency),
      userId: user.id,
    },
    include: { video: true, channel: true },
  })

  if (!publishNow) {
    await prisma.video.update({ where: { id: videoId }, data: { status: 'scheduled' } })
    return ok({ publication, warning: readiness.connected ? null : readiness.reason }, { status: 201 })
  }

  const result = await publishPublication(publication.id)
  if (result.error) return fail(result.error, 502, { publication: result.publication })
  return ok({ publication: result.publication, simulated: result.simulated, message: result.message }, { status: 201 })
})
