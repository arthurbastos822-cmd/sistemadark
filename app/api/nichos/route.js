import { prisma } from '@/lib/prisma'

const API_BASE = 'https://www.googleapis.com/youtube/v3'
const MAX_PER_PAGE = 20

function cacheKey(endpoint, params) {
  return endpoint + ':' + JSON.stringify(params || {})
}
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
    if (res.status === 403 && /quota|API key/i.test(msg)) {
      const e = new Error(/quota/i.test(msg) ? 'Quota excedida da API do YouTube.' : 'Chave de API inválida ou desativada.')
      e.code = /quota/i.test(msg) ? 'QUOTA_EXCEEDED' : 'INVALID_KEY'
      throw e
    }
    const e = new Error(msg)
    e.code = (body && body.error && body.error.code) || res.status
    throw e
  }
  return body
}

function serializeResult(body) {
  const items = Array.isArray(body.items) ? body.items : []
  return items.map(item => {
    const id = item.id && item.id.videoId ? item.id.videoId : item.id && item.id.channelId ? item.id.channelId : undefined
    return {
      id,
      title: item.snippet ? item.snippet.title || '' : '',
      description: item.snippet && item.snippet.description || '',
      thumbnail: pickThumb(item.snippet?.thumbnails),
      publishedAt: item.snippet && item.snippet.publishedAt || undefined,
      channelId: item.snippet?.channelId || (item.id?.channelId || undefined),
      channelName: item.snippet && item.snippet.channelTitle || '',
      viewCount: item.statistics && item.statistics.viewCount || undefined,
      likeCount: item.statistics && item.statistics.likeCount || undefined,
      youtubeUrl: id ? `https://www.youtube.com/channel/${id}` : undefined,
    }
  })
}

function chunk(arr, n) {
  const out = []
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n))
  return out
}

async function enrichChannels(searchItems) {
  const ids = [...new Set((searchItems || []).map(c => c.id).filter(Boolean))]
  if (!ids.length) return []
  const enriched = []
  for (const batch of chunk(ids, 50)) {
    const body = await fetchJson('channels.list', { part: 'snippet,statistics', id: batch.join(',') })
    const map = {}
    for (const item of body.items || []) map[item.id] = item
    for (const id of batch) {
      const ch = map[id]
      if (!ch) continue
      const stats = ch.statistics || {}
      enriched.push({
        id: ch.id,
        title: ch.snippet?.title || '',
        description: ch.snippet?.description || '',
        thumbnail: pickThumb(ch.snippet?.thumbnails),
        subscriberCount: stats.subscriberCount ? String(stats.subscriberCount) : undefined,
        viewCount: stats.viewCount ? String(stats.viewCount) : undefined,
        videoCount: stats.videoCount ? String(stats.videoCount) : undefined,
        hiddenSubscriberCount: !!stats.hiddenSubscriberCount,
        youtubeUrl: `https://www.youtube.com/channel/${ch.id}`,
      })
    }
  }
  return enriched
}

async function enrichVideos(searchItems) {
  const ids = [...new Set((searchItems || []).map(v => v.id).filter(Boolean))]
  if (!ids.length) return []
  const videos = []
  const channelIds = []
  for (const batch of chunk(ids, 50)) {
    const body = await fetchJson('videos.list', { part: 'snippet,statistics,contentDetails', id: batch.join(',') })
    for (const item of body.items || []) {
      const durationSeconds = parseDuration(item.contentDetails?.duration)
      videos.push({
        id: item.id,
        title: item.snippet?.title || '',
        description: item.snippet?.description || '',
        thumbnail: pickThumb(item.snippet?.thumbnails),
        publishedAt: item.snippet?.publishedAt || undefined,
        channelId: item.snippet?.channelId || undefined,
        channelName: item.snippet?.channelTitle || '',
        viewCount: item.statistics?.viewCount || undefined,
        likeCount: item.statistics?.likeCount || undefined,
        commentCount: item.statistics?.commentCount || undefined,
        durationSeconds,
        // YouTube API nao informa flag Shorts; <=60s e apenas candidato, nao Short confirmado.
        isShort: null,
        isShortCandidate: durationSeconds !== null && durationSeconds <= 60,
        watchUrl: `https://www.youtube.com/watch?v=${item.id}`,
      })
      if (item.snippet?.channelId) channelIds.push(item.snippet.channelId)
    }
  }
  const avatars = {}
  for (const batch of chunk([...new Set(channelIds)], 50)) {
    const body = await fetchJson('channels.list', { part: 'snippet', id: batch.join(',') })
    for (const ch of body.items || []) avatars[ch.id] = pickThumb(ch.snippet?.thumbnails)
  }
  for (const v of videos) {
    v.channelAvatar = avatars[v.channelId] || ''
    v.channelUrl = v.channelId ? `https://www.youtube.com/channel/${v.channelId}` : undefined
  }
  // Preserva ordem do search.list
  const order = new Map(ids.map((id, i) => [id, i]))
  videos.sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999))
  return videos
}

