'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { I } from './Icons'

const PIPELINE = [['ideas', 'Ideias'], ['roteiro', 'Roteiro'], ['narracao', 'Narração'], ['edicao', 'Edição'], ['revisao', 'Revisão'], ['publicado', 'Publicado']]
const formatNumber = value => value == null ? '—' : Number(value).toLocaleString('pt-BR')
const formatDate = value => value ? new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : 'Sem prazo'

export function ChannelOverview({ channelId, onClose, onEdit, notify }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('overview')

  useEffect(() => {
    let alive = true
    setLoading(true)
    fetch(`/api/channels/${channelId}/overview`).then(async response => {
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Erro ao carregar canal')
      if (alive) setData(body)
    }).catch(error => alive && notify('Erro', error.message, 'warn')).finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [channelId])

  if (loading) return <div className="channel-overview"><div className="channel-loading"><span className="spin" /> Carregando painel…</div></div>
  if (!data) return null
  const { channel, ideas, narrations, ideaCounts, youtube } = data
  const activeIdeas = (ideaCounts.roteiro || 0) + (ideaCounts.narracao || 0) + (ideaCounts.edicao || 0) + (ideaCounts.revisao || 0)
  const tabs = [['overview', 'Visão geral', I.dash], ['videos', 'Vídeos', I.play], ['schedule', 'Agendamento', I.calendar], ['ideas', 'Ideias', I.idea], ['analytics', 'Analytics', I.chart], ['settings', 'Configurações', I.gear]]
  const action = message => notify('Indisponível', message, 'warn')

  return <div className="channel-overview">
    <div className="channel-overview-head"><button className="btn btn-ghost" onClick={onClose}>← Canais</button><div className="channel-head-main"><div className="channel-cover">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt="" /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><h1>{channel.name} <span className={`badge ${channel.status === 'ativo' ? 'lime' : ''}`}>{channel.status}</span></h1><p className="sub">Nicho: {channel.niche || 'Sem nicho'} <i /> Status: {channel.status}</p></div></div><div className="channel-head-actions">{channel.youtubeUrl && <a className="btn" href={channel.youtubeUrl} target="_blank" rel="noopener noreferrer"><I.arrow /> Ver no YouTube</a>}<button className="btn" onClick={onEdit}><I.edit /> Editar canal</button><button className="btn btn-primary" onClick={() => action('Upload e publicação precisam de integração com YouTube.')}><I.plus /> Novo vídeo</button></div></div>
    <nav className="channel-tabs" aria-label="Seções do canal">{tabs.map(([key, label, Icon]) => <button key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}><Icon /> {label}</button>)}</nav>
    {tab !== 'overview' ? <div className="channel-tab-placeholder"><h2>{tabs.find(x => x[0] === tab)?.[1]}</h2><p>Seção preparada para integração. Dados existentes continuam disponíveis em Ideias e Text to Speech.</p>{tab === 'ideas' && <Link className="btn btn-primary" href={`/ideias?channelId=${channel.id}`}>Abrir ideias do canal</Link>}</div> : <div className="channel-columns">
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2>Visão geral do canal</h2><button className="icon-btn" onClick={onEdit} aria-label="Editar canal"><I.edit /></button></div><div className="channel-profile"><div className="channel-cover small">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt="" /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><b>{channel.name}</b><span>Canal no YouTube</span></div></div><dl className="channel-details"><div><dt>Nicho / Categoria</dt><dd>{channel.niche || '—'}</dd></div><div><dt>Idioma</dt><dd>{channel.language}</dd></div><div><dt>URL do YouTube</dt><dd>{channel.youtubeUrl || 'Não configurada'}</dd></div><div><dt>Descrição</dt><dd>{channel.description || 'Sem descrição'}</dd></div></dl><div className="mini-stats"><div><b>{youtube ? formatNumber(youtube.videos) : '—'}</b><span>Vídeos publicados</span></div><div><b>{activeIdeas}</b><span>Em produção</span></div><div><b>{ideas.length}</b><span>Ideias locais</span></div></div></section><section className="card channel-card"><div className="section-title"><h2>Analytics <small>(dados conectados)</small></h2></div><div className="analytics-grid"><div><b>{youtube ? formatNumber(youtube.views) : '—'}</b><span>Visualizações</span></div><div><b>{youtube ? formatNumber(youtube.subscribers) : '—'}</b><span>Inscritos</span></div><div><b>{formatNumber(narrations.length)}</b><span>Narrações</span></div><div><b>{formatNumber(ideaCounts.publicado || 0)}</b><span>Publicados</span></div></div>{!youtube && <p className="data-note">Conecte `youtubeId` e `YOUTUBE_API_KEY` para métricas reais.</p>}</section><section className="card channel-card"><div className="section-title"><h2>Ações rápidas</h2></div><div className="quick-actions"><button className="btn" onClick={onEdit}><I.edit /> Editar canal</button><button className="btn" onClick={() => action('Upload ainda não conectado.')}><I.play /> Novo vídeo</button><Link className="btn" href={`/ideias?channelId=${channel.id}`}><I.idea /> Ideias do canal</Link><Link className="btn" href="/text-to-speech"><I.wave /> Criar narração</Link></div></section></div>
      <div className="channel-column channel-column-wide"><section className="card channel-card"><div className="section-title"><h2>Postar vídeo</h2><span className="badge">Rascunho</span></div><div className="video-draft"><div className="upload-box"><I.video /><b>Thumbnail do vídeo</b><span>JPG ou PNG (até 10 MB)</span></div><div className="draft-fields"><button className="btn" onClick={() => action('Upload de vídeo ainda não conectado.')}><I.upload /> Upload do vídeo</button><label>Título do vídeo *<input className="input" placeholder="Digite o título do vídeo…" /></label><label>Descrição<textarea className="input" rows="3" placeholder="Digite a descrição do vídeo…" /></label><div className="draft-row"><button className="btn" onClick={() => action('Rascunhos ainda não persistem.')} >Salvar rascunho</button><button className="btn btn-primary" onClick={() => action('Publicação exige integração com YouTube.')}>Publicar vídeo</button></div></div></div></section><section className="card channel-card"><div className="section-title"><h2>Conteúdo / Pipeline</h2><Link href={`/ideias?channelId=${channel.id}`}>Ver todos →</Link></div><div className="pipeline">{PIPELINE.map(([key, label]) => <div className="pipeline-row" key={key}><span className="pipeline-dot" /><b>{label}</b><span className="pipeline-count">{ideaCounts[key] || 0}</span></div>)}</div></section></div>
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2><I.calendar /> Sistema de agendamento</h2><button className="btn" onClick={() => action('Agendamento ainda não conectado.')}><I.plus /> Agendar vídeo</button></div><div className="calendar-empty"><I.calendar /><b>Agenda pronta para conectar</b><span>Nenhum vídeo agendado localmente.</span></div></section><section className="card channel-card"><div className="section-title"><h2>Próximas publicações</h2></div><div className="empty">Nenhuma publicação agendada.</div></section></div>
    </div>}
  </div>
}
