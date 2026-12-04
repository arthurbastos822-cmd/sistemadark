import { readFile } from 'fs/promises'
import { prisma } from '@/lib/prisma'
import { requestJson, IntegrationError, logIntegration } from './http'
import { getChannelAccessToken, googleOAuthConfigured } from './google-oauth'

const API = 'https://www.googleapis.com/youtube/v3'
const UPLOAD_API = 'https://www.googleapis.com/upload/youtube/v3/videos'

export function youtubeConfigured() {
  return Boolean(process.env.YOUTUBE_API_KEY)
}

export function youtubeOAuthConfigured() {
  return Boolean(process.env.YOUTUBE_OAUTH_TOKEN || googleOAuthConfigured())
}

async function channelToken(channel) {
  if (!channel?.id) return null
  return getChannelAccessToken(channel.id).catch(() => null)
}

async function youtubeRequest(url, channel) {
  const token = await channelToken(channel)
  // Prefer Bearer token (OAuth) over API key for user-specific operations
  if (token) {
    return requestJson(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    }, { timeoutMs: 12000, retries: 1, provider: 'youtube' })
  }
  if (youtubeConfigured()) {
    url.searchParams.set('key', process.env.YOUTUBE_API_KEY)
    return requestJson(url.toString(), {}, { timeoutMs: 12000, retries: 1, provider: 'youtube' })
  }
  throw new IntegrationError('Conecte o canal com o Google ou configure YOUTUBE_API_KEY.', {
    code: 'MISSING_KEY', provider: 'youtube',
  })
}

function pickThumb(thumbs) {
  return thumbs?.maxres?.url || thumbs?.standard?.url || thumbs?.high?.url || thumbs?.medium?.url || thumbs?.default?.url || null
}

export async function fetchChannelStats(channel) {
  if (!channel?.youtubeId) throw new IntegrationError('Canal sem youtubeId configurado. Conecte o canal com o Google.', { code: 'MISSING_CHANNEL_ID', provider: 'youtube', status: 400 })
  const url = new URL(`${API}/channels`)
  url.searchParams.set('part', 'snippet,statistics,contentDetails')
  url.searchParams.set('id', channel.youtubeId)
  const { body } = await youtubeRequest(url, channel)
  const item = body?.items?.[0]
  if (!item) throw new IntegrationError('Canal não encontrado na API do YouTube.', { code: 'NOT_FOUND', provider: 'youtube', status: 404 })
  return {
    id: item.id,
    title: item.snippet?.title || channel.name,
    description: item.snippet?.description || null,
    thumbnail: pickThumb(item.snippet?.thumbnails),
    subscribers: Number(item.statistics?.subscriberCount || 0),
    views: Number(item.statistics?.viewCount || 0),
    videos: Number(item.statistics?.videoCount || 0),
    uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads || null,
    raw: item,
  }
}

export async function fetchRecentVideos(channel, maxResults = 12) {
  const stats = await fetchChannelStats(channel)
  if (!stats.uploadsPlaylistId) return []
  const playlistUrl = new URL(`${API}/playlistItems`)
  playlistUrl.searchParams.set('part', 'snippet,contentDetails')
  playlistUrl.searchParams.set('playlistId', stats.uploadsPlaylistId)
  playlistUrl.searchParams.set('maxResults', String(Math.min(50, maxResults)))
  const { body } = await youtubeRequest(playlistUrl, channel)
  const ids = (body?.items || []).map(item => item.contentDetails?.videoId).filter(Boolean)
  if (!ids.length) return []
  const videosUrl = new URL(`${API}/videos`)
  videosUrl.searchParams.set('part', 'snippet,statistics,contentDetails')
  videosUrl.searchParams.set('id', ids.join(','))
  const videos = await youtubeRequest(videosUrl, channel)
  return (videos.body?.items || []).map(item => ({
    id: item.id,
    title: item.snippet?.title || 'Vídeo sem título',
    description: item.snippet?.description || '',
    thumbnail: pickThumb(item.snippet?.thumbnails),
    publishedAt: item.snippet?.publishedAt || null,
    duration: item.contentDetails?.duration || null,
    views: Number(item.statistics?.viewCount || 0),
    likes: Number(item.statistics?.likeCount || 0),
    comments: Number(item.statistics?.commentCount || 0),
  }))
}