export async function searchChannels(query, { language = 'pt-BR', region = 'US', maxResults = MAX_PER_PAGE, pageToken = null } = {}) {
  if (!query.trim()) return { items: [], nextPageToken: null, total: 0 }
  const params = { part: 'snippet', maxResults, orderBy: 'relevance', q: query, type: 'channel' }
  if (pageToken) params.pageToken = pageToken
  if (language === 'pt-BR') params.regionCode = region
  const body = await fetchJson('search.list', params)
  return { items: serializeResult(body), nextPageToken: body.nextPageToken || null, total: body.totalResults || 0 }
}

export async function searchVideos(query, { language = 'pt-BR', region = 'US', maxResults = MAX_PER_PAGE, pageToken = null } = {}) {
  if (!query.trim()) return { items: [], nextPageToken: null, total: 0 }
  const params = { part: 'snippet', maxResults, orderBy: 'relevance', q: query, type: 'video' }
  if (pageToken) params.pageToken = pageToken
  if (language === 'pt-BR') params.regionCode = region
  const body = await fetchJson('search.list', params)
  return { items: serializeResult(body), nextPageToken: body.nextPageToken || null, total: body.totalResults || 0 }
}

export async function getChannelDetail(channelId) {
  const body = await fetchJson('channels.list', { part: 'snippet,statistics,contentDetails', id: channelId })
  return { items: body.items || [] }
}

export async function getVideoDetail(videoId) {
  const body = await fetchJson('videos.list', { part: 'snippet,statistics', id: videoId })
  return { items: body.items || [] }
}

async function cachedSearch(endpoint, params) {
  const key = cacheKey(endpoint, params)
  const cached = await prisma.apiCache.findFirst({ where: { endpoint, params: key } })
  if (cached && cached.payload) {
    try { return JSON.parse(cached.payload) } catch {}
  }
  const data = await fetchJson(endpoint, params)
  await prisma.apiCache.create({ data: { endpoint, params: key, payload: JSON.stringify(data) } })
  return data
}

export async function runNicheSearch({ query, language = 'pt-BR', region = 'US', pageToken = null, videosToken = null }) {
  const q = String(query || '').trim()
  if (!q) return { results: { channels: [], videos: [] }, totals: { channels: 0, videos: 0 }, query: q, nextPageToken: null }
  const params = { part: 'snippet', maxResults: MAX_PER_PAGE, orderBy: 'relevance', q, type: 'channel' }
  if (pageToken) params.pageToken = pageToken
  if (region) params.regionCode = region
  if (language === 'pt-BR') params.relevanceLanguage = 'pt'
  if (language === 'en-US') params.relevanceLanguage = 'en'

  const channelsBody = await cachedSearch('search.list', params)
  const videosParams = { ...params, type: 'video' }
  if (videosToken !== null) { if (videosToken) videosParams.pageToken = videosToken; else delete videosParams.pageToken }
  const videosBody = await cachedSearch('search.list', videosParams)

  const rawChannels = serializeResult(channelsBody)
  const rawVideos = serializeResult(videosBody)
  const channels = await enrichChannels(rawChannels)
  const videos = await enrichVideos(rawVideos)
  // Pontuacao dark + opportunity
  const ranked = videos.map(v => ({ ...v, darkScore: calcDarkScore(v), opportunityScore: calcOpportunityScore(v, channels), relViewPerPub: viewMedianOverChannel(videos, v.id) }))
  ranked.sort((a, b) => {
    const catKeyA = defaultCatKey()
    const catKeyB = defaultCatKey()
    const sa = catScore(catKeyA, a)
    const sb = catScore(catKeyB, b)
    return sb - sa || (b.darkScore ?? 0) - (a.darkScore ?? 0) || (b.opportunityScore ?? 0) - (a.opportunityScore ?? 0) || (b.relViewPerPub ?? 0) - (a.relViewPerPub ?? 0)
  })
  return {
    results: { channels, videos: ranked, search: { channels, videos: ranked } },
    totals: { channels: channels.length, videos: ranked.length },
    query: q,
    pageToken: channelsBody.nextPageToken || null,
    channelsToken: channelsBody.nextPageToken || null,
    videosToken: videosBody.nextPageToken || null,
    nextPageToken: videosBody.nextPageToken || channelsBody.nextPageToken || null,
  }
}

function defaultCatKey() { return 'novos' }

