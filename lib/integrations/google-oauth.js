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

async function cleanupStates() {
  const now = new Date()
  // Remove expirados (usados ou não) e estados já usados há mais de 1h.
  await prisma.oAuthState.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: now } },
        { usedAt: { not: null, lt: new Date(now.getTime() - 60 * 60 * 1000) } },
      ],
    },
  })
}

export async function createOAuthState({ returnTo, redirectUri, channelId = null, userId = null } = {}) {
  await cleanupStates()
  const state = base64url(crypto.randomBytes(32))
  const verifier = base64url(crypto.randomBytes(32))
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest())
  const expiresAt = new Date(Date.now() + STATE_TTL_MS)
  await prisma.oAuthState.create({
    data: {
      state,
      verifier,
      challenge,
      returnTo: returnTo || '/canais',
      redirectUri,
      channelId: channelId || null,
      userId: userId || null,
      expiresAt,
    },
  })
  return { state, challenge }
}

/**
 * Consome o state de uso único.
 * Distingue os motivos de falha: ausente, inválido, expirado e já utilizado.
 * Retorna a entrada em caso de sucesso; lança IntegrationError com `code`
 * específico quando a validação falha (mapeado para reason no callback).
 */
export async function consumeOAuthState(state) {
  if (!state) {
    throw new IntegrationError('Estado de autorização ausente.', {
      code: 'STATE_MISSING', provider: 'google', status: 400,
    })
  }
  const entry = await prisma.oAuthState.findUnique({ where: { state } })
  if (!entry) {
    // Nunca existiu (ou já foi limpo após expirar): tratado como inválido.
    throw new IntegrationError('Estado de autorização inválido.', {
      code: 'STATE_INVALID', provider: 'google', status: 400,
    })
  }
  if (entry.usedAt) {
    throw new IntegrationError('Este estado de autorização já foi utilizado.', {
      code: 'STATE_USED', provider: 'google', status: 409,
    })
  }
  if (entry.expiresAt < new Date()) {
    // Expirado: apaga e sinaliza.
    await prisma.oAuthState.delete({ where: { state } }).catch(() => {})
    throw new IntegrationError('A sessão de autorização expirou. Tente novamente.', {
      code: 'STATE_EXPIRED', provider: 'google', status: 410,
    })
  }
  // Marca como usado atomicamente (uso único). Se já tiver sido marcado por
  // outra requisição concorrente, o updateMany retorna count 0.
  const claimed = await prisma.oAuthState.updateMany({
    where: { state, usedAt: null },
    data: { usedAt: new Date() },
  })
  if (claimed.count === 0) {
    throw new IntegrationError('Este estado de autorização já foi utilizado.', {
      code: 'STATE_USED', provider: 'google', status: 409,
    })
  }
  return {
    verifier: entry.verifier,
    challenge: entry.challenge,
    returnTo: entry.returnTo,
    redirectUri: entry.redirectUri,
    channelId: entry.channelId,
    userId: entry.userId,
    createdAt: entry.createdAt.getTime(),
  }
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
    // Mapeia erros específicos do Google
    const googleError = data.error
    if (googleError === 'invalid_grant') {
      throw new IntegrationError(data.error_description || 'O código de autorização expirou ou é inválido.', {
        code: 'invalid_grant', provider: 'google', status: 400,
      })
    }
    if (googleError === 'redirect_uri_mismatch') {
      throw new IntegrationError(data.error_description || 'A URL de retorno não está cadastrada no Google Cloud Console.', {
        code: 'redirect_uri_mismatch', provider: 'google', status: 400,
      })
    }
    if (googleError === 'invalid_client') {
      throw new IntegrationError(data.error_description || 'As credenciais do aplicativo são inválidas.', {
        code: 'invalid_client', provider: 'google', status: 401,
      })
    }
    if (googleError === 'unauthorized_client') {
      throw new IntegrationError(data.error_description || 'O cliente não está autorizado.', {
        code: 'unauthorized_client', provider: 'google', status: 403,
      })
    }
    if (googleError === 'unsupported_grant_type') {
      throw new IntegrationError(data.error_description || 'Tipo de grant não suportado.', {
        code: 'unsupported_grant_type', provider: 'google', status: 400,
      })
    }
    if (googleError === 'invalid_scope') {
      throw new IntegrationError(data.error_description || 'Escopo inválido.', {
        code: 'invalid_scope', provider: 'google', status: 400,
      })
    }
    throw new IntegrationError(data.error_description || 'O Google recusou a troca do código de autorização.', {
      code: googleError || 'TOKEN_EXCHANGE_FAILED', provider: 'google', status: 502,
    })
  }
  if (!data.refresh_token) {
    // Log mas não falha - o Google só devolve refresh_token na primeira vez
    console.debug('Google não retornou refresh_token (esperado se já autorizado anteriormente)')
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
    const error = data?.error
    if (error?.code === 403 && error?.errors?.[0]?.reason === 'quotaExceeded') {
      throw new IntegrationError('A API do YouTube atingiu o limite de uso.', {
        code: 'YOUTUBE_QUOTA_EXCEEDED', provider: 'google', status: 429,
      })
    }
    if (error?.code === 401) {
      throw new IntegrationError('Token de acesso inválido ou expirado.', {
        code: 'YOUTUBE_UNAUTHORIZED', provider: 'google', status: 401,
      })
    }
    if (error?.code === 403) {
      throw new IntegrationError('Permissão insuficiente para acessar o canal.', {
        code: 'YOUTUBE_FORBIDDEN', provider: 'google', status: 403,
      })
    }
    throw new IntegrationError(error?.message || 'Não foi possível consultar o canal no YouTube.', {
      code: 'YOUTUBE_LOOKUP_FAILED', provider: 'google', status: 502,
    })
  }
  const item = data?.items?.[0]
  if (!item) {
    throw new IntegrationError('Nenhum canal do YouTube foi encontrado nesta conta Google.', {
      code: 'NO_CHANNEL', provider: 'google', status: 404,
    })
  }
  // Verifica se o canal é privado/indisponível
  const privacyStatus = item.status?.privacyStatus
  if (privacyStatus === 'private') {
    throw new IntegrationError('O canal é privado ou indisponível.', {
      code: 'YOUTUBE_PRIVATE_CHANNEL', provider: 'google', status: 403,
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

async function resolveSingleUserOwnerId() {
  if (process.env.SINGLE_USER_MODE !== 'true') return null
  const email = process.env.SINGLE_USER_EMAIL || 'owner@example.local'
  let user = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: process.env.SINGLE_USER_NAME || 'Owner',
        role: 'editor',
        passwordHash: null,
      },
      select: { id: true },
    })
  }
  return user.id
}

