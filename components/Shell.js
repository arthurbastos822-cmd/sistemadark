'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { I } from './Icons'
import AnimatedDock from './ui/animated-dock'

export const NAV = [
  { href:'/', label:'Dashboard', icon:I.dash },
  { href:'/canais', label:'Channels', icon:I.channel },
  { href:'/nichos', label:'Niche Finder', icon:I.niche },
  { href:'/ideias', label:'Idea Board', icon:I.idea },
  { href:'/text-to-speech', label:'Text to Speech', icon:I.wave },
  { href:'/analytics', label:'Analytics', icon:I.chart },
]

export function Shell({ children, notify }){
  const path = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [compact, setCompact] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  const onConfig = ()=> notify('Configurações','Painel de configurações indisponível nesta versão.','warn')
  const [searchInput, setSearchInput] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const searchRef = useRef(null)

  useEffect(()=>{
    const saved = typeof window!=='undefined' ? localStorage.getItem('crouton_sidebar_collapsed') : null
    if(saved) setCollapsed(saved==='1')
  }, [])
  useEffect(()=>{
    const onScroll = ()=> setCompact(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive:true })
    return ()=>window.removeEventListener('scroll', onScroll)
  }, [])
  const toggleCollapsed = ()=> setCollapsed(c=>{
    const v = !c
    try{ localStorage.setItem('crouton_sidebar_collapsed', v ? '1' : '0') }catch{}
    return v
  })
  const onSearch = (q)=>{
    setSearchInput(q)
    if(!q.trim()){ setSearchResults([]); return }
    const needle = q.trim().toLowerCase()
    const out = NAV.filter(n=> n.label.toLowerCase().includes(needle) || n.href.includes(needle)).map(n=>({label:n.label, href:n.href}))
    setSearchResults(out)
  }
  useEffect(()=>{
    const onKey = (e)=>{
      if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k'){
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return ()=>window.removeEventListener('keydown', onKey)
  }, [])
  const search = (
    <div className={`sidebar-search ${collapsed && path !== '/' ? 'collapsed' : ''}`}>
      <I.search />
      {(!collapsed || path === '/') && <input ref={searchRef} value={searchInput} onChange={e=>onSearch(e.target.value)} placeholder="Pesquisar" aria-label="Pesquisar" />}
      {path === '/' && <span className="dash-search-shortcut" aria-hidden="true">Ctrl K</span>}
      {searchResults.length>0 && <ul className="search-results">{searchResults.map(r=>(
        <li key={r.href}><Link href={r.href} onClick={()=>{setSearchInput(''); setSearchResults([]); setOpen(false)}}>{r.label}</Link></li>
      ))}</ul>}
    </div>
  )
  return (
    <div className={`shell ${path === '/' ? 'dashboard-shell' : ''}`}>
      {open && <div className="scrim" onClick={()=>setOpen(false)} />}
      <aside className={`sidebar ${open?'open':''} ${collapsed?'collapsed':''}`} aria-label="Navegação principal">
        <div className="logo">
          <span className="logo-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg></span>
          {!collapsed && <span className="logo-text"><b>Crouton Alpha</b><span>AI Command Center</span></span>}
          <button className="sidebar-toggle mini" aria-label={collapsed ? 'Expandir sidebar' : 'Recolher sidebar'} onClick={toggleCollapsed}>{collapsed ? <I.arrow/> : <I.menu/>}</button>
        </div>
        {path !== '/' && search}
        <AnimatedDock items={NAV} path={path} collapsed={collapsed} onNavigate={()=>setOpen(false)} />
        <div className="sidebar-foot">
          <button className="nav-link foot-link" onClick={onConfig} title="Configurações"><I.gear />{!collapsed && <span>Configurações</span>}</button>
        </div>
      </aside>
      <div className={`main ${collapsed?'collapsed':''}`}>
        <header className={`topbar ${compact?'compact':''}`}>
          <button className="burger" onClick={()=>setOpen(newOpen => !newOpen)} aria-label="Menu"><I.menu /></button>
          <span className="topbar-title">Crouton Alpha</span>
          <div style={{ flex:1 }} />
          {path === '/' && search}
          <button className="btn btn-primary" onClick={()=>router.push('/text-to-speech')}><I.plus /> Criação rápida</button>
          <button className="icon-btn" aria-label="Notificações" onClick={()=>notify('Notificações','Sem novas notificações.','warn')}><I.bell /></button>
          <div className="avatar">C</div>
        </header>
        <main className="content" key={path}>{children}</main>
      </div>
    </div>
  )
}
