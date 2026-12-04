import { prisma } from '@/lib/prisma'
import { NextResponse } from 'next/server'
import { fetchChannelStats } from '@/lib/integrations/youtube'
import { checkChannelConnection } from '@/lib/integrations/platforms'
import { requireAuth } from '@/lib/auth-route'

export const dynamic = 'force-dynamic'

export async function GET(req, { params }) {
  const user = requireAuth(req)
  try {
    const channel = await prisma.channel.findUnique({
      where: { id: params.id, userId: user.id },
      include: {
        ideas: { orderBy: { updatedAt: 'desc' } },
        narrations: { orderBy: { updatedAt: 'desc' } },
        agents: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], include: { _count: { select: { conversations: true } } } },
        videos: { orderBy: { createdAt: 'desc' }, include: { publications: { orderBy: { updatedAt: 'desc' }, take: 1 } } },
        publications: { orderBy: { scheduledAt: 'asc' }, include: { video: true } },
        metrics: { orderBy: { date: 'desc' }, take: 30 },
        style: true,
      },
    })
    if (!channel) return NextResponse.json({ error: 'Canal não encontrado' }, { status: 404 })

    // Usa o token OAuth do canal quando disponível; cai para a API key global.
    let youtube = null
    let youtubeError = null
    if (channel.youtubeId) {
      try {
        const stats = await fetchChannelStats(channel)
        youtube = {
          id: stats.id,
          title: stats.title,
          thumbnail: stats.thumbnail || '',
          subscribers: stats.subscribers,
          views: stats.views,
          videos: stats.videos,
          uploadsPlaylistId: stats.uploadsPlaylistId,
        }
      } catch (error) {
        youtubeError = error.message || 'Não foi possível consultar o YouTube.'
      }
    }

    const connection = await checkChannelConnection(channel).catch(() => ({ connected: false }))
    const ideaCounts = channel.ideas.reduce((counts, idea) => {
      counts[idea.status] = (counts[idea.status] || 0) + 1
      return counts
    }, {})
    const latestMetric = channel.metrics[0] || null
    const now = Date.now()
    const publications = channel.publications.map(publication => ({
      ...publication,
      isUpcoming: publication.status === 'scheduled' && new Date(publication.scheduledAt).getTime() >= now,
    }))
    const upcoming = publications
      .filter(publication => publication.isUpcoming)
      .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
    const publishedCount = publications.filter(publication => publication.status === 'published').length

    return NextResponse.json({
      channel,
      ideas: channel.ideas,
      narrations: channel.narrations,
      ideaCounts,
      youtube,
      youtubeError,
      youtubeAvailable: Boolean(youtube),
      connection,
      agents: channel.agents,
      videos: channel.videos,
      publications,
      upcoming,
      publishedCount,
      latestMetric,
      style: channel.style ? JSON.parse(channel.style.summary || 'null') : null,
    })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Erro ao carregar visão do canal' }, { status: 500 })
  }
}
