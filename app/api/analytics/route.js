import { prisma } from '@/lib/prisma'
import { ok, safeHandler, text } from '@/lib/api'
import { requireAuth } from '@/lib/auth-route'
import { PERIODS, PLATFORM_MAP } from '@/lib/constants'
import { fetchRecentVideos, youtubeConfigured } from '@/lib/integrations/youtube'
import { syncChannelMetrics } from '@/lib/integrations/youtube'
import { suggestImprovements } from '@/lib/integrations/ai'

export const dynamic = 'force-dynamic'

function periodFrom(value) {
  return PERIODS.find(period => period.id === value) || PERIODS[1]
}

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10)
}

function sum(list, key) {
  return list.reduce((total, item) => total + (Number(item?.[key]) || 0), 0)
}

function average(list) {
  const values = list.filter(value => value !== null && value !== undefined && Number.isFinite(Number(value)))
  if (!values.length) return null
  return values.reduce((total, value) => total + Number(value), 0) / values.length
}

async function collectVideoMetrics(channel) {
  if (!youtubeConfigured() || !channel.youtubeId) return { available: false, reason: youtubeConfigured() ? 'Canal sem youtubeId.' : 'YOUTUBE_API_KEY não configurada.' }
  try {
    const videos = await fetchRecentVideos(channel, 20)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    for (const video of videos) {
      const existing = await prisma.metric.findFirst({ where: { channelId: channel.id, videoId: video.id, date: today } })
      const data = {
        channelId: channel.id,
        videoId: video.id,
        date: today,
        views: video.views,
        likes: video.likes,
        comments: video.comments,
        shares: 0,
        source: 'youtube',
      }
      if (existing) await prisma.metric.update({ where: { id: existing.id }, data })
      else await prisma.metric.create({ data })
    }
    return { available: true, videos }
  } catch (error) {
    return { available: false, reason: error.message, videos: [] }
  }
}

