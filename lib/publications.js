import { prisma } from '@/lib/prisma'
import { checkChannelConnection, publishVideo } from './integrations/platforms'
import { classifyPublishError, retryDelayMs } from './publications-worker'

function markChannelExpired(channelId) {
  return prisma.channel.updateMany({
    where: { id: channelId, connectionStatus: { in: ['connected', 'expired'] } },
    data: { connectionStatus: 'expired' },
  }).catch(() => {})
}

export async function publishPublication(publicationId) {
  const publication = await prisma.publication.findUnique({
    where: { id: publicationId },
    include: { video: true, channel: true },
  })
  if (!publication) throw Object.assign(new Error('Agendamento não encontrado.'), { status: 404 })
  if (!publication.channel) throw Object.assign(new Error('O agendamento não possui canal associado.'), { status: 400 })
  if (publication.status === 'published') throw Object.assign(new Error('Este agendamento já foi publicado.'), { status: 409 })

  await prisma.publication.update({
    where: { id: publication.id },
    data: { status: 'publishing', error: null, platform: publication.channel.platform },
  })

  try {
    const progressReporter = pct =>
      prisma.publication.update({ where: { id: publication.id }, data: { progress: pct } }).catch(() => {})
    const result = await publishVideo({ channel: publication.channel, video: publication.video, publication, onProgress: progressReporter })
    const simulated = Boolean(result.simulated)
    const published = await prisma.publication.update({
      where: { id: publication.id },
      data: {
        status: 'published',
        publishedAt: new Date(),
        externalId: result.externalId || null,
        simulated,
        error: null,
      },
      include: { video: true, channel: true },
    })
    await prisma.video.update({
      where: { id: publication.videoId },
      data: { status: 'published', publishedAt: new Date(), externalId: result.externalId || null, simulated },
    })
    return {
      publication: published,
      simulated,
      message: result.message || (simulated ? 'Publicação simulada: integração real não conectada.' : 'Publicado com sucesso.'),
    }
  } catch (error) {
    const message = error?.message || 'Erro durante a publicação.'
    const outcome = classifyPublishError(error, publication.attempts || 0)

    if (outcome === 'needs_auth') {
      const updated = await prisma.publication.update({
        where: { id: publication.id },
        data: { status: 'needs_auth', error: 'Autenticação necessária: conecte o canal novamente com o Google.' },
        include: { video: true, channel: true },
      })
      await markChannelExpired(publication.channel.id)
      await prisma.video.update({ where: { id: publication.videoId }, data: { status: 'draft' } }).catch(() => {})
      return { publication: updated, simulated: false, error: message, needsAuth: true }
    }

    if (outcome === 'retry') {
      const attempts = (publication.attempts || 0) + 1
      const updated = await prisma.publication.update({
        where: { id: publication.id },
        data: {
          status: 'scheduled',
          attempts,
          nextRetryAt: new Date(Date.now() + retryDelayMs(attempts)),
          error: `Tentativa falhou (${message}). Próxima tentativa automática em ${Math.round(retryDelayMs(attempts) / 60000)} min.`,
        },
        include: { video: true, channel: true },
      })
      return { publication: updated, simulated: false, error: message, retry: true }
    }

    const failed = await prisma.publication.update({
      where: { id: publication.id },
      data: { status: 'failed', attempts: (publication.attempts || 0) + 1, nextRetryAt: null, error: message },
      include: { video: true, channel: true },
    })
    await prisma.video.update({ where: { id: publication.videoId }, data: { status: 'failed' } })
    return { publication: failed, simulated: false, error: message }
  }
}

export async function channelPublishReadiness(channel) {
  if (!channel) return { connected: false, reason: 'Canal não encontrado.' }
  const result = await checkChannelConnection(channel)
  return result
}
