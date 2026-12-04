'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { I } from './Icons'
import { ChannelVideos, ChannelSchedule, ChannelIdeas, ChannelAnalytics, ChannelSettings } from './ChannelTabs'

const PIPELINE = [['ideas', 'Ideias'], ['roteiro', 'Roteiro'], ['narracao', 'Narração'], ['edicao', 'Edição'], ['revisao', 'Revisão'], ['publicado', 'Publicado']]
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
      if (!response.ok) throw new Error(body.error || 'Erro ao carregar canal')
      setData(body)
    } catch (error) {
      notify('Erro', error.message, 'warn')
    } finally {
      setLoading(false)
    }
  }, [channelId, notify])

  useEffect(() => { load() }, [load])

  // Cada troca de aba relê o painel: dados de vídeos, agenda e ideias mudam por fora desta tela.
  useEffect(() => {
    if (tab !== 'overview') load({ silent: true })
  }, [tab, load])

  if (loading && !data) return <div className="channel-overview"><div className="channel-loading" role="status" aria-live="polite"><span className="spin" /> Carregando painel…</div></div>
  if (!data) return null
  const { channel, ideas, narrations, ideaCounts, youtube } = data
  const activeIdeas = (ideaCounts.roteiro || 0) + (ideaCounts.narracao || 0) + (ideaCounts.edicao || 0) + (ideaCounts.revisao || 0)
  const tabs = [['overview', 'Visão geral', I.dash], ['videos', 'Vídeos', I.play], ['schedule', 'Agendamento', I.calendar], ['ideas', 'Ideias', I.idea], ['analytics', 'Analytics', I.chart], ['settings', 'Configurações', I.gear]]

  const coverAlt = youtube?.thumbnail ? `Capa do canal ${channel.name}` : ''
  const coverSmallAlt = youtube?.thumbnail ? `Miniatura do canal ${channel.name}` : ''

  return <div className="channel-overview">
    <div className="channel-overview-head"><button className="btn btn-ghost" onClick={onClose}>← Canais</button><div className="channel-head-main"><div className="channel-cover">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt={coverAlt} /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><h1>{channel.name} <span className={`badge ${channel.status === 'ativo' ? 'lime' : ''}`}>{channel.status}</span></h1><p className="sub">Nicho: {channel.niche || 'Sem nicho'} <i /> Status: {channel.status}</p></div></div><div className="channel-head-actions">{channel.platform === 'youtube' && channel.connectionStatus === 'connected' && <span className="badge green"><I.checkCircle /> Google conectado</span>}{channel.platform === 'youtube' && channel.connectionStatus !== 'connected' && <button className="btn" onClick={() => { window.location.href = `/api/oauth/google/start?returnTo=${encodeURIComponent(`/canais?canal=${channel.id}`)}&channel=${channel.id}` }}><I.google /> Conectar Google</button>}{channel.youtubeUrl && <a className="btn" href={channel.youtubeUrl} target="_blank" rel="noopener noreferrer"><I.arrow /> Ver no YouTube</a>}<button className="btn" onClick={onEdit}><I.edit /> Editar canal</button><Link className="btn btn-primary" href={`/videos/postar?channelId=${channel.id}`}><I.plus /> Novo vídeo</Link></div></div>
    <nav className="channel-tabs" aria-label="Seções do canal">{tabs.map(([key, label, Icon]) => <button key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}><Icon /> {label}</button>)}</nav>
    {tab === 'videos' ? <ChannelVideos channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'schedule' ? <ChannelSchedule channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'ideas' ? <ChannelIdeas channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'analytics' ? <ChannelAnalytics channel={channel} data={data} notify={notify} />
      : tab === 'settings' ? <ChannelSettings channel={channel} notify={notify} onChanged={() => load({ silent: true })} />
      : <div className="channel-columns">
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2>Visão geral do canal</h2><button className="icon-btn" onClick={onEdit} aria-label="Editar canal"><I.edit /></button></div><div className="channel-profile"><div className="channel-cover small">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt={coverSmallAlt} /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><b>{channel.name}</b><span>Canal no YouTube</span></div></div><dl className="channel-details"><div><dt>Nicho / Categoria</dt><dd>{channel.niche || '—'}</dd></div><div><dt>Idioma</dt><dd>{channel.language}</dd></div><div><dt>URL do YouTube</dt><dd>{channel.youtubeUrl || 'Não configurada'}</dd></div><div><dt>Descrição</dt><dd>{channel.description || 'Sem descrição'}</dd></div></dl><div className="mini-stats"><div><b>{youtube ? formatNumber(youtube.videos) : '—'}</b><span>Vídeos publicados</span></div><div><b>{activeIdeas}</b><span>Em produção</span></div><div><b>{ideas.length}</b><span>Ideias locais</span></div></div></section><section className="card channel-card"><div className="section-title"><h2>Analytics <small>(dados conectados)</small></h2></div><div className="analytics-grid"><div><b>{youtube ? formatNumber(youtube.views) : '—'}</b><span>Visualizações</span></div><div><b>{youtube ? formatNumber(youtube.subscribers) : '—'}</b><span>Inscritos</span></div><div><b>{formatNumber(narrations.length)}</b><span>Narrações</span></div><div><b>{formatNumber(ideaCounts.publicado || 0)}</b><span>Publicados</span></div></div>{!youtube && <p className="data-note">Conecte o canal com o Google para liberar métricas e publicação reais.</p>}</section><section className="card channel-card"><div className="section-title"><h2>Ações rápidas</h2></div><div className="quick-actions"><button className="btn" onClick={onEdit}><I.edit /> Editar canal</button><Link className="btn" href={`/videos/postar?channelId=${channel.id}`}><I.play /> Novo vídeo</Link><Link className="btn" href={`/ideias?channelId=${channel.id}`}><I.idea /> Ideias do canal</Link><Link className="btn" href="/text-to-speech"><I.wave /> Criar narração</Link></div></section></div>
      <div className="channel-column channel-column-wide"><section className="card channel-card"><div className="section-title"><h2>Postar vídeo</h2><span className="badge">Rascunho</span></div><div className="video-draft"><div className="upload-box"><I.video /><b>Thumbnail do vídeo</b><span>JPG ou PNG (até 10 MB)</span></div><div className="draft-fields"><Link className="btn" href={`/videos/postar?channelId=${channel.id}`}><I.upload /> Upload do vídeo</Link><label>Título do vídeo *<input className="input" placeholder="Digite o título do vídeo…" /></label><label>Descrição<textarea className="input" rows="3" placeholder="Digite a descrição do vídeo…" /></label><div className="draft-row"><Link className="btn" href={`/videos/postar?channelId=${channel.id}`}>Salvar rascunho</Link><Link className="btn btn-primary" href={`/videos/agendar?channelId=${channel.id}`}>Publicar vídeo</Link></div></div></div></section><section className="card channel-card"><div className="section-title"><h2>Conteúdo / Pipeline</h2><Link href={`/ideias?channelId=${channel.id}`}>Ver todos →</Link></div><div className="pipeline">{PIPELINE.map(([key, label]) => <div className="pipeline-row" key={key}><span className="pipeline-dot" /><b>{label}</b><span className="pipeline-count">{ideaCounts[key] || 0}</span></div>)}</div></section></div>
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2><I.calendar /> Sistema de agendamento</h2><Link className="btn" href={`/videos/agendar?channelId=${channel.id}`}><I.plus /> Agendar vídeo</Link></div>{(data.upcoming || []).length ? <ul className="ops-ch-mini">{(data.upcoming || []).slice(0, 4).map(pub => <li key={pub.id}><I.clock /><div><b>{pub.video?.title || 'Vídeo'}</b><span>{formatDate(pub.scheduledAt)} · {new Date(pub.scheduledAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></div></li>)}</ul> : <div className="calendar-empty"><I.calendar /><b>Nenhum vídeo agendado</b><span>Escolha um vídeo e defina data e horário.</span></div>}<button className="btn btn-ghost ops-ch-inline-link" onClick={() => setTab('schedule')}>Ver agenda completa →</button></section><section className="card channel-card"><div className="section-title"><h2>Próximas publicações</h2><Link href={`/videos/agendar?channelId=${channel.id}`}>Agendar →</Link></div>{(data.publications || []).filter(x => x.status === 'scheduled').length ? <ul className="ops-ch-mini">{(data.publications || []).filter(x => x.status === 'scheduled').slice(0, 3).map(pub => <li key={pub.id}><I.send /><div><b>{pub.video?.title || 'Vídeo'}</b><span>{formatDate(pub.scheduledAt)}</span></div></li>)}</ul> : <div className="empty">Nada na fila. <button className="btn btn-ghost ops-ch-inline-link" onClick={() => setTab('schedule')}>Abrir agendamento</button></div>}</section></div>
    </div>}
  </div>
}
