import { NextResponse } from 'next/server'
import { buildAuthUrl, createOAuthState, googleOAuthConfigured } from '@/lib/integrations/google-oauth'
import { requireAuth } from '@/lib/auth-route'

export const dynamic = 'force-dynamic'

function safeReturnTo(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/canais'
  return value
}

export async function GET(req) {
  const url = new URL(req.url)
  if (!googleOAuthConfigured()) {
    return NextResponse.redirect(new URL('/canais?google=error&reason=config', url.origin))
  }

  const returnTo = new URL(safeReturnTo(url.searchParams.get('returnTo')), url.origin).toString()
  const channelId = url.searchParams.get('channel') || null
  // Preserve the current local user through the external OAuth redirect.
  let userId = null
  try {
    userId = requireAuth(req).id
  } catch {
    // The normal login flow may start OAuth without an existing session.
  }
  const port = url.port || (url.protocol === 'https:' ? '443' : '80')
  const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI
    || (isLocalHost
      ? `${url.protocol}//127.0.0.1:${port}/api/oauth/google/callback`
      : `${url.origin}/api/oauth/google/callback`)

  const { state, challenge } = await createOAuthState({ returnTo, redirectUri, channelId, userId })
  return NextResponse.redirect(buildAuthUrl({ state, challenge, redirectUri }))
}
