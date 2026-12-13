import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signToken, sessionCookieString } from '@/lib/auth'
import { verifyPassword } from '@/lib/password'

/**
 * Login local por usuário e senha (single-user).
 *
 * Credenciais vêm do ambiente:
 *   APP_LOGIN_USERNAME, APP_LOGIN_PASSWORD_HASH (scrypt), APP_LOGIN_EMAIL
 *
 * Em caso de sucesso assina o mesmo cookie _session usado pelo restante do app.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const WINDOW_MS = 60_000
const MAX_ATTEMPTS = 10
const attempts = new Map() // ip -> { count, resetAt }

function rateLimited(ip) {
  const now = Date.now()
  let entry = attempts.get(ip)
  if (!entry || now > entry.resetAt) {
    entry = { count: 1, resetAt: now + WINDOW_MS }
    attempts.set(ip, entry)
    return false
  }
  entry.count++
  return entry.count > MAX_ATTEMPTS
}

function clientIp(req) {
  const forwarded = req.headers.get('x-forwarded-for')
  return (forwarded || req.headers.get('x-real-ip') || 'local').split(',')[0].trim()
}

function safeCallbackUrl(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return '/'
  if (raw.startsWith('//') || raw.startsWith('/\\')) return '/'
  return raw
}

export async function POST(req) {
  const ip = clientIp(req)
  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: 'Muitas tentativas. Aguarde um minuto.' },
      { status: 429, headers: { 'Retry-After': '60' } }
    )
  }

  let body
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 })
  }

  const username = String(body?.username || '').trim().toLowerCase()
  const password = String(body?.password || '')
  const expectedUsername = String(process.env.APP_LOGIN_USERNAME || 'arthur').trim().toLowerCase()
  const expectedEmail = String(process.env.APP_LOGIN_EMAIL || process.env.SINGLE_USER_EMAIL || 'arthur@staghorn.local').trim()
  const storedHash = process.env.APP_LOGIN_PASSWORD_HASH || ''

  const usernameOk = username === expectedUsername || username === expectedEmail.toLowerCase()
  if (!storedHash || !usernameOk || !password || !verifyPassword(password, storedHash)) {
    return NextResponse.json({ error: 'Usuário ou senha inválidos.' }, { status: 401 })
  }

  attempts.delete(ip)

  try {
    let user = await prisma.user.findUnique({ where: { email: expectedEmail } })
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: expectedEmail,
          name: process.env.SINGLE_USER_NAME || 'Arthur',
          role: 'editor',
          passwordHash: null,
        },
      })
    }

    const token = signToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
    })

    const response = NextResponse.json({
      ok: true,
      redirectTo: safeCallbackUrl(body?.callbackUrl),
      user: { name: user.name, email: user.email },
    })
    response.headers.set('set-cookie', sessionCookieString(token))
    return response
  } catch (error) {
    console.error('[auth/login] Falha ao criar sessão:', error)
    return NextResponse.json({ error: 'Não foi possível iniciar a sessão.' }, { status: 500 })
  }
}
