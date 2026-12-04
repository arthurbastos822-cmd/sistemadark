import crypto from 'crypto'
import { prisma } from '@/lib/prisma'
import { IntegrationError, logIntegration } from './http'

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3'

// Escopos mínimos para ler o canal, ler métricas e publicar. O escopo
// youtube.force-ssl pode ser acrescentado via GOOGLE_OAUTH_SCOPES quando
// exclusão/gestão de vídeos for necessária.
const DEFAULT_SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
]

const STATE_TTL_MS = 10 * 60 * 1000
const stateStore = globalThis.__croutonGoogleOAuthStates ??= new Map()

export function googleClientId() {
  return process.env.GOOGLE_CLIENT_ID || process.env.YOUTUBE_OAUTH_CLIENT_ID || ''
}

export function googleClientSecret() {
  return process.env.GOOGLE_CLIENT_SECRET || process.env.YOUTUBE_OAUTH_CLIENT_SECRET || ''
}

export function googleOAuthConfigured() {
  return Boolean(googleClientId() && googleClientSecret())
}

export function googleScopes() {
  const configured = String(process.env.GOOGLE_OAUTH_SCOPES || '').trim()
  return configured || DEFAULT_SCOPES.join(' ')
}

function base64url(buffer) {
  return Buffer.from(buffer).toString('base64url')
}

function cleanupStates() {
  const now = Date.now()
  for (const [key, value] of stateStore) {
    if (!value || now - value.createdAt > STATE_TTL_MS) stateStore.delete(key)
  }
}

export function createOAuthState({ returnTo, redirectUri, channelId = null } = {}) {
  cleanupStates()
  const state = base64url(crypto.randomBytes(32))
  const verifier = base64url(crypto.randomBytes(32))
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest())
  stateStore.set(state, {
    verifier,
    challenge,
    returnTo: returnTo || '/canais',
    redirectUri,
    channelId: channelId || null,
    createdAt: Date.now(),
  })
  return { state, challenge }
}

export function consumeOAuthState(state) {
  cleanupStates()
  if (!state) return null
  const entry = stateStore.get(state)
  if (!entry) return null
  stateStore.delete(state)
  return entry
}

function encryptionKey() {
  const secret = process.env.TOKEN_ENCRYPTION_KEY || googleClientSecret()
  if (!secret) throw new Error('Chave de criptografia indisponível.')
  return crypto.createHash('sha256').update(`crouton-alpha:${secret}`).digest()
}

export function encryptToken(value) {
  if (!value) return null
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return ['v1', base64url(iv), base64url(tag), base64url(encrypted)].join('.')
}

