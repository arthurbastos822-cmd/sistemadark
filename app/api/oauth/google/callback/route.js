import { NextResponse } from 'next/server'
import {
  consumeOAuthState,
  exchangeCode,
  fetchMyYouTubeChannel,
  googleOAuthConfigured,
  resolveOwnerId,
  saveChannelConnection,
} from '@/lib/integrations/google-oauth'
import { logIntegration, IntegrationError } from '@/lib/integrations/http'
import { parseSessionCookie, sessionCookieString, signToken, verifyToken } from '@/lib/auth'

export const dynamic = 'force-dynamic'

function back(origin, params, returnTo = null) {
  let url
  try {
    url = returnTo ? new URL(returnTo, origin) : new URL('/canais', origin)
  } catch {
    url = new URL('/canais', origin)
  }
  if (!url.pathname.startsWith('/canais')) url = new URL('/canais', origin)
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value)
  }
  return NextResponse.redirect(url)
}

async function createSessionFromOAuth(channelInfo, userId = null) {
  const payload = {
    sub: userId || channelInfo.youtubeId,
    email: `${channelInfo.youtubeId}@staghorn.oauth`,
    name: channelInfo.title || 'Usuário OAuth',
    role: 'editor',
  }
  return sessionCookieString(signToken(payload))
}

function mapErrorToReason(error) {
  if (!error?.code) return 'unknown'
  const code = error.code
  if (code === 'access_denied') return 'denied'
  if (code === 'invalid_request') return 'invalid_request'
  if (code === 'unauthorized_client') return 'unauthorized_client'
  if (code === 'unsupported_response_type') return 'unsupported_response_type'
  if (code === 'invalid_scope') return 'invalid_scope'
  if (code === 'server_error') return 'server_error'
  if (code === 'temporarily_unavailable') return 'temporarily_unavailable'
  if (code === 'invalid_grant') return 'invalid_grant'
  if (code === 'redirect_uri_mismatch') return 'redirect_uri_mismatch'
  if (code === 'invalid_client') return 'invalid_client'
  if (code === 'unsupported_grant_type') return 'unsupported_grant_type'
  if (code === 'TOKEN_EXCHANGE_FAILED') return 'token_exchange_failed'
  if (code === 'MISSING_CREDENTIALS') return 'config'
  if (code === 'NO_ACCESS_TOKEN') return 'no_access_token'
  if (code === 'NO_REFRESH_TOKEN') return 'no_refresh_token'
  if (code === 'PKCE_INVALID') return 'pkce_invalid'
  if (code === 'PKCE_MISMATCH') return 'pkce_mismatch'
  if (code === 'STATE_MISSING') return 'state_missing'
  if (code === 'STATE_INVALID') return 'state_invalid'
  if (code === 'STATE_EXPIRED') return 'state_expired'
  if (code === 'STATE_USED') return 'state_used'
  if (code === 'NO_CHANNEL') return 'no_channel'
  if (code === 'YOUTUBE_LOOKUP_FAILED') return 'youtube_lookup_failed'
  if (code === 'YOUTUBE_QUOTA_EXCEEDED') return 'quota_exceeded'
  if (code === 'YOUTUBE_UNAUTHORIZED') return 'youtube_unauthorized'
  if (code === 'YOUTUBE_FORBIDDEN') return 'youtube_forbidden'
  if (code === 'YOUTUBE_PRIVATE_CHANNEL') return 'channel_private'
  if (code === 'DB_ERROR' || code === 'DATABASE_ERROR') return 'database_error'
  if (code === 'ENCRYPTION_ERROR') return 'encryption_error'
  if (code === 'DECRYPTION_ERROR') return 'decryption_error'
  if (code === 'CHANNEL_NOT_FOUND') return 'channel_not_found'
  if (code === 'CHANNEL_OWNERSHIP_MISMATCH') return 'channel_ownership_mismatch'
  if (code === 'USER_NOT_FOUND') return 'user_not_found'
  if (code === 'UNAUTHORIZED') return 'unauthorized'
  if (code === 'NETWORK_ERROR') return 'network_error'
  if (code === 'HTTP_ERROR') return 'http_error'
  return 'unknown'
}

