import { readFile } from 'fs/promises'
import { prisma } from '@/lib/prisma'
import { requestJson, IntegrationError, logIntegration } from './http'
import { getChannelAccessToken, googleOAuthConfigured } from './google-oauth'

const API = 'https://www.googleapis.com/youtube/v3'
const UPLOAD_API = 'https://www.googleapis.com/upload/youtube/v3/videos'

// ─────────────────────────────────────────────────────────────
// Erros do YouTube: classificação para retry/reconexão
// ─────────────────────────────────────────────────────────────

/**
 * Erro da API do YouTube com classe definida:
 * - 'auth'       → token expirado/inválido ou refresh falhou (canal precisa reconectar)
 * - 'quota'      → quotaExceeded (esperar ciclo de quota)
 * - 'rate'       → rateLimitExceeded (backoff curto)
 * - 'validation' → payload inválido (não retentar sem mudança)
 * - 'transient'  → 5xx/rede (retentar com backoff)
 */
export class YouTubeApiError extends IntegrationError {
  constructor(message, { errorClass = 'transient', httpStatus = null, reason = null, ...rest } = {}) {
    super(message, { code: `YOUTUBE_${errorClass.toUpperCase()}`, status: httpStatus || 502, retryable: errorClass === 'transient' || errorClass === 'quota' || errorClass === 'rate', provider: 'youtube', ...rest })
    this.name = 'YouTubeApiError'
    this.errorClass = errorClass
    this.httpStatus = httpStatus
    this.reason = reason
  }
}

// Mapeia as categorias internas do sistema para IDs numéricos do YouTube.
const YOUTUBE_CATEGORY_IDS = {
  education: '27',
  science: '27',
  entertainment: '24',
  tech: '28',
  business: '28',
  lifestyle: '24',
  gaming: '20',
  news: '25',
  sports: '17',
  music: '10',
  other: '22',
}

function parseGoogleError(bodyText) {
  try {
    const parsed = JSON.parse(bodyText)
    return parsed?.error || null
  } catch {
    return null
  }
}

export function classifyYouTubeFailure(httpStatus, bodyText, networkError = false) {
  const google = parseGoogleError(bodyText)
  const reason = google?.errors?.[0]?.reason || null
  if (networkError) return { errorClass: 'transient', reason: 'network' }
  if (httpStatus === 401) return { errorClass: 'auth', reason: 'invalid_credentials' }
  if (httpStatus === 403) {
    if (reason === 'quotaExceeded') return { errorClass: 'quota', reason }
    if (reason === 'rateLimitExceeded') return { errorClass: 'rate', reason }
    return { errorClass: 'auth', reason: reason || 'access_denied' }
  }
  if (httpStatus === 400) return { errorClass: 'validation', reason }
  if (httpStatus === 404) return { errorClass: 'validation', reason: 'not_found' }
  if (httpStatus === 429) return { errorClass: 'rate', reason: 'too_many_requests' }
  if (httpStatus >= 500) return { errorClass: 'transient', reason: `http_${httpStatus}` }
  return { errorClass: 'transient', reason }
}

function uploadError(httpStatus, bodyText, context, networkError = false) {
  const { errorClass, reason } = classifyYouTubeFailure(httpStatus, bodyText, networkError)
  const google = parseGoogleError(bodyText)
  const message = google?.errors?.[0]?.message || bodyText?.slice(0, 240) || `Falha no ${context}`
  return new YouTubeApiError(message, { errorClass, httpStatus, reason })
}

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

