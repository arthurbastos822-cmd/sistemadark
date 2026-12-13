import { NextResponse } from 'next/server'
import { clearSessionCookieString } from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  const response = NextResponse.json({ ok: true })
  response.headers.set('set-cookie', clearSessionCookieString())
  return response
}

export async function GET(request) {
  const response = NextResponse.redirect(new URL('/login', request.url))
  response.headers.set('set-cookie', clearSessionCookieString())
  return response
}
