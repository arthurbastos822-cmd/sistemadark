'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { I } from './Icons'
import { SettingsSheet } from './SettingsSheet'
import AnimatedDock from './ui/animated-dock'

/* Navegação agrupada por etapa do fluxo de produção — não por funcionalidade
   solta. A ordem dos grupos é a ordem em que o trabalho acontece. */
export const NAV = [
  { href: '/', label: 'Visão geral', icon: I.dash, group: 'Operação' },
  { href: '/canais', label: 'Canais', icon: I.channel, group: 'Operação' },

  { href: '/ideias', label: 'Ideias', icon: I.idea, group: 'Produção' },
  { href: '/edicao-video', label: 'Editor', icon: I.film, group: 'Produção', status: 'development' },
  { href: '/agentes', label: 'Agentes', icon: I.bot, group: 'Produção', status: 'development' },
  { href: '/text-to-speech', label: 'Narração', icon: I.wave, group: 'Produção' },

  { href: '/videos/agendar', label: 'Agendamento', icon: I.calendar, group: 'Publicação' },
  { href: '/videos/postar', label: 'Publicar', icon: I.upload, group: 'Publicação' },

  { href: '/canais/visao-geral', label: 'Desempenho', icon: I.activity, group: 'Inteligência' },
  { href: '/analytics', label: 'Métricas', icon: I.trend, group: 'Inteligência' },
  { href: '/nichos', label: 'Nichos', icon: I.niche, group: 'Inteligência' },
]

/* Estágios do fluxo de produção. A ordem é a ordem real do trabalho e é a
   mesma dos grupos da navegação — o indicador da rail só comunica posição,
   nunca duplica um link. */
const FLOW = ['Operação', 'Produção', 'Publicação', 'Inteligência']

const CREATE_ACTIONS = [
  { href: '/ideias', label: 'Nova ideia', hint: 'Capture um tema e envie para o fluxo de produção.', icon: I.idea },
  { href: '/edicao-video', label: 'Novo vídeo', hint: 'Roteiro, narração e edição em um só fluxo.', icon: I.film, status: 'development' },
  { href: '/videos/postar', label: 'Publicar vídeo', hint: 'Envie o arquivo final para um canal.', icon: I.upload },
]

const DEVELOPMENT_ROUTES = NAV.filter(item => item.status === 'development').map(item => item.href)

function isDevelopmentRoute(path) {
  return DEVELOPMENT_ROUTES.some(route => path === route || path.startsWith(`${route}/`))
}

function DevelopmentNotice({ label }) {
  return (
    <section className="module-development" aria-labelledby="module-development-title">
      <div className="module-development-mark" aria-hidden="true"><I.settings /></div>
      <div>
        <p className="module-development-kicker">Módulo em desenvolvimento</p>
        <h1 id="module-development-title">{label || 'Este módulo'} ainda não está disponível</h1>
        <p>Estamos preparando esta área para liberar uma experiência completa. Por enquanto, ela permanece desativada.</p>
      </div>
    </section>
  )
}