export async function publishToYouTube({ channel, video, publication, onProgress }) {
  const token = await channelToken(channel) || process.env.YOUTUBE_OAUTH_TOKEN
  if (!token) {
    throw new YouTubeApiError('Conecte o canal com o Google para publicar de verdade no YouTube.', { errorClass: 'auth', code: 'MISSING_OAUTH' })
  }
  const buffer = await readVideoBuffer(video)
  const total = buffer.length
  const madeForKids = video.madeForKids === true || video.madeForKids === 'yes' || video.madeForKids === 'likely'
  const metadata = {
    snippet: {
      title: String(video.title || 'Sem título').slice(0, 100),
      description: [video.description, video.caption, video.hashtags].filter(Boolean).join('\n\n').slice(0, 5000),
      tags: String(video.tags || '').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 30),
      categoryId: YOUTUBE_CATEGORY_IDS[video.category] || YOUTUBE_CATEGORY_IDS.other,
    },
    status: {
      privacyStatus: ['public', 'unlisted', 'private'].includes(video.visibility) ? video.visibility : 'private',
      license: 'youtube',
      embeddable: true,
      madeForKids,
    },
  }
  const emit = pct => {
    const step = Math.floor(pct / 25) * 25
    if (onProgress && step !== undefined && step >= 0 && step <= 100) {
      onProgress(step).catch(() => {})
    }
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
      'X-Upload-Content-Length': String(total),
    },
    body: JSON.stringify(metadata),
  })
  if (!init.ok) {
    const text = await init.text()
    const classified = uploadError(init.status, text, 'início do upload')
    await logIntegration({ provider: 'youtube', action: 'publish-init', status: 'error', message: classified.message, entityId: publication?.id || null })
    throw classified
  }
  const uploadUrl = init.headers.get('location')
  if (!uploadUrl) throw new YouTubeApiError('O YouTube não retornou a URL de upload.', { errorClass: 'transient' })

  // Upload em blocos de 16 MB com retomada (308 → continuar do último byte).
  const CHUNK = 16 * 1024 * 1024
  let offset = 0
  let attempts = 0
  let lastStatus = 0
  let stuck = 0
  while (true) {
    const start = offset
    const end = Math.min(offset + CHUNK - 1, total - 1)
    const chunk = buffer.subarray(start, end + 1)
    const upload = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/*',
        'Content-Range': `bytes ${start}-${end}/${total}`,
      },
      body: chunk,
    })
    lastStatus = upload.status
    if (upload.status === 308) {
      // Pede para retomar a partir do byte informado.
      // YouTube returns `Range: bytes=0-<last-byte>`; the next request must
      // start one byte after the reported last byte, not at the range start.
      const range = upload.headers.get('range') || ''
      const lastByte = Number(range.match(/-(\d+)\s*$/)?.[1] || -1)
      const resumeAfter = lastByte + 1
      if (resumeAfter > offset) {
        offset = resumeAfter
        stuck = 0
      } else {
        stuck += 1
        if (stuck >= 3) throw new YouTubeApiError('O YouTube não avançou o upload (308 repetido).', { errorClass: 'transient', httpStatus: 308 })
      }
      emit(Math.round((offset / total) * 100))
      continue
    }
    if (upload.ok) {
      // Só considera concluído o upload se chegou ao fim.
      const finished = end + 1 >= total
      if (!finished) {
        offset = end + 1
        attempts += 1
        if (attempts > 3) throw new YouTubeApiError('O YouTube confirmou, mas o arquivo não foi enviado por completo.', { errorClass: 'transient', httpStatus: 200 })
        emit(Math.round((offset / total) * 100))
        continue
      }
      const body = await upload.json().catch(() => ({}))
      emit(100)
      const externalId = body.id
      let thumbnailSet = false
      if (externalId && video.thumbnailUrl) {
        thumbnailSet = await setVideoThumbnail({ channel, video, videoId: externalId }).catch(() => false)
      }
      await logIntegration({ provider: 'youtube', action: 'publish', status: 'ok', message: externalId ? `Vídeo ${externalId}` : 'Upload concluído', entityId: publication?.id || null })
      return { externalId, url: externalId ? `https://youtu.be/${externalId}` : null, simulated: false, thumbnailSet, message: externalId ? 'Vídeo enviado ao YouTube com sucesso.' : 'Upload concluído.' }
    }
    const text = await upload.text()
    attempts += 1
    if (attempts <= 2 && (upload.status === 400 || upload.status === 411 || upload.status === 416)) {
      // 416/400 por range fora do esperado: tenta retomar.
      offset = end + 1
      continue
    }
    const classified = uploadError(upload.status, text, 'envio do vídeo')
    await logIntegration({ provider: 'youtube', action: 'publish', status: 'error', message: classified.message, entityId: publication?.id || null })
    throw classified
  }
  throw new YouTubeApiError(`Upload interrompido (último HTTP ${lastStatus}).`, { errorClass: 'transient', httpStatus: lastStatus })
}

export async function setVideoThumbnail({ channel, video, videoId }) {
  if (!video?.thumbnailUrl || !videoId) return false
  const token = await channelToken(channel) || process.env.YOUTUBE_OAUTH_TOKEN
  if (!token) return false
  let buffer
  if (video.thumbnailUrl.startsWith('data:')) {
    buffer = Buffer.from(video.thumbnailUrl.split(',')[1], 'base64')
  } else {
    const response = await fetch(video.thumbnailUrl)
    if (!response.ok) return false
    buffer = Buffer.from(await response.arrayBuffer())
  }
  if (buffer.length > 10 * 1024 * 1024) return false
  const url = `${API}/thumbnails/set`
  const upload = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' },
    body: buffer,
  })
  return upload.ok
}

// Edita a descrição do canal no YouTube.
//
// Por que brandingSettings e não snippet: a API do YouTube (v3) rejeita
// `channels.update?part=snippet` com HTTP 400 ERROR_PART_UNEXPECTED — a parte
// `snippet` não é gravável nesse endpoint. A descrição editável pelo dono vive em
// `brandingSettings.channel.description`, que aceita PUT e reflete no canal.
// O título (`brandingSettings.channel.title`) é read-only via API: a chamada
// retorna 200 mas o YouTube ignora a mudança; o título só muda no YouTube Studio.
// Por isso só a descrição é sincronizada e reportamos titleChanged=false.
// Retorna a confirmação real da API (releitura) — nada é assumido.
export async function updateChannelDetails({ channel, name, description }) {
  if (!channel?.youtubeId) throw new YouTubeApiError('Canal sem youtubeId. Conecte com o Google antes de editar.', { errorClass: 'validation' })
  const token = await channelToken(channel)
  if (!token) throw new YouTubeApiError('Conecte o canal com o Google para editar os dados no YouTube.', { errorClass: 'auth', code: 'MISSING_OAUTH' })

  // 1) Lê o estado atual completo (precisa preservar imagem/idioma etc.).
  const getUrl = new URL(`${API}/channels`)
  getUrl.searchParams.set('part', 'snippet,brandingSettings')
  getUrl.searchParams.set('id', channel.youtubeId)
  const getRes = await fetch(getUrl, { headers: { Authorization: `Bearer ${token}` } })
  const getText = await getRes.text()
  if (!getRes.ok) throw uploadError(getRes.status, getText, 'leitura do canal')
  const current = (JSON.parse(getText || '{}').items || [])[0]
  if (!current) throw new YouTubeApiError('Canal não encontrado no YouTube.', { errorClass: 'validation', reason: 'not_found' })

  const branding = current.brandingSettings || {}
  const channelBranding = branding.channel || {}
  const currentDesc = channelBranding.description ?? current.snippet?.description ?? ''

  // 2) Só grava se a descrição realmente mudou.
  const desiredDesc = description !== undefined ? String(description).trim().slice(0, 1000) : undefined
  const descChanged = desiredDesc !== undefined && desiredDesc !== String(currentDesc).trim()

  if (descChanged) {
    const putUrl = new URL(`${API}/channels`)
    putUrl.searchParams.set('part', 'brandingSettings')
    const putRes = await fetch(putUrl, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: channel.youtubeId,
        brandingSettings: {
          ...branding,
          channel: { ...channelBranding, description: desiredDesc },
        },
      }),
    })
    const putText = await putRes.text()
    if (!putRes.ok) throw uploadError(putRes.status, putText, 'edição do canal')
  }

  // 3) Relê para confirmar o valor aplicado (nada é assumido).
  // O YouTube propaga a mudança de façon assíncrona (5-30s), então a releitura
  // imediata pode devolver o valor antigo do cache. Fazemos polling curto.
  let verified = current
  let confirmedDesc = currentDesc
  if (descChanged) {
    const deadline = Date.now() + 30000
    while (Date.now() < deadline) {
      const verifyRes = await fetch(getUrl, { headers: { Authorization: `Bearer ${token}` } })
      const verifyText = await verifyRes.text()
      if (!verifyRes.ok) throw uploadError(verifyRes.status, verifyText, 'verificação do canal')
      verified = (JSON.parse(verifyText || '{}').items || [])[0] || current
      confirmedDesc = verified.brandingSettings?.channel?.description ?? verified.snippet?.description ?? ''
      if (String(confirmedDesc).trim() === desiredDesc) break
      await new Promise((r) => setTimeout(r, 3000))
    }
    // Se o PUT foi aceito (2xx) mas a propagação ainda não chegou, não é falha:
    // reportamos como aceito-pendente em vez de mentir sobre o valor.
    if (String(confirmedDesc).trim() !== desiredDesc) {
      // PUT aceito pelo YouTube: gravamos localmente o valor enviado (a propagação
      // é do lado do YouTube) e marcamos o canal como sincronizado.
      await prisma.channel.update({
        where: { id: channel.id },
        data: {
          description: desiredDesc || null,
          connectionStatus: 'connected',
          lastSyncAt: new Date(),
          lastSyncStatus: 'pending',
        },
      }).catch(() => {})
      await logIntegration({ provider: 'youtube', action: 'channel-update', status: 'ok', message: 'Descrição enviada (propagação pendente)', entityId: channel.id })
      return {
        updated: verified,
        confirmed: false,
        pendingPropagation: true,
        descriptionChanged: true,
        titleChangeIgnored: name !== undefined && String(name).trim() !== String(verified.snippet?.title || '').trim(),
        description: desiredDesc,
      }
    }
  } else {
    const verifyRes = await fetch(getUrl, { headers: { Authorization: `Bearer ${token}` } })
    const verifyText = await verifyRes.text()
    if (!verifyRes.ok) throw uploadError(verifyRes.status, verifyText, 'verificação do canal')
    verified = (JSON.parse(verifyText || '{}').items || [])[0] || current
    confirmedDesc = verified.brandingSettings?.channel?.description ?? verified.snippet?.description ?? currentDesc
  }

  // Reflete no registro local só com o que a API confirmou.
  const localData = { connectionStatus: 'connected', lastSyncAt: new Date(), lastSyncStatus: 'ok' }
  if (verified.snippet?.title) localData.name = verified.snippet.title
  if (confirmedDesc !== undefined) localData.description = confirmedDesc || null
  if (verified.snippet?.thumbnails?.default?.url) localData.avatarUrl = verified.snippet.thumbnails.default.url
  await prisma.channel.update({ where: { id: channel.id }, data: localData }).catch(() => {})
  await logIntegration({ provider: 'youtube', action: 'channel-update', status: 'ok', message: verified.snippet?.title || 'Canal atualizado', entityId: channel.id })
  return {
    updated: verified,
    confirmed: true,
    descriptionChanged: descChanged,
    // Título não é gravável via API; sinalizamos quando foi pedido para o usuário saber.
    titleChangeIgnored: name !== undefined && String(name).trim() !== String(verified.snippet?.title || '').trim(),
    description: confirmedDesc,
  }
}

// Validação real da conexão: consulta o canal na API com o token ativo.
export async function verifyChannelOAuth(channel) {
  if (!channel?.youtubeId) return { ok: false, errorClass: 'validation', message: 'Canal sem youtubeId. Conecte com o Google para importar o canal.' }
  const token = await getChannelAccessToken(channel.id).catch(() => null)
  if (!token) return { ok: false, errorClass: 'auth', message: 'Sem credenciais OAuth para este canal. Reconecte com o Google.' }
  const url = new URL(`${API}/channels`)
  url.searchParams.set('part', 'snippet,statistics')
  url.searchParams.set('id', channel.youtubeId)
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  const text = await response.text()
  if (!response.ok) {
    const { errorClass, reason } = classifyYouTubeFailure(response.status, text)
    return { ok: false, errorClass, reason, message: response.status === 403 ? 'Permissão insuficiente ou token revogado. Reconecte o canal.' : `Falha ao consultar o YouTube (HTTP ${response.status}).` }
  }
  return { ok: true }
}

// Importa vídeos recentes do canal para a biblioteca local (deduplica por externalId).
export async function importRecentVideos(channel, limit = 15) {
  if (!channel?.youtubeId) return { imported: 0, total: 0 }
  const recent = await fetchRecentVideos(channel, limit)
  let imported = 0
  for (const item of recent) {
    const existing = await prisma.video.findFirst({ where: { channelId: channel.id, externalId: item.id } })
    const data = {
      title: item.title,
      description: item.description || null,
      thumbnailUrl: item.thumbnail || null,
      externalId: item.id,
      source: 'youtube',
      status: existing?.status || 'published',
      publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
    }
    if (existing) {
      await prisma.video.update({ where: { id: existing.id }, data })
    } else {
      await prisma.video.create({ data: { ...data, channelId: channel.id, userId: channel.userId || null, simulated: true } })
      imported += 1
    }
  }
  return { imported, total: recent.length, videos: recent }
}

export async function checkYouTubeConnection(channel) {
  if (!channel?.youtubeId) return { connected: false, reason: 'Canal sem youtubeId. Conecte com o Google para importar o canal.' }
  const token = await channelToken(channel)
  if (token) return { connected: true, reason: 'Canal conectado via OAuth do Google.' }
  if (process.env.YOUTUBE_OAUTH_TOKEN) return { connected: true, reason: 'Token OAuth global configurado.' }
  if (youtubeConfigured()) return { connected: true, reason: 'Leitura habilitada por YOUTUBE_API_KEY.' }
  return { connected: false, reason: 'Conecte o canal com o Google para habilitar publicação e métricas.' }
}
