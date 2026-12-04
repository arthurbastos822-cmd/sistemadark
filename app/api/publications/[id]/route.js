import { prisma } from '@/lib/prisma'
import { requireAuth } from '@/lib/auth-route'
import { ok, fail, readJson, text, dateOrNull, safeHandler } from '@/lib/api'
import { publishPublication } from '@/lib/publications'

const STATUSES = ['scheduled', 'publishing', 'published', 'failed', 'cancelled']

export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const publication = await prisma.publication.findUnique({
    where: { id: params.id, userId: user.id },
    include: { video: true, channel: true },
  })
  if (!publication) return fail('Agendamento não encontrado.', 404)
  return ok(publication)
})

export const PUT = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const body = await readJson(req)
  const existing = await prisma.publication.findUnique({ where: { id: params.id, userId: user.id }, include: { video: true } })
  if (!existing) return fail('Agendamento não encontrado.', 404)
  const action = text(body.action, '')

  if (action === 'publish') {
    const result = await publishPublication(params.id)
    if (result.error) return fail(result.error, 502, { publication: result.publication })
    return ok({ publication: result.publication, simulated: result.simulated, message: result.message })
  }

  if (action === 'cancel') {
    if (existing.status === 'published') return fail('Não é possível cancelar um agendamento já publicado.', 409)
    const publication = await prisma.publication.update({
      where: { id: params.id },
      data: { status: 'cancelled' },
      include: { video: true, channel: true },
    })
    await prisma.video.update({ where: { id: existing.videoId }, data: { status: 'cancelled' } })
    return ok(publication)
  }

  const data = {}
  if (body.scheduledAt !== undefined) {
    const scheduledAt = dateOrNull(body.scheduledAt)
    if (!scheduledAt) return fail('Data do agendamento inválida.', 400)
    if (scheduledAt.getTime() < Date.now() - 60_000) return fail('A data do agendamento deve estar no futuro.', 400)
    data.scheduledAt = scheduledAt
  }
  if (body.timezone !== undefined) data.timezone = text(body.timezone, 'America/Sao_Paulo')
  if (body.frequency !== undefined) data.frequency = text(body.frequency)
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return fail('Status inválido.', 400)
    data.status = body.status
  }
  if (body.channelId !== undefined) {
    const channel = await prisma.channel.findUnique({ where: { id: text(body.channelId, ''), userId: user.id } })
    if (!channel) return fail('Canal não encontrado.', 404)
    data.channelId = channel.id
    data.platform = channel.platform
  }
  if (body.videoId !== undefined) {
    const video = await prisma.video.findUnique({ where: { id: text(body.videoId, ''), userId: user.id } })
    if (!video) return fail('Vídeo não encontrado.', 404)
    data.videoId = video.id
  }
  const publication = await prisma.publication.update({
    where: { id: params.id },
    data,
    include: { video: true, channel: true },
  })
  return ok(publication)
})

export const DELETE = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const existing = await prisma.publication.findUnique({ where: { id: params.id, userId: user.id } })
  if (!existing) return fail('Agendamento não encontrado.', 404)
  await prisma.publication.delete({ where: { id: params.id } })
  return ok({ ok: true })
})
