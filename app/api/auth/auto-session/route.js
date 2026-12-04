import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signToken, sessionCookieString } from '@/lib/auth'

/**
 * Rota interna de sessão automática para modo single-user.
 *
 * Regras:
 * - Só funciona quando SINGLE_USER_MODE=true
 * - Se SINGLE_USER_LOCAL_ONLY=true, só permite em localhost/127.0.0.1/::1
 * - Cria ou encontra o usuário único configurado por SINGLE_USER_EMAIL/SINGLE_USER_NAME
 * - Assina cookie de sessão normal (expiração padrão 24h)
 * - Redireciona para a página original (callbackUrl sanitizado, sempre interno)
 * - Não expõe dados sensíveis
 * - Não reatribui registros automaticamente
 * - Não cria usuário a cada requisição (usa findUnique/create)
 */

/**
 * Sanitiza o callbackUrl para garantir redirecionamento interno e seguro.
 *
 * Regras:
 * - Só aceita caminhos internos (começam com "/").
 * - Rejeita "//host" e "/\\host" (protocol-relative → podem sair do domínio).
 * - Rejeita URLs absolutas ("https://...") porque não começam com "/".
 * - Fallback "/" para qualquer valor ausente ou inválido.
 * - Preserva a query string interna (ex.: "/canais?x=1").
 */
function safeCallbackUrl(raw) {
  const FALLBACK = '/'
  if (typeof raw !== 'string' || raw.length === 0) return FALLBACK
  // Precisa começar com exatamente uma barra
  if (!raw.startsWith('/')) return FALLBACK
  // "//" ou "/\" apontam para outro host (open redirect / protocol-relative)
  if (raw.startsWith('//') || raw.startsWith('/\\')) return FALLBACK
  // Defesa extra: nenhum URL absoluto pode ser resolvido
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)) return FALLBACK
  return raw
}

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const callbackUrl = safeCallbackUrl(searchParams.get('callbackUrl'))

  // Verifica se modo single-user está ativo
  const singleUserMode = process.env.SINGLE_USER_MODE === 'true'
  if (!singleUserMode) {
    // Modo não ativo → redireciona para login normal
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('callbackUrl', callbackUrl)
    return NextResponse.redirect(loginUrl)
  }

  // Verifica restrição de host local
  const localOnly = process.env.SINGLE_USER_LOCAL_ONLY !== 'false' // default true
  if (localOnly) {
    const hostname = request.headers.get('host')?.split(':')[0] || ''
    const isLocalHost = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname)
    if (!isLocalHost) {
      // Host não local → mantém fluxo de login normal
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('callbackUrl', callbackUrl)
      return NextResponse.redirect(loginUrl)
    }
  }

  // Configuração do usuário único
  const email = process.env.SINGLE_USER_EMAIL || 'owner@example.local'
  const name = process.env.SINGLE_USER_NAME || 'Owner'

  try {
    // Encontra ou cria o usuário único (evita criar a cada requisição)
    let user = await prisma.user.findUnique({ where: { email } })

    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name,
          role: 'editor',
          passwordHash: null, // OAuth-only
        },
      })
    }

    // Cria token de sessão normal (expiração padrão 24h)
    const payload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tenantId: user.tenantId,
    }
    const token = signToken(payload)
    const cookie = sessionCookieString(token)

    // Redireciona para a página original com o cookie de sessão
    const redirectUrl = new URL(callbackUrl, request.url)
    const response = NextResponse.redirect(redirectUrl)
    response.headers.set('set-cookie', cookie)
    return response
  } catch (error) {
    console.error('[auto-session] Erro ao criar sessão single-user:', error)
    // Em caso de erro, redireciona para login para não travar o fluxo
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('callbackUrl', callbackUrl)
    loginUrl.searchParams.set('error', 'auto_session_failed')
    return NextResponse.redirect(loginUrl)
  }
}