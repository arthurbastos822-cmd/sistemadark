'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { I } from './Icons'
import AnimatedDock from './ui/animated-dock'

/* Navegação agrupada por etapa do fluxo de produção — não por funcionalidade
   solta. A ordem dos grupos é a ordem em que o trabalho acontece. */
export const NAV = [
  { href: '/', label: 'Dashboard', icon: I.dash, group: 'Visão geral' },
  { href: '/canais', label: 'Canais', icon: I.channel, group: 'Visão geral' },
  { href: '/canais/visao-geral', label: 'Desempenho', icon: I.activity, group: 'Visão geral' },

  { href: '/ideias', label: 'Ideias', icon: I.idea, group: 'Produção' },
  { href: '/edicao-video', label: 'Edição de vídeos', icon: I.film, group: 'Produção' },
  { href: '/text-to-speech', label: 'Text to Speech', icon: I.wave, group: 'Produção' },
  { href: '/audio', label: 'Áudio', icon: I.audio, group: 'Produção' },

  { href: '/agentes', label: 'Agentes de IA', icon: I.bot, group: 'Agentes' },

  { href: '/videos/agendar', label: 'Calendário', icon: I.calendar, group: 'Publicação' },
  { href: '/videos/postar', label: 'Publicar', icon: I.upload, group: 'Publicação' },

  { href: '/analises', label: 'Análises', icon: I.chart, group: 'Inteligência' },
  { href: '/analytics', label: 'Analytics', icon: I.trend, group: 'Inteligência' },
  { href: '/nichos', label: 'Niche Finder', icon: I.niche, group: 'Inteligência' },
]

const CREATE_ACTIONS = [
  { href: '/ideias', label: 'Nova ideia', hint: 'Registre um tema e mande para o pipeline.', icon: I.idea },
  { href: '/edicao-video', label: 'Novo vídeo', hint: 'Roteiro, narração e edição no mesmo fluxo.', icon: I.film },
  { href: '/videos/postar', label: 'Publicar vídeo', hint: 'Envie o arquivo final para um canal.', icon: I.upload },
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
  const [compact, setCompact] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [menuOpen, setMenuOpen] = useState(null) // 'create' | 'notif' | null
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

  useOutsideClose(createRef, () => setMenuOpen(m => m === 'create' ? null : m))
  useOutsideClose(notifRef, () => setMenuOpen(m => m === 'notif' ? null : m))

  const toggleCollapsed = () => setCollapsed(current => {
    const next = !current
    try { localStorage.setItem('crouton_sidebar_collapsed', next ? '1' : '0') } catch {}
    return next
  })

  const go = href => { setSearchInput(''); setMenuOpen(null); setOpen(false); router.push(href) }
  const onConfig = () => notify?.('Configurações', 'Painel de configurações indisponível nesta versão.', 'warn')

  const search = (
    <div className="topbar-search" role="search">
      <I.search />
      <input
        ref={searchRef}
        value={searchInput}
        onChange={event => setSearchInput(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && searchResults[0]) go(searchResults[0].href) }}
        placeholder="Pesquisar no sistema"
        aria-label="Pesquisar no sistema"
        autoComplete="off"
      />
      <kbd aria-hidden="true">Ctrl K</kbd>
      {searchInput.trim() !== '' && (
        <ul className="search-results" role="listbox" aria-label="Resultados da pesquisa">
          {searchResults.length === 0 && <li className="search-empty">Nenhuma página encontrada.</li>}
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
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      {open && <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside id="app-sidebar" className={`sidebar ${open ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`} aria-label="Navegação do sistema">
        <div className="logo">
          <span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg></span>
          {!collapsed && <span className="logo-text"><b>Crouton Alpha</b><span>AI Command Center</span></span>}
          <button className="sidebar-toggle mini" aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'} onClick={toggleCollapsed}>{collapsed ? <I.arrow /> : <I.menu />}</button>
        </div>
        <AnimatedDock items={NAV} path={path} collapsed={collapsed} onNavigate={() => setOpen(false)} />
        <div className="sidebar-foot">
          <button className="nav-link foot-link" onClick={onConfig} title="Configurações" aria-label="Configurações (indisponível nesta versão)"><I.gear />{!collapsed && <span>Configurações</span>}</button>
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
            ><I.plus /> <span>Criar</span></button>
            {menuOpen === 'create' && (
              <div className="create-menu-panel" role="menu" aria-label="Criar">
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
                  <span><strong>Tudo em dia</strong>Nenhuma aprovação, erro ou publicação pendente.</span>
                </div>
                <div className="notif-item">
                  <I.alert />
                  <span><strong>Sem histórico de eventos</strong>Os avisos aparecem quando agentes, vídeos e publicações mudam de estado.</span>
                </div>
              </div>
            )}
          </div>

          <button className="avatar" aria-label="Perfil" onClick={() => notify?.('Perfil', 'Área de perfil indisponível nesta versão.', 'warn')}>C</button>
        </header>
        <main className="content" id="conteudo" key={path} tabIndex={-1}>{children}</main>
      </div>
    </div>
  )
}