function calcDarkScore(v) {
  let score = 0
  const t = v.title || ''
  const d = v.description || ''
  const ldur = v.durationSeconds != null && v.durationSeconds > 900 ? true : null
  const terms = ['mistério', 'misterio', 'terror', 'documentário', 'storytelling', 'historia', 'história', 'investigação', 'estudo', 'trágico', 'trágica', 'case study', 'backstory', 'factual', 'long form', 'estudio', 'dive', 'story', 'néhe('][0] || ''
  const termsArr = ['mistério', 'misterio', 'terror', 'documentário', 'storytelling', 'historia', 'história', 'investigação', 'estudo', 'trágico', 'trágica', 'case study', 'backstory', 'factual', 'long form', 'estudio', 'dive', 'story', 'néhe(']
  for (const term of termsArr) {
    if (t.toLowerCase().includes(term)) score += 15
    else if (/descreve|por que|why|how/i.test(t)) score += 8
    else if (/story|historia|mistério/i.test(t)) score += 4
  }
  const lowerDesc = d.toLowerCase()
  if (/mistério|misterio|investigação|documentário|storytelling|historia|long form|factual/i.test(lowerDesc)) score += 18
  else if (/story|mistério/i.test(lowerDesc)) score += 6
  if (v.isShortCandidate === true) return 0
  else if (v.isShortCandidate != null && v.isShortCandidate !== undefined && v.durationSeconds != null && v.durationSeconds <= 60) return 0
  score += 10
  if (ldur) score += 8
  score += (t.match(/fact|real|truth|verdade|investigac?ão|case/gi)?.[0]?.length || 0) * 3
  score += (t.match(/story|narrado|documentário/i)?.[0]?.length || 0) * 2
  const badPatterns = [
    /(game|play.game|modo jogo|cheea|cheea)/i,
    /(musical|single|álbum|soundtrack|videos de)/i,
    /(trailer |promocional|subscribe|click here)/i,
    /(aimlessly|casual|clear)/i,
  ]
  for (const re of badPatterns) if (re.test(t)) score -= 12
  return Math.max(0, Math.min(100, score))
}

function calcOpportunityScore(v, channels) {
  const c = channels.find(c => c.id === v.channelId)
  if (!c) return Math.min(0.9, v.viewCount ? 0.2 : 0.1)
  const count = Number(c.videoCount || 0)
  const subs = Number(c.subscriberCount || 0)
  const vws = Number(c.viewCount || 0)
  const recentAvg = c.recentAverageViews || (vws / Math.max(count || 1, 1))
  let score = 0
  if (count >= 10 && subs > 5000) score += 0.25
  else if (count >= 1 && subs > 2000) score += 0.2
  else if (count < 5 && subs > 2000) score += 0.15
  else if (count < 5 && subs > 5000) score += 0.1
  if (recentAvg > 1e6) score += 0.15
  else if (recentAvg > 5e5 && subs > 500) score += 0.05
  else if (recentAvg > 1e5) score += 0.03
  if (count >= 5 && subs < 2000) score += 0.1
  else if (count >= 20 && subs < 1000) score += 0.05
  score += Math.min(0.2, recentAvg / 1e6)
  return Math.min(1, score)
}

function viewMedianOverChannel(all, vid) {
  const ids = new Set((all || []).flatMap(v => [v.channelId]).filter(Boolean))
  const arr = []
  for (const cid of ids) {
    const idx = all.findIndex(v => v.channelId === cid)
    if (idx >= 0) arr.push(Number(all[idx].viewCount || 0))
    if (arr.length >= 3) break
  }
  if (!arr.length) return null
  arr.sort((x, y) => x - y)
  const m = Math.floor(arr.length / 2)
  return arr.length % 2 ? arr[m] : (arr[m - 1] + arr[m]) / 2
}

function catScore(key, v) {
  switch (key) {
    case 'explodindo': return 50
    case 'subindo': return 40
    case 'atracao': return 45
    case 'potencial': return 48
    case 'recente': return 35
    case 'outliers': return 55
    default: return 10
  }
}

export async function saveSearchHistory({ query, language, region, resultCount }) {
  const key = cacheKey('nichos:' + query + ':' + language + ':' + region)
  await prisma.searchHistory.create({ data: { query, language, region, resultCount, cacheKey: key } })
}

// GET /api/nichos?query=...&language=pt-BR&region=US&pageToken=
export async function GET(req) {
  const { searchParams } = new URL(req.url)
  const query = (searchParams.get('query') || '').trim()
  const language = searchParams.get('language') || 'pt-BR'
  const region = searchParams.get('region') || 'US'
  const pageToken = searchParams.get('pageToken') || searchParams.get('channelsToken') || null
  const videosToken = searchParams.get('videosToken') || null

  if (!query) return Response.json({ error: 'Parâmetro query é obrigatório.' }, { status: 400 })

  try {
    const data = await runNicheSearch({ query, language, region, pageToken, videosToken })
    const resultCount = (data.totals.channels || 0) + (data.totals.videos || 0)
    saveSearchHistory({ query, language, region, resultCount }).catch(() => {})
    return Response.json(data)
  } catch (e) {
    console.error(e)
    const status = e.code === 'MISSING_KEY' ? 503 : e.code === 'QUOTA_EXCEEDED' ? 429 : 500
    return Response.json({ error: e.message || 'Falha ao pesquisar nicho.' }, { status })
  }
}
