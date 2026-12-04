import { prisma } from '@/lib/prisma'
import { ok, safeHandler, text } from '@/lib/api'
import { PERIODS, PLATFORM_MAP } from '@/lib/constants'
import { fetchPlatformMetrics, listPlatformDefinitions } from '@/lib/integrations/platforms'
import { parseJson } from '@/lib/integrations/video'
import { requireAuth } from '@/lib/auth-route'

export const dynamic = 'force-dynamic'

function periodFrom(value) {
  return PERIODS.find(period => period.id === value) || PERIODS[1]
}

function sum(list, key) {
  return list.reduce((total, item) => total + (Number(item?.[key]) || 0), 0)
}

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const period = periodFrom(searchParams.get('period'))
  const platform = text(searchParams.get('platform'), '')
  const status = text(searchParams.get('status'), '')
  const channelId = text(searchParams.get('channelId'), '')
  const sync = searchParams.get('sync') === '1'
  const since = period.days ? new Date(Date.now() - period.days * 24 * 60 * 60 * 1000) : null

  const where = { userId: user.id }
  if (platform) where.platform = platform
  if (status) where.status = status
  if (channelId) where.id = channelId

  const channels = await prisma.channel.findMany({
    where,
    orderBy: { createdAt: 'asc' },
    include: {
      agents: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
      videos: { select: { id: true, title: true, status: true, publishedAt: true, createdAt: true } },
      publications: { orderBy: { updatedAt: 'desc' }, take: 20, include: { video: { select: { id: true, title: true, thumbnailUrl: true } } } },
      metrics: { ...(since ? { where: { date: { gte: since } } } : {}), orderBy: { date: 'asc' } },
      style: true,
    },
  })

  const synced = {}
  if (sync) {
    await Promise.allSettled(channels.map(async channel => {
      const result = await fetchPlatformMetrics(channel)
      synced[channel.id] = result
    }))
  }

  const activities = await prisma.integrationLog.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 12,
  })

  const items = channels.map(channel => {
    const metrics = channel.metrics
    const latest = metrics[metrics.length - 1] || null
    const first = metrics[0] || null
    const publishedVideos = channel.videos.filter(video => video.status === 'published').length
    const scheduledVideos = channel.publications.filter(publication => publication.status === 'scheduled').length
    const lastPublication = channel.publications.find(publication => publication.status === 'published' || publication.publishedAt) || null
    const growth = latest && first && metrics.length > 1 ? latest.followers - first.followers : null
    const connection = PLATFORM_MAP[channel.platform] || null
    const syncResult = synced[channel.id]
    const metricsAvailable = Boolean(latest)
    const note = syncResult && !syncResult.available
      ? syncResult.reason
      : metricsAvailable
        ? 'Métricas normalizadas a partir da última sincronização.'
        : 'A plataforma ainda não forneceu métricas para este canal. Use “Sincronizar métricas” quando a integração estiver configurada.'
    return {
      id: channel.id,
      name: channel.name,
      platform: channel.platform,
      platformLabel: connection?.label || channel.platform,
      avatarUrl: channel.avatarUrl,
      handle: channel.handle,
      niche: channel.niche,
      description: channel.description,
      language: channel.language,
      status: channel.status,
      connectionStatus: channel.connectionStatus,
      createdAt: channel.createdAt,
      agents: channel.agents.map(agent => ({
        id: agent.id,
        name: agent.name,
        role: agent.role,
        status: agent.status,
        isPrimary: agent.isPrimary,
        connected: agent.connected,
        lastActivityAt: agent.lastActivityAt,
      })),
      primaryAgent: channel.agents.find(agent => agent.isPrimary) || channel.agents[0] || null,
      publishedVideos,
      scheduledVideos,
      views: latest?.views ?? null,
      likes: latest?.likes ?? null,
      comments: latest?.comments ?? null,
      shares: latest?.shares ?? null,
      followers: latest?.followers ?? null,
      growth,
      lastPublication: lastPublication ? {
        id: lastPublication.id,
        status: lastPublication.status,
        scheduledAt: lastPublication.scheduledAt,
        publishedAt: lastPublication.publishedAt,
        video: lastPublication.video,
      } : null,
      metricsAvailable,
      metricsNote: note,
      style: channel.style ? parseJson(channel.style.summary, null) : null,
      recentActivities: activities.filter(activity => activity.provider === channel.platform || activity.provider === 'anthropic').slice(0, 3),
    }
  })

  const summary = {
    channels: items.length,
    connected: items.filter(item => item.connectionStatus === 'connected').length,
    publishedVideos: items.reduce((total, item) => total + item.publishedVideos, 0),
    scheduledVideos: items.reduce((total, item) => total + item.scheduledVideos, 0),
    views: items.some(item => item.views !== null) ? items.reduce((total, item) => total + (item.views || 0), 0) : null,
    likes: items.some(item => item.likes !== null) ? items.reduce((total, item) => total + (item.likes || 0), 0) : null,
    comments: items.some(item => item.comments !== null) ? items.reduce((total, item) => total + (item.comments || 0), 0) : null,
    shares: items.some(item => item.shares !== null) ? items.reduce((total, item) => total + (item.shares || 0), 0) : null,
    followers: items.some(item => item.followers !== null) ? items.reduce((total, item) => total + (item.followers || 0), 0) : null,
    growth: items.some(item => item.growth !== null) ? items.reduce((total, item) => total + (item.growth || 0), 0) : null,
    metricsAvailable: items.some(item => item.metricsAvailable),
  }

  return ok({
    generatedAt: new Date().toISOString(),
    period: { id: period.id, label: period.label, days: period.days },
    filters: { platform, status, channelId },
    summary,
    channels: items,
    activities,
    platforms: listPlatformDefinitions(),
    note: summary.metricsAvailable
      ? 'Métricas vindas das plataformas conectadas. Campos ausentes são exibidos como indisponíveis.'
      : 'Nenhuma métrica real disponível ainda. Nada foi inventado: conecte uma plataforma e sincronize.',
  })
})