/**
 * Resolve um dono válido para a conexão.
 *
 * Sessões são stateless: o `userId` vem do `sub` do cookie e não é revalidado
 * contra o banco no guard de auth. Um cookie antigo (após reseed/remoção de
 * usuário) carrega um id órfão; gravar esse id cru em `channel.create()`
 * viola a FK `Channel.userId -> User.id` (P2003). Aqui revalidamos: se o id
 * não existe mais, caímos para o dono do canal informado e, por fim, para o
 * usuário único do modo single-user.
 */
export async function resolveOwnerId({ userId = null, userEmail = null, channelId = null } = {}) {
  if (userId) {
    const owner = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
    if (owner) return userId
  }
  // Cookie antigo após reseed: o id some mas o e-mail pode reaparecer em um
  // usuário recriado. Resolver por e-mail mantém a conexão com o dono certo.
  if (userEmail) {
    const byEmail = await prisma.user.findUnique({ where: { email: String(userEmail).toLowerCase() }, select: { id: true } })
    if (byEmail) return byEmail.id
  }
  if (channelId) {
    const ch = await prisma.channel.findUnique({ where: { id: channelId }, select: { userId: true } })
    if (ch?.userId) {
      const owner = await prisma.user.findUnique({ where: { id: ch.userId }, select: { id: true } })
      if (owner) return ch.userId
    }
  }
  return resolveSingleUserOwnerId()
}

export async function saveChannelConnection({ tokenResponse, channelInfo, channelId = null, userId = null, userEmail = null }) {
  const ownerId = (await resolveOwnerId({ userId, userEmail, channelId })) || null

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
    ...(ownerId ? { userId: ownerId } : {}),
  }

  if (channel) {
    channel = await prisma.channel.update({ where: { id: channel.id }, data: channelData })
  } else {
    channel = await prisma.channel.create({
      data: {
        ...channelData,
        status: 'ativo',
        language: 'pt-BR',
        description: channelInfo.description || null,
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
