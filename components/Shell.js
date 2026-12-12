'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { I } from './Icons'
import gsap from 'gsap'
import AnimatedDock from './ui/animated-dock'

/* Navegação agrupada por etapa do fluxo de produção — não por funcionalidade
   solta. A ordem dos grupos é a ordem em que o trabalho acontece. */
export const NAV = [
  { href: '/', label: 'Overview', icon: I.dash, group: 'Workspace' },
  { href: '/canais', label: 'Channels', icon: I.channel, group: 'Workspace' },

  { href: '/ideias', label: 'Ideas', icon: I.idea, group: 'Production' },
  { href: '/text-to-speech', label: 'Voiceover', icon: I.wave, group: 'Production' },

  { href: '/videos/agendar', label: 'Schedule', icon: I.calendar, group: 'Publishing' },
  { href: '/videos/postar', label: 'Publish', icon: I.upload, group: 'Publishing' },

  { href: '/canais/visao-geral', label: 'Performance', icon: I.activity, group: 'Intelligence' },
  { href: '/analytics', label: 'Metrics', icon: I.trend, group: 'Intelligence' },
  { href: '/nichos', label: 'Niches', icon: I.niche, group: 'Intelligence' },
  { href: '/agentes', label: 'Agents', icon: I.bot, group: 'Intelligence' },
]

const CREATE_ACTIONS = [
  { href: '/ideias', label: 'New idea', hint: 'Capture a topic and send it to the pipeline.', icon: I.idea },
  { href: '/edicao-video', label: 'New video', hint: 'Script, voiceover, and editing in one flow.', icon: I.film },
  { href: '/videos/postar', label: 'Publish video', hint: 'Send the final file to a channel.', icon: I.upload },
]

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
  const wasOpen = useRef(false)
  const contentRef = useRef(null)
  const searchRef = useRef(null)
  const createRef = useRef(null)
  const notifRef = useRef(null)

  /* Rótulo da página atual: o href mais específico que casa com a rota. */
  const currentLabel = useMemo(() => {
    const hits = NAV.filter(item => item.href === path || (item.href !== '/' && path.startsWith(item.href + '/')))
    if (!hits.length) return 'Crouton Alpha'
    return hits.sort((a, b) => b.href.length - a.href.length)[0].label
  }, [path])

  const searchResults = useMemo(() => {
    const needle = searchInput.trim().toLowerCase()
    if (!needle) return []
    return NAV.filter(item => `${item.label} ${item.group}`.toLowerCase().includes(needle))
  }, [searchInput])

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

  useLayoutEffect(() => {
    const root = contentRef.current
    if (!root) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    if (path === '/') return undefined // home already has its own GSAP stagger
    const entries = Array.from(root.children)
    const tween = gsap.fromTo(entries,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.06, overwrite: true }
    )
    return () => { tween.kill() }
  }, [path])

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
  const onConfig = () => notify?.('Settings', 'The settings panel is unavailable in this version.', 'warn')

  const search = (
    <div className="topbar-search" role="search">
      <I.search />
      <input
        ref={searchRef}
        value={searchInput}
        onChange={event => setSearchInput(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && searchResults[0]) go(searchResults[0].href) }}
            placeholder="Search the system"
            aria-label="Search the system"
        autoComplete="off"
      />
      <kbd aria-hidden="true">Ctrl K</kbd>
      {searchInput.trim() !== '' && (
          <ul className="search-results" role="listbox" aria-label="Search results">
            {searchResults.length === 0 && <li className="search-empty">No pages found.</li>}
          {searchResults.map(item => (
            <li key={item.href}>
              <Link href={item.href} role="option" aria-selected="false" onClick={() => { setSearchInput(''); setOpen(false) }}>
                <item.icon />
                <span>{item.label}</span>
                <small>{item.group}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <div className={`shell ${path === '/' ? 'dashboard-shell' : ''}`}>
      <div className="ambient-glow" aria-hidden="true" />
      <a className="skip-link" href="#conteudo">Skip to content</a>
      {(open || scrimClosing) && (
        <div className={`scrim ${scrimClosing ? 'is-closing' : ''}`} onClick={() => setOpen(false)} aria-hidden="true" />
      )}
        <aside id="app-sidebar" className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`} aria-label="System navigation">
        <div className="logo">
          <span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg></span>
          {!collapsed && <span className="logo-text"><b>Crouton Alpha</b><span>Centro de Comando IA</span></span>}
          <button className="sidebar-toggle mini" aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'} onClick={toggleCollapsed}>{collapsed ? <I.arrow /> : <I.menu />}</button>
        </div>
        <AnimatedDock items={NAV} path={path} collapsed={collapsed} onNavigate={() => setOpen(false)} />
        <div className="sidebar-foot">
          <button className="nav-link foot-link" onClick={onConfig} title="Settings" aria-label="Settings (unavailable in this version)"><I.gear />{!collapsed && <span>Settings</span>}</button>
        </div>
      </aside>

      <div className={`main ${collapsed ? 'collapsed' : ''}`}>
        <header className={`topbar ${compact ? 'compact' : ''}`}>
          <button
            className="burger"
            onClick={() => setOpen(value => !value)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="app-sidebar"
          ><I.menu /></button>

          <div className="topbar-crumb">
            <Link href="/" className="crumb-home" aria-label="Ir para o dashboard"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/></svg></Link>
            <span className="crumb-sep" aria-hidden="true">/</span>
            <span className="crumb-now">{currentLabel}</span>
          </div>

          <div className="topbar-spacer" />
          {search}

          <div className="create-menu" ref={createRef}>
            <button
              className="btn btn-primary create-trigger"
              onClick={() => setMenuOpen(m => m === 'create' ? null : 'create')}
              aria-expanded={menuOpen === 'create'}
              aria-haspopup="menu"
            ><I.plus /> <span>Create</span></button>
            {menuOpen === 'create' && (
              <div className="create-menu-panel" role="menu" aria-label="Create">
                {CREATE_ACTIONS.map(action => (
                  <Link key={action.href} href={action.href} role="menuitem" onClick={() => setMenuOpen(null)}>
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
              aria-label="Notifications"
              aria-expanded={menuOpen === 'notif'}
              onClick={() => setMenuOpen(m => m === 'notif' ? null : 'notif')}
            ><I.bell /></button>
            {menuOpen === 'notif' && (
              <div className="notif-panel" role="dialog" aria-label="Notifications">
                <div className="notif-head">
                  <b>Notifications</b>
                  <span className="badge">0 novas</span>
                </div>
                <div className="notif-item is-ok">
                  <I.checkCircle />
                  <span><strong>All clear</strong>No approvals, errors, or pending publications.</span>
                </div>
                <div className="notif-item">
                  <I.alert />
                  <span><strong>No event history</strong>Alerts appear when agents, videos, and publications change state.</span>
                </div>
              </div>
            )}
          </div>

          <button className="avatar" aria-label="Profile" onClick={() => notify?.('Profile', 'The profile area is unavailable in this version.', 'warn')}>C</button>
        </header>
        <main className="content" id="conteudo" key={path} tabIndex={-1}>{children}</main>
      </div>
    </div>
  )
}
