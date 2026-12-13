'use client'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginContent />
    </Suspense>
  )
}

function LoginContent() {
  const searchParams = useSearchParams()
  const [startUrl, setStartUrl] = useState('/api/oauth/google/start?returnTo=%2Fcanais')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)

  const callbackUrl = searchParams.get('callbackUrl') || '/'

  useEffect(() => {
    const url = new URL('/api/oauth/google/start', window.location.origin)
    url.searchParams.set('returnTo', callbackUrl)
    setStartUrl(url.toString())
  }, [callbackUrl])

  useEffect(() => {
    if (searchParams.get('error')) setError('Não foi possível iniciar a sessão. Tente novamente.')
  }, [searchParams])

  const trackCapsLock = event => {
    if (typeof event.getModifierState === 'function') {
      setCapsLock(event.getModifierState('CapsLock'))
    }
  }

  const submit = async event => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, callbackUrl }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        setError(data?.error || 'Usuário ou senha inválidos.')
        setSubmitting(false)
        return
      }
      window.location.assign(data?.redirectTo || callbackUrl)
    } catch {
      setError('Falha de conexão. Tente novamente.')
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-poster">
        <section className="login-mast" aria-label="Staghorn">
          <div className="login-mast-top">
            <span className="login-kicker">Staghorn · operações de conteúdo</span>
            <span className="login-status"><i aria-hidden="true" />Sistema operacional</span>
          </div>

          <div className="login-mast-main">
            <h1 className="login-wordmark">Stag<span>horn</span></h1>
            <p className="login-tagline">
              Do nicho ao vídeo publicado. Um único painel para operar canais com agentes,
              narração e agendamento.
            </p>

            <ol className="login-pipeline" aria-label="Fluxo de produção">
              <li>
                <span className="login-step">01</span>
                <div><b>Pauta</b><small>ideias, nichos e roteiro</small></div>
              </li>
              <li>
                <span className="login-step">02</span>
                <div><b>Produção</b><small>agentes, voz e montagem</small></div>
              </li>
              <li>
                <span className="login-step">03</span>
                <div><b>Publicação</b><small>fila, canais e métricas</small></div>
              </li>
            </ol>
          </div>

          <ul className="login-facts">
            <li><b>Voz local</b><span>no seu hardware</span></li>
            <li><b>MP4 real</b><span>cenas e legendas</span></li>
            <li><b>Agenda</b><span>fila com retry</span></li>
          </ul>
        </section>

        <section className="login-pass" aria-labelledby="login-title">
          <div className="login-brand">
            <div className="login-logo" aria-hidden="true"><Mark /></div>
            <div>
              <b className="login-brand-name">Staghorn</b>
              <span className="login-brand-sub">Operações de conteúdo</span>
            </div>
          </div>

          <div className="login-intro">
            <h2 className="login-title" id="login-title">Entrar</h2>
            <p className="login-desc">
              Use o usuário e a senha desta instalação para abrir o painel de produção.
            </p>
          </div>

          <form className="login-form" onSubmit={submit} aria-describedby={error ? 'login-error' : undefined}>
            <div className="login-field">
              <label htmlFor="login-username">Usuário</label>
              <div className="login-input">
                <UserIcon />
                <input
                  id="login-username"
                  type="text"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={username}
                  onChange={event => setUsername(event.target.value)}
                  placeholder="arthur"
                  autoFocus
                  required
                  aria-invalid={error ? true : undefined}
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Senha</label>
              <div className="login-input">
                <LockIcon />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  onKeyDown={trackCapsLock}
                  onKeyUp={trackCapsLock}
                  placeholder="Sua senha"
                  required
                  aria-invalid={error ? true : undefined}
                  aria-describedby={capsLock ? 'login-caps' : undefined}
                />
                <button
                  type="button"
                  className="login-reveal"
                  onClick={() => setShowPassword(value => !value)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {capsLock && <span className="login-hint" id="login-caps">Caps Lock está ativado.</span>}
            </div>

            {error && <p className="login-error" id="login-error" role="alert"><AlertIcon />{error}</p>}

            <button type="submit" className="login-btn login-submit" disabled={submitting}>
              {submitting && <span className="login-spinner" aria-hidden="true" />}
              {submitting ? 'Entrando…' : 'Entrar'}
            </button>
          </form>

          <div className="login-divider"><span>ou</span></div>

          <Link href={startUrl} className="login-btn login-google">
            <GoogleIcon />
            Continuar com Google
          </Link>

          <p className="login-foot">
            Acesso restrito ao operador desta instalação. A sessão dura 24 horas.
          </p>
        </section>
      </div>

      <p className="login-note">Instalação local · dados no seu ambiente</p>
    </div>
  )
}

function LoginFallback() {
  return (
    <div className="login-page">
      <div className="login-poster">
        <section className="login-mast">
          <div className="login-mast-top">
            <span className="login-kicker">Staghorn · operações de conteúdo</span>
          </div>
          <div className="login-mast-main">
            <h1 className="login-wordmark">Stag<span>horn</span></h1>
          </div>
        </section>
        <section className="login-pass">
          <div className="login-brand">
            <div className="login-logo" aria-hidden="true"><Mark /></div>
            <div>
              <b className="login-brand-name">Staghorn</b>
              <span className="login-brand-sub">Operações de conteúdo</span>
            </div>
          </div>
          <p className="login-desc" role="status">Carregando…</p>
        </section>
      </div>
    </div>
  )
}

function Mark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="14" height="14" aria-hidden="true">
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </svg>
  )
}

function UserIcon() {
  return (
    <svg className="login-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  )
}

function LockIcon() {
  return (
    <svg className="login-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" />
      <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M3 3l18 18" />
      <path d="M10.6 6.1A9.9 9.9 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.9M6.6 6.7A17 17 0 0 0 2.5 12S6 18 12 18a9.6 9.6 0 0 0 3.4-.6" />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5M12 16.2v.3" />
    </svg>
  )
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  )
}
