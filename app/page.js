'use client'
import { Component, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { summarizeDashboard } from '@/lib/dashboard.mjs'
import GlowCard, { useGlowCards } from '@/components/ui/glow-card'
import LiquidGlassButton from '@/components/ui/liquid-glass-button'
import RadialOrbitalTimeline from '@/components/ui/radial-orbital-timeline'

/* Ícones locais do mockup (não edita Icons.js compartilhado). */
const P = { fill:'none', stroke:'currentColor', strokeWidth:1.8, strokeLinecap:'round', strokeLinejoin:'round' }
const Yt = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><path d="M22 12s0-3.2-.4-4.7a2.5 2.5 0 0 0-1.7-1.7C18.4 5.2 12 5.2 12 5.2s-6.4 0-7.9.4A2.5 2.5 0 0 0 2.4 7.3C2 8.8 2 12 2 12s0 3.2.4 4.7a2.5 2.5 0 0 0 1.7 1.7c1.5.4 7.9.4 7.9.4s6.4 0 7.9-.4a2.5 2.5 0 0 0 1.7-1.7c.4-1.5.4-4.7.4-4.7z"/><path d="M10 15.5v-7l6 3.5z"/></svg>)
const Film = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M22 9h-5M22 15h-5"/></svg>)
const Doc = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>)
const Scissors = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.5 7.5L20 19M8.5 16.5L20 5"/></svg>)
const Rocket = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><path d="M5 15c-1.5 1.2-2 5-2 5s3.8-.5 5-2"/><path d="M14 4c3-2 6-2 6-2s0 3-2 6l-7 7H5v-6z"/><circle cx="14.5" cy="9.5" r="1.6"/></svg>)
const Layers = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><path d="M12 2L2 8l10 6 10-6z"/><path d="M2 14l10 6 10-6"/></svg>)
const Dots = (p)=>(<svg viewBox="0 0 24 24" fill="currentColor" {...p}><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg>)
const WaveIcon = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>)
const CheckCircle = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg>)
const Bulb = (p)=>(<svg viewBox="0 0 24 24" {...P} {...p}><path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.4 1 2.3h6c0-.9.4-1.8 1-2.3A7 7 0 0 0 12 2z"/></svg>)

function greeting(){
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

const PIPELINE = [
  { key:'ideas', label:'Ideia', Icon:Bulb },
  { key:'roteiro', label:'Roteiro', Icon:Doc },
  { key:'narracao', label:'Narração', Icon:WaveIcon },
  { key:'edicao', label:'Edição', Icon:Scissors },
  { key:'revisao', label:'Revisão', Icon:CheckCircle },
  { key:'publicado', label:'Publicado', Icon:Rocket },
]

class PipelineBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (this.state.failed) return <div className="orbital-fallback" role="status"><p>Visualização orbital indisponível.</p><ul>{this.props.items.map(item => <li key={item.id}>{item.title}: {item.count} {item.count === 1 ? 'ideia' : 'ideias'}</li>)}</ul></div>
    return this.props.children
  }
}

