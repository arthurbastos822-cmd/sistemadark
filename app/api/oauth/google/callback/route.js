import { NextResponse } from 'next/server'
import {
  consumeOAuthState,
  exchangeCode,
  fetchMyYouTubeChannel,
  googleOAuthConfigured,
  saveChannelConnection,
} from '@/lib/integrations/google-oauth'
import { logIntegration } from '@/lib/integrations/http'
import { signToken, sessionCookieString } from '@/lib/auth'

export const dynamic = 'force-dynamic'

function back(origin, params, returnTo = null) {
  let url
  try {
    url = returnTo ? new URL(returnTo) : new URL('/canais', origin)
  } catch {
    url = new URL('/canais', origin)
  }
  // O fluxo termina sempre na tela de canais, preservando filtros do retorno.
  if (!url.pathname.startsWith('/canais')) url = new URL('/canais', origin)
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value)
  }
  return NextResponse.redirect(url)
}

/** Cria a sessão do usuário após OAuth bem-sucedido. */
async function createSessionFromOAuth(channelInfo) {
  const payload = {
    sub: channelInfo.youtubeId,
    email: `${channelInfo.youtubeId}@staghorn.oauth`,
    name: channelInfo.title || 'Usuário OAuth',
    role: 'editor',
  }
  return sessionCookieString(signToken(payload))
}

export async function GET(req) {
  const url = new URL(req.url)
  const entry = consumeOAuthState(url.searchParams.get('state'))
  const origin = entry?.returnTo ? new URL(entry.returnTo).origin : url.origin

  if (!entry) return back(origin, { google: 'error', reason: 'state' })
  if (!googleOAuthConfigured()) return back(origin, { google: 'error', reason: 'config' })

  const providerError = url.searchParams.get('error')
  if (providerError) {
    return back(origin, {
      google: 'error',
      reason: providerError === 'access_denied' ? 'denied' : 'authorization',
    })
  }

  const code = url.searchParams.get('code')
  if (!code) return back(origin, { google: 'error', reason: 'code' })

  try {
    const tokenResponse = await exchangeCode({
      code,
      verifier: entry.verifier,
      redirectUri: entry.redirectUri,
    })
    const channelInfo = await fetchMyYouTubeChannel(tokenResponse.access_token)
    const channel = await saveChannelConnection({
      tokenResponse,
      channelInfo,
      channelId: entry.channelId,
    })

    // Sessão criptografada assinada com HMAC-SHA256
    const sessionCookie = await createSessionFromOAuth(channelInfo)

    const response = back(origin, { google: 'connected', channel: channel.id }, entry.returnTo)
    response.headers.set('set-cookie', sessionCookie)
    return response
  } catch (error) {
    await logIntegration({
      provider: 'google',
      action: 'oauth-callback',
      status: 'error',
      message: error.message,
    })
    const reason = error.code === 'NO_CHANNEL'
      ? 'no_channel'
      : error.code === 'MISSING_CREDENTIALS' ? 'config' : 'exchange'
    return back(origin, { google: 'error', reason }, entry.returnTo)
  }
}