export async function syncChannelMetrics(channel) {
  if (!channel?.youtubeId) {
    return { available: false, reason: 'Canal sem youtubeId. Conecte com o Google para importar o canal.' }
  }
  const token = await channelToken(channel)
  if (!youtubeConfigured() && !token) {
    return { available: false, reason: 'Conecte o canal com o Google para liberar métricas e publicação.' }
  }
  try {
    const stats = await fetchChannelStats(channel)
    const recent = await fetchRecentVideos(channel, 12).catch(() => [])
    const likes = recent.reduce((sum, video) => sum + (video.likes || 0), 0)
    const comments = recent.reduce((sum, video) => sum + (video.comments || 0), 0)
    const shares = 0 // YouTube Data API não expõe compartilhamentos.
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const existing = await prisma.metric.findFirst({ where: { channelId: channel.id, date: today } })
    const data = {
      channelId: channel.id,
      date: today,
      views: stats.views,
      likes,
      comments,
      shares,
      followers: stats.subscribers,
      source: 'youtube',
    }
    const metric = existing
      ? await prisma.metric.update({ where: { id: existing.id }, data })
      : await prisma.metric.create({ data })
    await prisma.channel.update({
      where: { id: channel.id },
      data: { connectionStatus: 'connected', avatarUrl: stats.thumbnail || channel.avatarUrl || null },
    }).catch(() => {})
    return {
      available: true,
      metric,
      stats,
      recentVideos: recent,
      partial: true,
      note: 'Dados do YouTube Data API. Retenção, tempo de exibição e compartilhamentos exigem YouTube Analytics API/OAuth e podem não estar disponíveis.',
    }
  } catch (error) {
    await logIntegration({ provider: 'youtube', action: 'sync-metrics', status: 'error', message: error.message })
    return { available: false, reason: error.message }
  }
}

async function readVideoBuffer(video) {
  if (video.filePath) {
    try { return await readFile(video.filePath) } catch (error) {
      throw new IntegrationError(`Não foi possível ler o arquivo local: ${error.message}`, { provider: 'youtube', status: 400 })
    }
  }
  if (video.fileUrl && /^https?:\/\//.test(video.fileUrl)) {
    const response = await fetch(video.fileUrl)
    if (!response.ok) throw new IntegrationError('Não foi possível baixar o vídeo para envio.', { provider: 'youtube' })
    return Buffer.from(await response.arrayBuffer())
  }
  throw new IntegrationError('Vídeo sem arquivo local ou URL acessível.', { provider: 'youtube', status: 400 })
}

export async function publishToYouTube({ channel, video, publication }) {
  const token = await channelToken(channel) || process.env.YOUTUBE_OAUTH_TOKEN
  if (!token) {
    throw new IntegrationError('Conecte o canal com o Google para publicar de verdade no YouTube.', { code: 'MISSING_OAUTH', provider: 'youtube', status: 400 })
  }
  const buffer = await readVideoBuffer(video)
  const metadata = {
    snippet: {
      title: video.title,
      description: [video.description, video.caption, video.hashtags].filter(Boolean).join('\n\n'),
      tags: String(video.tags || '').split(',').map(tag => tag.trim()).filter(Boolean),
      categoryId: '22',
    },
    status: {
      privacyStatus: video.visibility || 'private',
    },
  }
  const initUrl = new URL(UPLOAD_API)
  initUrl.searchParams.set('part', 'snippet,status')
  initUrl.searchParams.set('uploadType', 'resumable')
  const init = await fetch(initUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': 'video/*',
      'X-Upload-Content-Length': String(buffer.length),
    },
    body: JSON.stringify(metadata),
  })
  if (!init.ok) {
    const text = await init.text()
    throw new IntegrationError(`Falha ao iniciar upload no YouTube: ${text.slice(0, 240)}`, { provider: 'youtube' })
  }
  const uploadUrl = init.headers.get('location')
  if (!uploadUrl) throw new IntegrationError('O YouTube não retornou a URL de upload.', { provider: 'youtube' })
  const upload = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/*', 'Content-Length': String(buffer.length) },
    body: buffer,
  })
  const body = await upload.json().catch(() => ({}))
  if (!upload.ok) throw new IntegrationError(body?.error?.message || 'Falha no upload do vídeo.', { provider: 'youtube' })
  return { externalId: body.id, url: body.id ? `https://youtu.be/${body.id}` : null }
}

export async function checkYouTubeConnection(channel) {
  if (!channel?.youtubeId) return { connected: false, reason: 'Canal sem youtubeId. Conecte com o Google para importar o canal.' }
  const token = await channelToken(channel)
  if (token) return { connected: true, reason: 'Canal conectado via OAuth do Google.' }
  if (process.env.YOUTUBE_OAUTH_TOKEN) return { connected: true, reason: 'Token OAuth global configurado.' }
  if (youtubeConfigured()) return { connected: true, reason: 'Leitura habilitada por YOUTUBE_API_KEY.' }
  return { connected: false, reason: 'Conecte o canal com o Google para habilitar publicação e métricas.' }
}