function getErrorMessage(reason) {
  const messages = {
    denied: 'A autorização foi cancelada.',
    invalid_request: 'A requisição de autorização é inválida.',
    unauthorized_client: 'O cliente não está autorizado a usar este fluxo.',
    unsupported_response_type: 'Tipo de resposta não suportado.',
    invalid_scope: 'Escopo de autorização inválido.',
    server_error: 'Erro temporário do Google. Tente novamente.',
    temporarily_unavailable: 'Serviço temporariamente indisponível. Tente novamente.',
    invalid_grant: 'O código de autorização expirou ou é inválido. Tente novamente.',
    redirect_uri_mismatch: 'A URL de retorno não está cadastrada no Google Cloud Console.',
    invalid_client: 'As credenciais do aplicativo são inválidas.',
    unsupported_grant_type: 'Tipo de grant não suportado.',
    token_exchange_failed: 'O Google recusou a troca do código de autorização.',
    config: 'OAuth do Google não configurado no servidor.',
    no_access_token: 'Resposta do Google sem access_token.',
    no_refresh_token: 'Refresh token não recebido. Revogue o acesso e tente novamente.',
    pkce_invalid: 'Verificador PKCE inválido.',
    pkce_mismatch: 'Challenge PKCE não confere com o verifier.',
    state_missing: 'Estado de autorização ausente. Inicie o fluxo novamente.',
    state_invalid: 'Estado de autorização inválido.',
    state_expired: 'A sessão de autorização expirou. Tente novamente.',
    state_used: 'Este estado de autorização já foi utilizado.',
    no_channel: 'A conta Google autorizada não possui um canal do YouTube.',
    youtube_lookup_failed: 'Não foi possível consultar o canal no YouTube.',
    quota_exceeded: 'A API do YouTube atingiu o limite de uso.',
    youtube_unauthorized: 'Token de acesso inválido ou expirado.',
    youtube_forbidden: 'Permissão insuficiente para acessar o canal.',
    channel_private: 'O canal é privado ou indisponível.',
    database_error: 'Não foi possível salvar a conexão no banco.',
    encryption_error: 'Falha ao criptografar os tokens.',
    decryption_error: 'Falha ao descriptografar os tokens.',
    channel_not_found: 'Canal informado não encontrado.',
    channel_ownership_mismatch: 'O canal informado não pertence ao usuário atual.',
    user_not_found: 'Usuário local não encontrado.',
    unauthorized: 'Não autorizado. Faça login.',
    network_error: 'Erro de rede ao comunicar com o Google.',
    http_error: 'Erro HTTP ao comunicar com o Google.',
    unknown: 'Não foi possível concluir a autorização com o Google.',
  }
  return messages[reason] || messages.unknown
}

