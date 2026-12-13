'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { I } from './Icons'
import { ChannelVideos, ChannelSchedule, ChannelIdeas, ChannelAnalytics, ChannelSettings } from './ChannelTabs'

const PIPELINE = [['ideas', 'Ideias'], ['script', 'Roteiro'], ['narration', 'Narração'], ['editing', 'Edição'], ['review', 'Revisão'], ['published', 'Publicado']]
const TABS = [
  ['overview', 'Visão geral', I.dash, 'Canal'],
  ['videos', 'Vídeos', I.play, 'Produção'],
  ['shorts', 'Shorts', I.zap, 'Produção'],
  ['ideas', 'Ideias', I.idea, 'Produção'],
  ['schedule', 'Agendamento', I.calendar, 'Publicação'],
  ['analytics', 'Métricas', I.chart, 'Inteligência'],
  ['settings', 'Configurações', I.gear, 'Gestão'],
]
const TAB_GROUPS = TABS.reduce((groups, item) => {
  const last = groups[groups.length - 1]
  if (last && last[0] === item[3]) last[1].push(item)
  else groups.push([item[3], [item]])
  return groups
}, [])
const formatNumber = value => value == null ? '—' : Number(value).toLocaleString('pt-BR')
const formatDate = value => value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : 'Sem prazo'