export function decryptToken(value) {
  if (!value) return null
  const [version, iv, tag, payload] = String(value).split('.')
  if (version !== 'v1' || !iv || !tag || !payload) return null
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(payload, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

export function buildAuthUrl({ state, challenge, redirectUri }) {
  const url = new URL(AUTH_ENDPOINT)
  url.searchParams.set('client_id', googleClientId())
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', googleScopes())
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  url.searchParams.set('include_granted_scopes', 'true')
  url.searchParams.set('state', state)
  url.searchParams.set('code_challenge', challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  return url.toString()
}

async function readJson(response) {
  try {
    return await response.json()
  } catch {
    return {}
  }
}

export async function exchangeCode({ code, verifier, redirectUri }) {
  if (!googleOAuthConfigured()) {
    throw new IntegrationError('OAuth do Google não configurado no servidor.', {
      code: 'MISSING_CREDENTIALS', provider: 'google', status: 500,
    })
  }
  const body = new URLSearchParams({
    code,
    client_id: googleClientId(),
    client_secret: googleClientSecret(),
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  })
  const response = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  })
  const data = await readJson(response)
  if (!response.ok || !data.access_token) {
    throw new IntegrationError(data.error_description || 'O Google recusou a troca do código de autorização.', {
      code: data.error || 'TOKEN_EXCHANGE_FAILED', provider: 'google', status: 502,
    })
  }
  return data
}

function pickThumbnail(thumbnails) {
  return thumbnails?.maxres?.url || thumbnails?.standard?.url || thumbnails?.high?.url
    || thumbnails?.medium?.url || thumbnails?.default?.url || null
}

export async function fetchMyYouTubeChannel(accessToken) {
  const url = new URL(`${YOUTUBE_API}/channels`)
  url.searchParams.set('part', 'snippet,statistics,contentDetails')
  url.searchParams.set('mine', 'true')
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const data = await readJson(response)
  if (!response.ok) {
    throw new IntegrationError(data?.error?.message || 'Não foi possível consultar o canal no YouTube.', {
      code: 'YOUTUBE_LOOKUP_FAILED', provider: 'google', status: 502,
    })
  }
  const item = data?.items?.[0]
  if (!item) {
    throw new IntegrationError('Nenhum canal do YouTube foi encontrado nesta conta Google.', {
      code: 'NO_CHANNEL', provider: 'google', status: 404,
    })
  }
  return {
    youtubeId: item.id,
    title: item.snippet?.title || 'Canal do YouTube',
    handle: item.snippet?.customUrl || null,
    description: item.snippet?.description || null,
    thumbnail: pickThumbnail(item.snippet?.thumbnails),
    subscribers: Number(item.statistics?.subscriberCount || 0),
    views: Number(item.statistics?.viewCount || 0),
    videos: Number(item.statistics?.videoCount || 0),
  }
}

export async function saveChannelConnection({ tokenResponse, channelInfo, channelId = null, userId = null }) {
  let channel = null
  if (channelId) {
    channel = await prisma.channel.findUnique({ where: { id: channelId } })
  }
  if (!channel) {
    channel = await prisma.channel.findFirst({ where: { youtubeId: channelInfo.youtubeId } })
  }

  const channelData = {
    name: channelInfo.title || channel?.name || 'Canal do YouTube',
    youtubeId: channelInfo.youtubeId,
    youtubeUrl: `https://www.youtube.com/channel/${channelInfo.youtubeId}`,
    handle: channelInfo.handle || channel?.handle || null,
    avatarUrl: channelInfo.thumbnail || channel?.avatarUrl || null,
    platform: 'youtube',
    connectionStatus: 'connected',
  }

  if (channel) {
    channel = await prisma.channel.update({ where: { id: channel.id }, data: { ...channelData, ...(userId ? { userId } : {}) } })
  } else {
    channel = await prisma.channel.create({
      data: {
        ...channelData,
        status: 'ativo',
        language: 'pt-BR',
        description: channelInfo.description || null,
        ...(userId ? { userId } : {}),
      },
    })
  }

  const existing = await prisma.channelCredential.findUnique({ where: { channelId: channel.id } })
  const expiresIn = Number(tokenResponse.expires_in)
  const tokenExpiresAt = Number.isFinite(expiresIn) && expiresIn > 0
    ? new Date(Date.now() + expiresIn * 1000)
    : null

  const credentialData = {
    provider: 'google',
    providerAccountId: channelInfo.youtubeId,
    accessToken: encryptToken(tokenResponse.access_token),
    tokenExpiresAt,
    scopes: tokenResponse.scope || googleScopes(),
  }
  if (tokenResponse.refresh_token) {
    credentialData.refreshToken = encryptToken(tokenResponse.refresh_token)
  } else if (existing?.refreshToken) {
    // O Google só devolve refresh_token na primeira autorização/consent.
    credentialData.refreshToken = existing.refreshToken
  }

  await prisma.channelCredential.upsert({
    where: { channelId: channel.id },
    create: { channelId: channel.id, ...credentialData },
    update: credentialData,
  })

  await logIntegration({
    provider: 'google',
    action: 'connect-channel',
    status: 'ok',
    message: `Canal ${channelInfo.youtubeId} conectado via OAuth.`,
  })

  return channel
}

export async function getChannelAccessToken(channelOrId) {
  const channelId = typeof channelOrId === 'string' ? channelOrId : channelOrId?.id
  if (!channelId) return null
  const credential = await prisma.channelCredential.findUnique({ where: { channelId } })
  if (!credential) return null

  const accessToken = decryptToken(credential.accessToken)
  const expiresAt = credential.tokenExpiresAt ? new Date(credential.tokenExpiresAt).getTime() : 0
  if (accessToken && expiresAt > Date.now() + 60_000) return accessToken

  const refreshToken = decryptToken(credential.refreshToken)
  if (!refreshToken || !googleOAuthConfigured()) return accessToken || null

  try {
    const body = new URLSearchParams({
      client_id: googleClientId(),
      client_secret: googleClientSecret(),
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    })
    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    })
    const data = await readJson(response)
    if (!response.ok || !data.access_token) {
      await logIntegration({
        provider: 'google',
        action: 'refresh-token',
        status: 'error',
        message: data.error_description || 'Falha ao renovar o token do Google.',
      })
      return accessToken || null
    }
    const expiresIn = Number(data.expires_in)
    await prisma.channelCredential.update({
      where: { channelId },
      data: {
        accessToken: encryptToken(data.access_token),
        tokenExpiresAt: Number.isFinite(expiresIn) && expiresIn > 0
          ? new Date(Date.now() + expiresIn * 1000)
          : null,
      },
    })
    return data.access_token
  } catch (error) {
    await logIntegration({ provider: 'google', action: 'refresh-token', status: 'error', message: error.message })
    return accessToken || null
  }
}

export async function disconnectChannel(channelId) {
  const channel = await prisma.channel.findUnique({ where: { id: channelId } })
  if (!channel) return null
  await prisma.channelCredential.deleteMany({ where: { channelId } })
  const updated = await prisma.channel.update({
    where: { id: channelId },
    data: { connectionStatus: 'disconnected' },
  })
  await logIntegration({
    provider: 'google',
    action: 'disconnect-channel',
    status: 'ok',
    message: `Canal ${channel.youtubeId || channel.id} desconectado.`,
  })
  return updated
}

export async function channelConnectionSummary(channelId) {
  const credential = await prisma.channelCredential.findUnique({ where: { channelId } })
  if (!credential) return { connected: false }
  return {
    connected: Boolean(credential.accessToken || credential.refreshToken),
    scopes: credential.scopes || null,
    expiresAt: credential.tokenExpiresAt || null,
    provider: credential.provider,
  }
}