export async function GET(req) {
  const url = new URL(req.url)

  // E-mail do usuário atual (cookie pode estar com id órfão após reseed; o
  // e-mail permite re-resolver para o usuário correto adiante).
  const sessionRaw = parseSessionCookie(req.headers.get('cookie') || '')
  const sessionUser = sessionRaw ? verifyToken(sessionRaw) : null
  const sessionEmail = sessionUser?.email || null

  let entry
  try {
    entry = await consumeOAuthState(url.searchParams.get('state'))
  } catch (error) {
    const reason = mapErrorToReason(error)
    await logIntegration({
      provider: 'google',
      action: 'oauth-callback',
      status: 'error',
      message: error.message,
    })
    return back(url.origin, { google: 'error', reason })
  }

  let origin = url.origin
  if (entry?.returnTo) {
    try {
      origin = new URL(entry.returnTo, url.origin).origin
    } catch {
      origin = url.origin
    }
  }

  if (!googleOAuthConfigured()) return back(origin, { google: 'error', reason: 'config' })

  const providerError = url.searchParams.get('error')
  if (providerError) {
    await logIntegration({
      provider: 'google',
      action: 'oauth-callback',
      status: 'error',
      message: `Google OAuth error: ${providerError}`,
    })
    return back(origin, {
      google: 'error',
      reason: providerError === 'access_denied' ? 'denied' : mapErrorToReason({ code: providerError }),
    }, entry.returnTo)
  }

  const code = url.searchParams.get('code')
  if (!code) return back(origin, { google: 'error', reason: 'code' })

  async function safeExchangeCode() {
    try {
      return await exchangeCode({ code, verifier: entry.verifier, redirectUri: entry.redirectUri })
    } catch (e) {
      if (e instanceof IntegrationError) throw e
      throw new IntegrationError('Erro de rede ao trocar código com o Google.', { code: 'NETWORK_ERROR', provider: 'google', cause: e })
    }
  }
  async function safeFetchChannel(accessToken) {
    try {
      return await fetchMyYouTubeChannel(accessToken)
    } catch (e) {
      if (e instanceof IntegrationError) throw e
      throw new IntegrationError('Erro de rede ao consultar o canal no YouTube.', { code: 'NETWORK_ERROR', provider: 'google', cause: e })
    }
  }
  async function safeSaveChannel(tokenResponse, channelInfo) {
    try {
      return await saveChannelConnection({ tokenResponse, channelInfo, channelId: entry.channelId, userId: entry.userId, userEmail: sessionEmail })
    } catch (e) {
      if (e instanceof IntegrationError) throw e
      const code = e?.code?.startsWith('P2') ? 'DB_ERROR' : 'DATABASE_ERROR'
      throw new IntegrationError('Não foi possível salvar a conexão no banco.', { code, provider: 'google', cause: e })
    }
  }

  try {
    const tokenResponse = await safeExchangeCode()

    if (!tokenResponse.access_token) {
      throw new IntegrationError('Resposta do Google sem access_token.', { code: 'NO_ACCESS_TOKEN', provider: 'google' })
    }

    const channelInfo = await safeFetchChannel(tokenResponse.access_token)

    // Revalida o dono antes de gravar: a sessão pode carregar um userId órfão
    // (cookie antigo após reseed/remoção de usuário). resolveOwnerId valida no
    // banco e cai para o dono do canal ou o usuário único do modo single-user.
    const ownerId = await resolveOwnerId({ userId: entry.userId, userEmail: sessionEmail, channelId: entry.channelId })

    if (entry.channelId) {
      const { prisma } = await import('@/lib/prisma')
      const existingChannel = await prisma.channel.findUnique({ where: { id: entry.channelId } })
      if (!existingChannel) {
        throw new IntegrationError('Canal informado não encontrado.', { code: 'CHANNEL_NOT_FOUND', provider: 'google' })
      }
      if (ownerId && existingChannel.userId && existingChannel.userId !== ownerId) {
        throw new IntegrationError('O canal informado não pertence ao usuário atual.', { code: 'CHANNEL_OWNERSHIP_MISMATCH', provider: 'google' })
      }
    }

    const channel = await safeSaveChannel(tokenResponse, channelInfo)
    const sessionOwnerId = channel.userId || ownerId

    let sessionCookie = null
    if (sessionOwnerId) {
      sessionCookie = await createSessionFromOAuth(channelInfo, sessionOwnerId)
    }

    const response = back(origin, { google: 'connected', channel: channel.id }, entry.returnTo)
    if (sessionCookie) {
      response.headers.set('set-cookie', sessionCookie)
    }
    return response
  } catch (error) {
    await logIntegration({
      provider: 'google',
      action: 'oauth-callback',
      status: 'error',
      message: error.message,
    })
    const reason = mapErrorToReason(error)
    return back(origin, { google: 'error', reason }, entry.returnTo)
  }
}
