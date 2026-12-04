import { prisma } from '@/lib/prisma'
import { checkChannelConnection, publishVideo } from './integrations/platforms'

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
    const result = await publishVideo({ channel: publication.channel, video: publication.video, publication })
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
    const failed = await prisma.publication.update({
      where: { id: publication.id },
      data: { status: 'failed', error: error.message },
      include: { video: true, channel: true },
    })
    await prisma.video.update({ where: { id: publication.videoId }, data: { status: 'failed' } })
    return { publication: failed, simulated: false, error: error.message }
  }
}

export async function channelPublishReadiness(channel) {
  if (!channel) return { connected: false, reason: 'Canal não encontrado.' }
  const result = await checkChannelConnection(channel)
  return result
}