export default function Dashboard(){
  const kpisRef = useRef(null)
  useGlowCards(kpisRef)
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [channels, setChannels] = useState({ status:'loading', data:[] })
  const [ideas, setIdeas] = useState({ status:'loading', data:[] })

  useEffect(() => {
    const controller = new AbortController()
    const load = (url, set) => fetch(url, { signal:controller.signal })
      .then(r => { if (!r.ok) throw new Error('Falha na consulta'); return r.json() })
      .then(data => { if (!Array.isArray(data)) throw new Error('Resposta inválida'); set({ status:'ready', data }) })
      .catch(error => { if (error.name !== 'AbortError') set({ status:'error', data:[] }) })
    load('/api/channels', setChannels)
    load('/api/ideas', setIdeas)
    return () => controller.abort()
  }, [])

  const summary = summarizeDashboard(channels.data, ideas.data)
  const value = (source, count) => source.status === 'loading' ? '…' : source.status === 'error' ? '—' : count
  const mainChannel = channels.data[0] || null
  const focusIdea = ideas.data.find(i => i.status !== 'publicado') || null
  const currentStage = focusIdea ? PIPELINE.findIndex(s => s.key === focusIdea.status) : -1
  const [greetingText, setGreetingText] = useState('Olá')
  useEffect(() => { setGreetingText(greeting()) }, [])
  const statusLabel = focusIdea ? ({ ideas:'Ideia', roteiro:'Roteiro', narracao:'Narração', edicao:'Edição', revisao:'Revisão', publicado:'Publicado' }[focusIdea.status] || focusIdea.status) : ''
  const displayValue = source => source.status === 'loading' ? 'Carregando…' : source.status === 'error' ? 'Dados indisponíveis' : 'Dados do Idea Board'
  const focusLabel = mainChannel
    ? (focusIdea ? `Produzir “${focusIdea.title}”` : `Criar um vídeo para ${mainChannel.name}`)
    : 'Conectar seu primeiro canal'
  const focusSub = mainChannel
    ? (focusIdea ? 'acompanhe a etapa no pipeline.' : 'canal cadastrado recentemente.')
    : 'nada a produzir por enquanto.'

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="dashboard-v4ref">
        {/* ── HERO ── */}
        <section className="dash-hero2">
          <p className="dash-eyebrow2"><span /> {greetingText}!</p>
          <h1>Seu centro de <span>comando.</span></h1>
          <p className="dash-sub">Gerencie seus canais, ideias e produções em um único lugar.</p>
          <LiquidGlassButton href="/ideias"><I.play /> Nova produção <I.arrow /></LiquidGlassButton>

          <aside className="dash-focus">
            <span className="dash-focus-k">PRÓXIMO PASSO</span>
            <strong>{focusLabel}</strong>
            <span className="dash-focus-sub">{focusSub}</span>
            <Link href={mainChannel ? '/ideias' : '/canais'} className="dash-focus-link">{mainChannel ? 'Abrir ideias' : 'Ver canais'} <I.arrow /></Link>
          </aside>
        </section>

        {/* ── KPIs ── */}
        <section className="dash-kpis2" aria-label="Visão geral" ref={kpisRef}>
          <Metric Icon={Yt} label="Canais Ativos" value={value(channels, summary.activeChannels)} hint={channels.status === 'error' ? 'Dados indisponíveis' : 'Canais cadastrados'} />
          <Metric Icon={Bulb} label="Ideias no Pipeline" value={value(ideas, summary.pipeline)} hint={displayValue(ideas)} />
          <Metric Icon={Film} label="Vídeos em Produção" value="—" hint="Dados indisponíveis" />
          <Metric Icon={I.chart} label="Vídeos Publicados" value="—" hint="Dados indisponíveis" />
        </section>

        {/* ── MEUS CANAIS + ATIVIDADES ── */}
        <div className="dash-grid-main">
          <section className="dash-panel2 dash-channels2">
            <header><h2><Yt /> Meus Canais</h2><Link href="/canais">Ver todos <I.arrow /></Link></header>
            {channels.status === 'loading' && <p className="dash-empty2">Carregando canais…</p>}
            {channels.status === 'error' && <p className="dash-empty2" role="alert">Não foi possível carregar os canais.</p>}
            {channels.status === 'ready' && channels.data.length === 0 && (
              <div className="dash-empty2"><p>Nenhum canal cadastrado ainda.</p><Link href="/canais">Adicionar canal <I.arrow /></Link></div>
            )}
            {channels.status === 'ready' && channels.data.slice(0,3).map(c => (
              <div className="dash-channel2" key={c.id}>
                <span className="dash-chan-av" aria-hidden="true">{c.name?.slice(0,1).toUpperCase()}</span>
                <div className="dash-chan-info"><strong>{c.name}</strong><small>{c.niche || 'Nicho não informado'}</small></div>
                <span className={`dash-badge ${c.status==='ativo' ? 'is-on' : ''}`}>
                  {c.status === 'ativo' ? 'Ativo' : c.status === 'pausado' ? 'Pausado' : 'Planejamento'}
                </span>
                <Link href="/canais" className="dash-chan-more" aria-label={`Abrir ${c.name} em Canais`}><Dots /></Link>
              </div>
            ))}
            <p className="dash-note2">Sem integração de métricas: visualizações e inscritos não são inventados.</p>
          </section>

          <section className="dash-panel2 dash-activity2">
            <header><h2><I.clock /> Atividades Recentes</h2></header>
            <div className="dash-empty2 grow">
              <strong>Sem atividade registrada</strong>
              <p>O sistema ainda não grava o histórico de ações nesta visão.</p>
              <Link href="/ideias">Ver ideias <I.arrow /></Link>
            </div>
          </section>
        </div>

        {/* ── PIPELINE + AGENTES ── */}
        <div className="dash-grid-main">
          <section className="dash-panel2 dash-pipeline2">
            <header><h2><Layers /> Pipeline de Produção</h2><Link href="/ideias">Ver ideias <I.arrow /></Link></header>
            {ideas.status === 'loading' && <p className="dash-empty2">Carregando pipeline…</p>}
            {ideas.status === 'error' && <p className="dash-empty2" role="alert">Não foi possível carregar as ideias.</p>}
            {ideas.status === 'ready' && (
              <>
                {(() => {
                  const items = PIPELINE.map((s, i) => ({
                    id: i + 1,
                    title: s.label,
                    icon: s.Icon,
                    count: summary.stages[s.key] || 0,
                    relatedIds: [i > 0 ? i : null, i < PIPELINE.length - 1 ? i + 2 : null].filter(Boolean),
                    content: `Etapa de ${s.label.toLowerCase()} do pipeline de produção.`,
                  }))
                  return <PipelineBoundary items={items}><RadialOrbitalTimeline items={items} /></PipelineBoundary>
                })()}
                {focusIdea ? (
                  <div className="dash-current">
                    <span className="dash-current-thumb" aria-hidden="true">{focusIdea.title?.slice(0,1).toUpperCase()}</span>
                    <div className="dash-current-info">
                      <strong>{focusIdea.title}</strong>
                      <small>{focusIdea.channel?.name || 'Sem canal vinculado'}</small>
                    </div>
                    <span className="dash-current-pct">{statusLabel}</span>
                    <Link href="/ideias" className="dash-edit-btn"><I.edit /> Ver ideias</Link>
                  </div>
                ) : (
                  <div className="dash-current is-empty">
                    <p>Nenhuma ideia no pipeline.</p>
                    <Link href="/ideias">Ver ideias <I.arrow /></Link>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="dash-panel2 dash-agents2">
            <header><h2><I.niche /> Agentes de IA</h2></header>
            <div className="dash-empty2 grow">
              <strong>Agentes não configurados</strong>
              <p>O painel de agentes ainda não está disponível nesta versão.</p>
            </div>
          </section>
        </div>
      </div>
    </Shell>
  )
}

function Metric({ Icon, label, value, hint }){
  return (
    <GlowCard>
      <span className="dash-metric2-ic"><Icon /></span>
      <div className="dash-metric2-b">
        <span className="dash-metric2-lb">{label}</span>
        <strong>{value}</strong>
        <small>{hint}</small>
      </div>
    </GlowCard>
  )
}