export const GET = safeHandler(async req => {
  const user = requireAuth(req)
  const { searchParams } = new URL(req.url)
  const period = periodFrom(searchParams.get('period'))
  const channelId = text(searchParams.get('channelId'), '')
  const videoId = text(searchParams.get('videoId'), '')
  const sync = searchParams.get('sync') === '1'
  const since = period.days ? new Date(Date.now() - period.days * 24 * 60 * 60 * 1000) : null

  const channels = await prisma.channel.findMany({
    where: channelId ? { id: channelId, userId: user.id } : { userId: user.id },
    orderBy: { createdAt: 'asc' },
  })
  if (!channels.length) {
    return ok({
      available: false,
      period,
      channels: [],
      metrics: {},
      series: [],
      videos: { best: [], worst: [] },
      bestTimes: [],
      comparison: [],
      suggestions: suggestImprovements({ channel: null }),
      availability: {},
      note: 'Nenhum canal cadastrado. Cadastre um canal para começar a análise.',
    })
  }

  if (sync) {
    await Promise.allSettled(channels.map(channel => syncChannelMetrics(channel)))
  }
  const videoResults = {}
  await Promise.allSettled(channels.map(async channel => { videoResults[channel.id] = await collectVideoMetrics(channel) }))

  const userChannelIds = new Set(channels.map(c => c.id))
  const metrics = await prisma.metric.findMany({
    where: {
      ...(since ? { date: { gte: since } } : {}),
      ...(channelId ? { channelId, channelId: { in: Array.from(userChannelIds) } } : {}),
      ...(videoId ? { videoId } : {}),
      channelId: { in: Array.from(userChannelIds) },
    },
    orderBy: { date: 'asc' },
  })

  const channelMetrics = metrics.filter(metric => !metric.videoId)
  const videoMetrics = metrics.filter(metric => metric.videoId)
  const latestByChannel = new Map()
  const firstByChannel = new Map()
  for (const metric of channelMetrics) {
    latestByChannel.set(metric.channelId, metric)
    if (!firstByChannel.has(metric.channelId)) firstByChannel.set(metric.channelId, metric)
  }

  const totals = {
    views: channelMetrics.length ? sum([...latestByChannel.values()], 'views') : null,
    periodViews: channelMetrics.length && channelMetrics.some(metric => metric.channelId && latestByChannel.get(metric.channelId) !== firstByChannel.get(metric.channelId))
      ? [...latestByChannel.values()].reduce((total, latest) => {
        const first = firstByChannel.get(latest.channelId)
        return total + Math.max(0, (latest.views || 0) - (first?.views || 0))
      }, 0)
      : null,
    likes: channelMetrics.length ? sum([...latestByChannel.values()], 'likes') : null,
    comments: channelMetrics.length ? sum([...latestByChannel.values()], 'comments') : null,
    shares: channelMetrics.length ? sum([...latestByChannel.values()], 'shares') : null,
    followers: channelMetrics.length ? sum([...latestByChannel.values()], 'followers') : null,
    followersGrowth: channelMetrics.length
      ? [...latestByChannel.values()].reduce((total, latest) => {
        const first = firstByChannel.get(latest.channelId)
        return total + ((latest.followers || 0) - (first?.followers || 0))
      }, 0)
      : null,
    watchTimeMinutes: channelMetrics.some(metric => metric.watchTimeMinutes) ? sum([...latestByChannel.values()], 'watchTimeMinutes') : null,
    retention: average(channelMetrics.map(metric => metric.retention)),
    engagementRate: null,
  }
  if (totals.views && totals.views > 0 && totals.likes !== null) {
    totals.engagementRate = ((totals.likes + (totals.comments || 0) + (totals.shares || 0)) / totals.views) * 100
  }

  const byDay = new Map()
  for (const metric of channelMetrics) {
    const key = dayKey(metric.date)
    const current = byDay.get(key) || { date: key, views: 0, likes: 0, comments: 0, shares: 0, followers: 0, count: 0 }
    current.views += metric.views || 0
    current.likes += metric.likes || 0
    current.comments += metric.comments || 0
    current.shares += metric.shares || 0
    current.followers += metric.followers || 0
    current.count += 1
    byDay.set(key, current)
  }
  const series = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))

  const videos = await prisma.video.findMany({
    where: {
      channelId: { in: Array.from(userChannelIds) },
      ...(channelId ? { channelId } : {}),
      ...(videoId ? { id: videoId } : {}),
    },
    include: { channel: true },
    orderBy: { createdAt: 'desc' },
  })
  const videoById = new Map(videos.map(video => [video.id, video]))
  const videoAgg = new Map()
  for (const metric of videoMetrics) {
    if (!metric.videoId) continue
    const current = videoAgg.get(metric.videoId) || { id: metric.videoId, views: 0, likes: 0, comments: 0, shares: 0 }
    current.views += metric.views || 0
    current.likes += metric.likes || 0
    current.comments += metric.comments || 0
    current.shares += metric.shares || 0
    videoAgg.set(metric.videoId, current)
  }
  const rankedVideos = [...videoAgg.values()]
    .map(item => ({ ...item, title: videoById.get(item.id)?.title || 'Vídeo', channel: videoById.get(item.id)?.channel?.name || '—', publishedAt: videoById.get(item.id)?.publishedAt || null }))
    .sort((a, b) => b.views - a.views)
  const best = rankedVideos.slice(0, 5)
  const worst = [...rankedVideos].reverse().slice(0, 5)

  const bestTimes = []
  const timeAgg = new Map()
  for (const video of videos) {
    if (!video.publishedAt) continue
    const metric = videoAgg.get(video.id)
    if (!metric) continue
    const date = new Date(video.publishedAt)
    const key = `${date.getDay()}-${date.getHours()}`
    const current = timeAgg.get(key) || { weekday: date.getDay(), hour: date.getHours(), views: 0, count: 0 }
    current.views += metric.views
    current.count += 1
    timeAgg.set(key, current)
  }
  const weekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
  for (const item of timeAgg.values()) {
    bestTimes.push({ weekday: weekdays[item.weekday], hour: `${String(item.hour).padStart(2, '0')}:00`, averageViews: Math.round(item.views / item.count), samples: item.count })
  }
  bestTimes.sort((a, b) => b.averageViews - a.averageViews)

  const comparison = channels.map(channel => {
    const latest = latestByChannel.get(channel.id)
    const first = firstByChannel.get(channel.id)
    return {
      id: channel.id,
      name: channel.name,
      platform: channel.platform,
      platformLabel: PLATFORM_MAP[channel.platform]?.label || channel.platform,
      views: latest?.views ?? null,
      followers: latest?.followers ?? null,
      growth: latest && first ? (latest.followers || 0) - (first.followers || 0) : null,
      engagementRate: latest?.views ? (((latest.likes || 0) + (latest.comments || 0) + (latest.shares || 0)) / latest.views) * 100 : null,
    }
  })

  let trend = null
  if (series.length >= 4) {
    const half = Math.floor(series.length / 2)
    const firstHalf = series.slice(0, half).reduce((total, item) => total + item.views, 0)
    const secondHalf = series.slice(half).reduce((total, item) => total + item.views, 0)
    trend = { direction: secondHalf >= firstHalf ? 'up' : 'down', change: firstHalf ? ((secondHalf - firstHalf) / firstHalf) * 100 : null }
  }

  const availability = {
    views: channelMetrics.length > 0,
    watchTime: totals.watchTimeMinutes !== null,
    retention: totals.retention !== null,
    likes: channelMetrics.length > 0,
    comments: channelMetrics.length > 0,
    shares: channelMetrics.some(metric => metric.shares > 0),
    engagement: totals.engagementRate !== null,
    followers: channelMetrics.length > 0,
    bestTimes: bestTimes.length > 0,
    videoPerformance: rankedVideos.length > 0,
    note: channelMetrics.length
      ? 'Dados normalizados a partir das plataformas conectadas. Métricas ausentes não são estimadas.'
      : 'A plataforma ainda não forneceu métricas. Nada foi inventado; use “Sincronizar” quando houver integração.',
  }

  const targetChannel = channels.find(channel => channel.id === channelId) || channels[0]
  return ok({
    available: channelMetrics.length > 0,
    period: { id: period.id, label: period.label, days: period.days },
    generatedAt: new Date().toISOString(),
    channels: channels.map(channel => ({ id: channel.id, name: channel.name, platform: channel.platform, platformLabel: PLATFORM_MAP[channel.platform]?.label || channel.platform })),
    videos: videos.map(video => ({ id: video.id, title: video.title, channelId: video.channelId, channel: video.channel?.name || '—', status: video.status, publishedAt: video.publishedAt })),
    totals,
    series,
    performance: { best, worst },
    bestTimes,
    comparison,
    trend,
    suggestions: suggestImprovements({ channel: targetChannel, metrics: channelMetrics, topVideos: best }),
    availability,
    videoSync: Object.values(videoResults).map(result => ({ available: result.available, reason: result.reason })),
    note: availability.note,
  })
})
