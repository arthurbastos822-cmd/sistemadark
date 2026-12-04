/**
 * middleware.js — Proteção de rotas Next.js (Edge Runtime).
 *
 * Injeta request.auth = { user, sessionId } quando cookie válido presente.
 * Bloqueia rotas privadas sem auth (401) e rotas que requerem admin com 403.
 *
 * Rotas públicas listadas explicitamente.
 * Usa lib/auth-parse.js (sem dependências nativas) por rodar em Edge.
 */
import { NextResponse } from 'next/server'
import { parseSessionCookie, parseTokenPayload } from '@/lib/auth-parse'

// Rotas que NÃO exigem autenticação
const PUBLIC_PATHS = [
  '/api/oauth/',
  '/api/health',
  '/api/diagnose',
  '/login',
  '/register',
  '/api/auth/',
]

// Rotas que exigem ADMIN (além de autenticado)
const ADMIN_ONLY_PATHS = [
  // placeholders para futuras rotas de administração
]

function isPublic(path) {
  return PUBLIC_PATHS.some(prefix => path.startsWith(prefix))
}

function isAdminOnly(path) {
  return ADMIN_ONLY_PATHS.some(prefix => path.startsWith(prefix))
}

export function middleware(request) {
  const { pathname } = request.nextUrl

  // Rotas públicas passam direto
  if (isPublic(pathname)) {
    return NextResponse.next()
  }

  // Extrai cookie de sessão
  const cookieHeader = request.headers.get('cookie') || ''
  const rawToken = parseSessionCookie(cookieHeader)
  const user = rawToken ? parseTokenPayload(rawToken) : null

  // Cria response modificado com dados do auth
  const response = NextResponse.next()

  // Injeta dados do usuário na request (disponível nas rotas API via ctx)
  // Next.js middleware não permite alterar request diretamente, mas podemos
  // passar headers customizados que serão lidos pela API route.
  if (user) {
    response.headers.set('x-user-id', user.id)
    response.headers.set('x-user-email', user.email || '')
    response.headers.set('x-user-name', user.name || '')
    response.headers.set('x-user-role', user.role || 'editor')
    response.headers.set('x-user-tenant-id', user.tenantId || '')
  }

  // Sem auth → bloqueia (retorna 401 para APIs, redireciona para login para páginas)
  if (!user) {
    if (pathname.startsWith('/api/')) {
      return new NextResponse(
        JSON.stringify({ error: 'Não autorizado. Faça login.' }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      )
    }
    // Para páginas, redireciona para /login
    const url = new URL('/login', request.url)
    url.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(url)
  }

  // Verifica admin se necessário
  if (isAdminOnly(pathname) && user.role !== 'admin') {
    if (pathname.startsWith('/api/')) {
      return new NextResponse(
        JSON.stringify({ error: 'Perfil insuficiente. Necessário ser admin.' }),
        { status: 403, headers: { 'content-type': 'application/json' } }
      )
    }
    return new NextResponse(
      JSON.stringify({ error: 'Perfil insuficiente.' }),
      { status: 403, headers: { 'content-type': 'application/json' } }
    )
  }

  return response
}

export const config = {
  matcher: ['/api/:path*', '/', '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
