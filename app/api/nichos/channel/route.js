import { prisma } from '@/lib/prisma'
const API_BASE = 'https://www.googleapis.com/youtube/v3'

function pickThumb(thumbs) {
  return thumbs?.maxres?.url || thumbs?.standard?.url || thumbs?.high?.url || thumbs?.medium?.url || thumbs?.default?.url || ''
}
function parseDuration(iso) {
  if (!iso) return null
  const m = String(iso).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  if (!m) return null
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
}
async function fetchJson(endpoint, params = {}) {
  const path = endpoint === 'search.list' ? '/search' : endpoint === 'channels.list' ? '/channels' : endpoint === 'videos.list' ? '/videos' : endpoint
  if (!process.env.YOUTUBE_API_KEY) {
    const err = new Error('Missing YOUTUBE_API_KEY')
    err.code = 'MISSING_KEY'
    throw err
  }
  const url = new URL(API_BASE + path)
  url.searchParams.set('key', String(process.env.YOUTUBE_API_KEY).trim())
  for (const k in params) if (params[k] !== undefined && params[k] !== null && params[k] !== '') url.searchParams.set(k, params[k])
  const res = await fetch(url)
  let body = null
  try { body = await res.json() } catch {}
  if (!res.ok) {
    const msg = (body && body.error && body.error.message) || `YouTube API ${res.status}`
    const e = new Error(msg)
    e.code = (body && body.error && body.error.code) || res.status
    throw e
  }
  return body
}

export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const channelId = (searchParams.get('id') || '').trim()
  if (!channelId) return Response.json({ error: 'Parâmetro id é obrigatório.' }, { status: 400 })
  try {
    const cached = await prisma.apiCache.findFirst({ where: { endpoint: 'channels.list', params: 'channel:' + channelId } })
    let baseData
    if (cached?.payload) { baseData = JSON.parse(cached.payload) } else {
      baseData = await fetchJson('channels.list', { part: 'snippet,statistics', id: channelId })
      await prisma.apiCache.create({ data: { endpoint: 'channels.list', params: 'channel:' + channelId, payload: JSON.stringify(baseData) } }).catch(() => {})
    }
    const ch = baseData.items?.[0] || null
    if (!ch) return Response.json({ error: 'Canal não encontrado.' }, { status: 404 })
    const stats = ch.statistics || {}
    const subs = Number(stats.subscriberCount || 0)
    const vws = Number(stats.viewCount || 0)
    const count = Number(stats.videoCount || 0)

    // Busca dos últimos vídeos (mostra recentes)
    const ser = await fetchJson('search.list', { part: 'snippet', channelId, type: 'video', maxResults: 10, orderBy: 'date', regionCode: 'BR' })
    const ids = (ser.items || []).map(i => i.id?.videoId).filter(Boolean)
    let recent = []
    if (ids.length) {
      const vb = await fetchJson('videos.list', { part: 'snippet,statistics,contentDetails', id: ids.join(',') })
      recent = (vb.items || []).map(item => {
        const durationSeconds = parseDuration(item.contentDetails?.duration)
        return {
          id: item.id,
          title: item.snippet?.title || '',
          thumbnail: pickThumb(item.snippet?.thumbnails),
          publishedAt: item.snippet?.publishedAt || undefined,
          viewCount: item.statistics?.viewCount || undefined,
          likeCount: item.statistics?.likeCount || undefined,
          commentCount: item.statistics?.commentCount || undefined,
          durationSeconds,
          watchUrl: `https://www.youtube.com/watch?v=${item.id}`,
        }
      })
    }
    const recentTotalViews = recent.reduce((a, b) => a + Number(b.viewCount || 0), 0)
    const recentAvg = recent.length ? recentTotalViews / recent.length : null
    const ageDays = ch.snippet?.publishedAt ? Math.floor((Date.now() - new Date(ch.snippet.publishedAt).getTime()) / 86400000) : null
    const avgByVideo = count ? vws / count : null
    const relPerformance = recentAvg && avgByVideo ? recentAvg / avgByVideo : null
    const uploads = recent.map(r => r.publishedAt).filter(Boolean)
    const recentFrequencyDays = uploads.length > 1 ? Math.floor((new Date(uploads[0]).getTime() - new Date(uploads[uploads.length - 1]).getTime()) / (uploads.length - 1) / 86400000) : null
    const recentThumbnails = recent.slice(0, 3).map(r => ({ title: r.title, thumbnail: r.thumbnail, viewCount: r.viewCount, durationSeconds: r.durationSeconds, watchUrl: r.watchUrl }))
    return Response.json({
      id: ch.id,
      title: ch.snippet?.title || '',
      thumbnail: pickThumb(ch.snippet?.thumbnails),
      description: ch.snippet?.description || '',
      publishedAt: ch.snippet?.publishedAt || undefined,
      subscriberCount: stats.subscriberCount ? String(stats.subscriberCount) : undefined,
      viewCount: stats.viewCount ? String(stats.viewCount) : undefined,
      videoCount: stats.videoCount ? String(stats.videoCount) : undefined,
      hiddenSubscriberCount: !!stats.hiddenSubscriberCount,
      ageDays,
      recentAverageViews: recentAvg ? String(Math.round(recentAvg)) : undefined,
      recentFrequencyDays,
      relPerformance,
      avgByVideo: avgByVideo ? String(Math.round(avgByVideo)) : undefined,
      recentThumbnails,
      recentVideos: recent,
      youtubeUrl: `https://www.youtube.com/channel/${ch.id}`,
    })
  } catch (e) {
    console.error(e)
    const status = e.code === 'MISSING_KEY' ? 503 : 500
    return Response.json({ error: e.message || 'Falha ao analisar canal.' }, { status })
  }
}