function useOutsideClose(ref, onOutside) {
  useEffect(() => {
    const onDown = event => { if (ref.current && !ref.current.contains(event.target)) onOutside() }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [ref, onOutside])
}

export function Shell({ children, notify }){
  const path = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [scrimClosing, setScrimClosing] = useState(false)
  const [compact, setCompact] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [menuOpen, setMenuOpen] = useState(null) // 'create' | 'notif' | null
  const [settingsOpen, setSettingsOpen] = useState(false)
  const wasOpen = useRef(false)
  const searchRef = useRef(null)
  const createRef = useRef(null)
  const notifRef = useRef(null)

  /* Rótulo da página atual: o href mais específico que casa com a rota. */
  const currentItem = useMemo(() => {
    const hits = NAV.filter(item => item.href === path || (item.href !== '/' && path.startsWith(item.href + '/')))
    if (!hits.length) return null
    return hits.sort((a, b) => b.href.length - a.href.length)[0]
  }, [path])
  const currentLabel = currentItem?.label || 'Staghorn'
  const currentGroup = currentItem?.group || null
  const flowIndex = FLOW.indexOf(currentGroup)

  const searchResults = useMemo(() => {
    const needle = searchInput.trim().toLowerCase()
    if (!needle) return []
    return NAV.filter(item => `${item.label} ${item.group}`.toLowerCase().includes(needle))
  }, [searchInput])

  const firstUsableSearchResult = searchResults.find(item => item.status !== 'development')

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('crouton_sidebar_collapsed') : null
    if (saved) setCollapsed(saved === '1')
  }, [])

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => { setOpen(false); setMenuOpen(null) }, [path])

  /* Drawer mobile: trava o scroll do body e fecha no Escape. */
  useEffect(() => {
    if (!open) return
    const onKey = event => { if (event.key === 'Escape') setOpen(false) }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') { setMenuOpen(null); setSearchInput('') }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* Fade-out do scrim ao fechar o drawer: mantém o elemento montado por
     ~220ms (mesma duração do slide do sidebar, .22s var(--op-ease)) e
     troca a animação de entrada pela transition .scrim.is-closing. */
  useEffect(() => {
    if (open) {
      wasOpen.current = true
      setScrimClosing(false)
      return
    }
    if (!wasOpen.current) return
    wasOpen.current = false
    setScrimClosing(true)
    const t = window.setTimeout(() => setScrimClosing(false), 220)
    return () => window.clearTimeout(t)
  }, [open])

  useOutsideClose(createRef, () => setMenuOpen(m => m === 'create' ? null : m))
  useOutsideClose(notifRef, () => setMenuOpen(m => m === 'notif' ? null : m))

  const toggleCollapsed = () => setCollapsed(current => {
    const next = !current
    try { localStorage.setItem('crouton_sidebar_collapsed', next ? '1' : '0') } catch {}
    return next
  })

  const go = href => { setSearchInput(''); setMenuOpen(null); setOpen(false); router.push(href) }
  const onConfig = () => { setMenuOpen(null); setSettingsOpen(true) }

  const search = (
    <div className="topbar-search" role="search">
      <I.search />
      <input
        ref={searchRef}
        value={searchInput}
        onChange={event => setSearchInput(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && firstUsableSearchResult) go(firstUsableSearchResult.href) }}
            placeholder="Buscar no sistema"
            aria-label="Buscar no sistema"
        autoComplete="off"
      />
      <kbd aria-hidden="true">Ctrl K</kbd>
      {searchInput.trim() !== '' && (
          <ul className="search-results" role="listbox" aria-label="Resultados da busca">
            {searchResults.length === 0 && <li className="search-empty">Nenhuma página encontrada.</li>}
          {searchResults.map(item => (
            <li key={item.href}>
              {item.status === 'development' ? (
                <span className="search-result is-development" role="option" aria-disabled="true" title="Módulo em desenvolvimento">
                  <item.icon />
                  <span>{item.label}</span>
                  <small>Em desenvolvimento</small>
                </span>
              ) : <Link href={item.href} role="option" aria-selected="false" onClick={() => { setSearchInput(''); setOpen(false) }}>
                <item.icon />
                <span>{item.label}</span>
                <small>{item.group}</small>
              </Link>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <div className={`shell ${path === '/' ? 'dashboard-shell' : ''}`} data-group={currentGroup || undefined}>
      <div className="ambient-glow" aria-hidden="true" />
      <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>
      {(open || scrimClosing) && (
        <div className={`scrim ${scrimClosing ? 'is-closing' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      )}
        <aside id="app-sidebar" className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`} aria-label="Navegação do sistema">
        <div className="logo">
          <span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg></span>
          {!collapsed && <span className="logo-text"><b>Staghorn</b><span>Operações de conteúdo</span></span>}
          <button className="sidebar-toggle mini" aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'} onClick={toggleCollapsed}>{collapsed ? <I.arrow /> : <I.menu />}</button>
        </div>
        <AnimatedDock items={NAV} path={path} collapsed={collapsed} onNavigate={() => setOpen(false)} />
        <div className="rail-flow" aria-label="Etapas do fluxo de trabalho">
          <div className="rail-flow-title"><b>Fluxo</b><span>{flowIndex >= 0 ? `${String(flowIndex + 1).padStart(2, '0')} / 04` : '—'}</span></div>
          <ol>
            {FLOW.map((stage, index) => (
              <li key={stage} className={index === flowIndex ? 'is-now' : index < flowIndex ? 'is-done' : ''} aria-current={index === flowIndex ? 'step' : undefined}>
                <b>{String(index + 1).padStart(2, '0')}</b>
                <span>{stage}</span>
              </li>
            ))}
          </ol>
          <div className="rail-flow-foot"><i aria-hidden="true" /> Ambiente local</div>
        </div>
        <div className="sidebar-foot">
          <button className="nav-link foot-link" onClick={onConfig} title="Configurações" aria-label="Configurações"><I.gear />{!collapsed && <span>Configurações</span>}</button>
          {!collapsed && (
            <button type="button" className="sidebar-user" onClick={onConfig}>
              <span className="sidebar-user-av" aria-hidden="true">A</span>
              <span className="sidebar-user-info"><b>Arthur</b><small>Operador de conteúdo</small></span>
              <span className="sidebar-user-dot" aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>

      <div className={`main ${collapsed ? 'collapsed' : ''}`}>
        <header className={`topbar ${compact ? 'compact' : ''}`}>
          <button
            className="burger"
            onClick={() => setOpen(value => !value)}
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
            aria-controls="app-sidebar"
          ><I.menu /></button>

          <div className="topbar-crumb">
            <Link href="/" className="crumb-home" aria-label="Ir para a visão geral"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/></svg></Link>
            <span className="crumb-sep" aria-hidden="true">/</span>
            {currentGroup && <><span className="crumb-group">{currentGroup}</span><span className="crumb-sep" aria-hidden="true">/</span></>}
            <span className="crumb-now" aria-current="page">{currentLabel}</span>
          </div>

          <div className="topbar-spacer" />
          {search}

          <div className="create-menu" ref={createRef}>
            <button
              className="btn btn-primary create-trigger"
              onClick={() => setMenuOpen(m => m === 'create' ? null : 'create')}
              aria-expanded={menuOpen === 'create'}
              aria-haspopup="menu"
            ><I.plus /> <span>Criar</span></button>
            {menuOpen === 'create' && (
              <div className="create-menu-panel" role="menu" aria-label="Criar">
                {CREATE_ACTIONS.map(action => (
                  action.status === 'development' ? <div key={action.href} className="create-menu-item is-development" role="menuitem" aria-disabled="true" title="Módulo em desenvolvimento">
                    <action.icon />
                    <span>
                      <strong>{action.label}</strong>
                      <small>{action.hint}</small>
                    </span>
                    <em>Em desenvolvimento</em>
                  </div> : <Link key={action.href} href={action.href} role="menuitem" onClick={() => setMenuOpen(null)}>
                    <action.icon />
                    <span>
                      <strong>{action.label}</strong>
                      <small>{action.hint}</small>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="create-menu" ref={notifRef}>
            <button
              className="icon-btn"
              aria-label="Notificações"
              aria-expanded={menuOpen === 'notif'}
              onClick={() => setMenuOpen(m => m === 'notif' ? null : 'notif')}
            ><I.bell /></button>
            {menuOpen === 'notif' && (
              <div className="notif-panel" role="dialog" aria-label="Notificações">
                <div className="notif-head">
                  <b>Notificações</b>
                  <span className="badge">0 novas</span>
                </div>
                <div className="notif-item is-ok">
                  <I.checkCircle />
                  <span><strong>Tudo em ordem</strong>Sem aprovações, erros ou publicações pendentes.</span>
                </div>
                <div className="notif-item">
                  <I.alert />
                  <span><strong>Sem histórico de eventos</strong>Alertas aparecem quando agentes, vídeos e publicações mudam de estado.</span>
                </div>
              </div>
            )}
          </div>

          <button className="avatar" aria-label="Configurações e aparência" onClick={onConfig}>A</button>
        </header>
        <main className="content" id="conteudo" key={path} tabIndex={-1}>
          {isDevelopmentRoute(path) ? <DevelopmentNotice label={currentItem?.label} /> : children}
        </main>
      </div>
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  )
}
