import { prisma } from '@/lib/prisma'
import { requireAuth, assertOwner } from '@/lib/auth-route'
import { ok, fail, safeHandler } from '@/lib/api'
import { fetchChannelStats, fetchRecentVideos } from '@/lib/integrations/youtube'

export const dynamic = 'force-dynamic'

// Consulta o YouTube sob demanda (token do canal ou API key global).
// Retorna apenas dados públicos do canal; nenhum token sai do servidor.
export const GET = safeHandler(async (req, { params }) => {
  const user = requireAuth(req)
  const channel = await prisma.channel.findUnique({ where: { id: params.id, userId: user.id } })
  if (!channel) return fail('Canal não encontrado.', 404)
  assertOwner(channel, user.id, 'Canal')

  try {
    const stats = await fetchChannelStats(channel)
    const videos = await fetchRecentVideos(channel, 12).catch(() => [])
    return ok({
      stats: {
        id: stats.id,
        title: stats.title,
        description: stats.description,
        thumbnail: stats.thumbnail,
        subscribers: stats.subscribers,
        views: stats.views,
        videos: stats.videos,
      },
      videos,
    })
  } catch (error) {
    return fail(error.message || 'Não foi possível consultar o YouTube.', 422, { available: false })
  }
})