export function ChannelOverview({ channelId, onClose, onEdit, notify }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('overview')

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    try {
      const response = await fetch(`/api/channels/${channelId}/overview`)
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Não foi possível carregar o canal')
      setData(body)
    } catch (error) {
      notify('Erro', error.message, 'warn')
    } finally {
      setLoading(false)
    }
  }, [channelId, notify])

  useEffect(() => { load() }, [load])

  // Cada troca de aba relê o painel: dados de videos, agenda e ideas mudam por fora desta tela.
  useEffect(() => {
    if (tab !== 'overview') load({ silent: true })
  }, [tab, load])

  // Keep every hook before conditional loading/empty returns so navigation
  // never changes the hook order between loading and loaded renders.
  const tabNavRef = useRef(null)
  const handleTabNavKey = (e) => {
    if (!tabNavRef.current) return
    const tabs = Array.from(tabNavRef.current.querySelectorAll('[role="tab"]'))
    const currentIdx = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true')
    let nextIdx = -1
    switch (e.key) {
      case 'ArrowRight': nextIdx = (currentIdx + 1) % tabs.length; break
      case 'ArrowLeft': nextIdx = (currentIdx - 1 + tabs.length) % tabs.length; break
      case 'Home': nextIdx = 0; break
      case 'End': nextIdx = tabs.length - 1; break
      default: return
    }
    e.preventDefault()
    tabs[nextIdx]?.focus()
  }

  if (loading && !data) return <div className="channel-overview"><div className="channel-loading" role="status" aria-live="polite"><span className="spin" /> Carregando visão do canal…</div></div>
  if (!data) return null
  const { channel, ideas, narrations, ideaCounts, youtube } = data
  const activeIdeas = (ideaCounts.script || 0) + (ideaCounts.narracao || 0) + (ideaCounts.edicao || 0) + (ideaCounts.revisao || 0)

  const coverAlt = youtube?.thumbnail ? `Capa do canal ${channel.name}` : ''
  const coverSmallAlt = youtube?.thumbnail ? `Miniatura do canal ${channel.name}` : ''

  return <div className="channel-overview">
    <div className="channel-overview-head"><button className="btn btn-ghost" onClick={onClose}>← Canais</button><div className="channel-head-main"><div className="channel-cover">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt={coverAlt} /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><h1>{channel.name} <span className={`badge ${channel.status === 'ativo' ? 'lime' : ''}`}>{channel.status === 'ativo' ? 'Ativo' : channel.status === 'pausado' ? 'Pausado' : channel.status === 'planejamento' ? 'Planejamento' : channel.status}</span></h1><p className="sub">Nicho: {channel.niche || 'Sem nicho'} <i /> Status: {channel.status === 'ativo' ? 'ativo' : channel.status === 'pausado' ? 'pausado' : channel.status === 'planejamento' ? 'em planejamento' : channel.status}</p></div></div><div className="channel-head-actions">{channel.platform === 'youtube' && channel.connectionStatus === 'connected' && <span className="badge green"><I.checkCircle /> Google conectado</span>}{channel.platform === 'youtube' && channel.connectionStatus === 'expired' && <span className="badge amber" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><I.alert /> Token expirado — reconecte</span>}{channel.platform === 'youtube' && channel.connectionStatus !== 'connected' && <button className="btn" onClick={() => { window.location.href = `/api/oauth/google/start?returnTo=${encodeURIComponent(`/canais?canal=${channel.id}`)}&channel=${channel.id}` }}><I.google /> {channel.connectionStatus === 'expired' ? 'Reconectar Google' : 'Conectar Google'}</button>}{channel.youtubeUrl && <a className="btn" href={channel.youtubeUrl} target="_blank" rel="noopener noreferrer"><I.external /> Ver no YouTube</a>}<button className="btn" onClick={onEdit}><I.edit /> Editar canal</button><Link className="btn btn-primary" href={`/videos/postar?channelId=${channel.id}`}><I.plus /> Novo vídeo</Link></div></div>
    <nav className="channel-tabs" ref={tabNavRef} role="tablist" aria-label="Seções do canal" onKeyDown={handleTabNavKey}>{TAB_GROUPS.map(([group, items]) => <div key={group} className="channel-tabs-group"><span className="channel-tabs-group-label">{group}</span><div className="channel-tabs-group-row">{items.map(([key, label, Icon]) => <button key={key} role="tab" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} id={`ch-tab-${key}`} aria-controls={`ch-panel-${key}`} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}><Icon /> {label}</button>)}</div></div>)}</nav>
    <div role="tabpanel" id={`ch-panel-${tab}`} aria-labelledby={`ch-tab-${tab}`} tabIndex={0}>
    {tab === 'videos' ? <ChannelVideos channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'shorts' ? <ChannelVideos channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} shortsOnly />
      : tab === 'schedule' ? <ChannelSchedule channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'ideas' ? <ChannelIdeas channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'analytics' ? <ChannelAnalytics channel={channel} data={data} notify={notify} />
      : tab === 'settings' ? <ChannelSettings channel={channel} notify={notify} onChanged={() => load({ silent: true })} />
      : <div className="channel-columns">
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2>Canal</h2><button className="icon-btn" onClick={onEdit} aria-label="Editar canal"><I.edit /></button></div><div className="channel-profile"><div className="channel-cover small">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt={coverSmallAlt} /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><b>{channel.name}</b><span>Canal do YouTube</span></div></div><dl className="channel-details"><div><dt>Categoria / Nicho</dt><dd>{channel.niche || '—'}</dd></div><div><dt>Idioma</dt><dd>{channel.language}</dd></div><div><dt>URL do YouTube</dt><dd>{channel.youtubeUrl || 'Não configurado'}</dd></div><div><dt>Descrição</dt><dd>{channel.description || 'Sem descrição'}</dd></div></dl><div className="mini-stats"><div><b>{youtube ? formatNumber(youtube.videos) : '—'}</b><span>Vídeos publicados</span></div><div><b>{activeIdeas}</b><span>Em produção</span></div><div><b>{ideas.length}</b><span>Ideias locais</span></div></div></section></div>
      <div className="channel-column channel-column-wide"><section className="card channel-card"><div className="section-title"><h2>Produção</h2><Link href={`/ideas?channelId=${channel.id}`}>Ver todas as ideias</Link></div><div className="pipeline">{PIPELINE.map(([key, label]) => <div className="pipeline-row" key={key}><span className="pipeline-dot" /><b>{label}</b><span className="pipeline-count">{ideaCounts[key] || 0}</span></div>)}</div></section><section className="card channel-card"><div className="section-title"><h2>Atalhos de produção</h2><span className="badge">do roteiro ao upload</span></div><div className="quick-actions"><Link className="btn" href={`/ideas?channelId=${channel.id}`}><I.idea /> Nova ideia</Link><Link className="btn" href="/edicao-video"><I.film /> Editor de vídeo</Link><Link className="btn" href="/text-to-speech"><I.wave /> Narração</Link><Link className="btn btn-primary" href={`/videos/postar?channelId=${channel.id}`}><I.upload /> Enviar vídeo</Link></div><p className="data-note">Cada etapa tem sua própria tela; a ideia segue o fluxo até a publicação.</p></section></div>
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2>Agendamento</h2><Link className="btn" href={`/videos/agendar?channelId=${channel.id}`}><I.plus /> Agendar vídeo</Link></div>{(data.upcoming || []).length ? <ul className="ops-ch-mini">{(data.upcoming || []).slice(0, 4).map(pub => <li key={pub.id}><I.clock /><div><b>{pub.video?.title || 'Vídeo'}</b><span>{formatDate(pub.scheduledAt)} · {new Date(pub.scheduledAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></div></li>)}</ul> : <div className="calendar-empty"><I.calendar /><b>Nenhum vídeo agendado</b><span>Escolha um vídeo e defina data e hora.</span></div>}<button className="btn btn-ghost ops-ch-inline-link" onClick={() => setTab('schedule')}>Ver agenda completa →</button></section><section className="card channel-card"><div className="section-title"><h2>Métricas <small>(YouTube conectado)</small></h2></div><div className="analytics-grid"><div><b>{youtube ? formatNumber(youtube.views) : '—'}</b><span>Visualizações</span></div><div><b>{youtube ? formatNumber(youtube.subscribers) : '—'}</b><span>Inscritos</span></div><div><b>{formatNumber(narrations.length)}</b><span>Narrações</span></div><div><b>{formatNumber(ideaCounts.publicado || 0)}</b><span>Publicados</span></div></div>{!youtube && <p className="data-note">Conecte o canal ao Google para liberar métricas e publicação real.</p>}</section></div>
    </div>}
    </div>
  </div>
}
