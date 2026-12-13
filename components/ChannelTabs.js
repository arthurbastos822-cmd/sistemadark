'use client'

// Abas do canal (Videos, Schedule, Ideas, Analytics, Settings).
// Todas leem e escrevem pelas APIs existentes do project — nenhuma rota nova.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { I } from './Icons'
import {
  StatusBadge, EmptyState, ErrorState, SectionCard, Modal, Segmented,
} from './system'
import { VISIBILITIES, VIDEO_CATEGORIES } from '../lib/constants'
import { LineChart } from './charts'
import '../app/channel-tabs.css'
import { apiGet, apiPost, apiPut, apiDelete, formatError } from '../lib/client'
import {
  formatNumber, formatDateTime, formatBytes, formatDuration, relativeTime,
} from '../lib/format'

const PERIODS = [['7d', '7 dias'], ['30d', '30 dias'], ['90d', '90 dias'], ['365d', '12 meses']]
const toOpts = pairs => pairs.map(([id, label]) => ({ id, label }))
const SOURCE_LABEL = { upload: 'Upload', youtube: 'YouTube', demo: 'Demo', project: 'Editor de vídeo' }

function FileStatus({ video }) {
  const have = []
  if (video.fileUrl || video.filePath) have.push(`Arquivo · ${video.format ? video.format.toUpperCase() : 'vídeo'}${video.sizeBytes ? ` · ${formatBytes(video.sizeBytes)}` : ''}`)
  if (video.thumbnailUrl) have.push('Capa')
  if (video.title) have.push('Título')
  return <span className="ops-ch-file">{have.length ? have.join(' · ') : 'Sem arquivo'}</span>
}

/* ------------------------------------------------------------------ Videos */

const PROJECT_STATUS = { draft: 'Briefing', analyzing: 'Analisando', generating: 'Gerando', done: 'Pronto', failed: 'Falhou', cancelled: 'Cancelado' }

export function ChannelVideos({ channel, data, notify, onChanged, shortsOnly = false }) {
  const [busy, setBusy] = useState('')
  const [projects, setProjects] = useState([])
  const allVideos = data.videos || []
  const videos = shortsOnly ? allVideos.filter(video => video.contentType === 'short') : allVideos

  useEffect(() => {
    let alive = true
    apiGet(`/api/video-projects?channelId=${channel.id}`)
      .then(list => { if (alive) setProjects((Array.isArray(list) ? list : list?.projects || []).filter(p => p.status !== 'done' && p.status !== 'cancelled').slice(0, 4)) })
      .catch(() => {})
    return () => { alive = false }
  }, [channel.id, data])

  const act = async (id, label, fn) => {
    setBusy(id + label)
    try { await fn(); await onChanged() }
    catch (error) { notify('Falha na ação', formatError(error), 'err') }
    finally { setBusy('') }
  }

  const remove = video => {
    if (!window.confirm(`Excluir “${video.title}”? Esta ação não pode ser desfeita.`)) return
    act(video.id, 'del', () => apiDelete(`/api/videos/${video.id}`).then(() => notify('Vídeo excluído', video.title, 'ok')))
  }

  if (!videos.length) {
    return <div className="ops-ch-panel">
      <EmptyState
        icon={I.play}
        title={shortsOnly ? 'Nenhum Short neste canal' : 'Nenhum vídeo neste canal'}
        description={shortsOnly ? 'Shorts privados e publicados aparecem aqui quando enviados como Short.' : 'Envie um vídeo para criar um registro e depois agende sua publicação. O editor de vídeo também cria projetos que viram vídeos ao terminar.'}
        action={<div className="ops-ch-empty-actions">
          <Link className="btn btn-primary" href={`/videos/postar?channelId=${channel.id}`}><I.upload /> Enviar vídeo</Link>
          <Link className="btn" href={`/edicao-video?channelId=${channel.id}`}><I.film /> Abrir editor</Link>
        </div>}
      />
    </div>
  }

  return <div className="ops-ch-panel">
    {projects.length ? <SectionCard title="Projetos em produção" icon={I.film} actions={<Link href={`/edicao-video?channelId=${channel.id}`}>Abrir editor →</Link>}>
      <ul className="ops-ch-mini">{projects.map(project => <li key={project.id}>
        <I.clock /><div><b>{project.title || project.idea?.title || 'Projeto sem título'}</b><span>{PROJECT_STATUS[project.status] || project.status}</span></div>
      </li>)}</ul>
    </SectionCard> : null}
    <div className="ops-ch-toolbar">
      <span className="ops-ch-count">{videos.length} {shortsOnly ? (videos.length === 1 ? 'Short' : 'Shorts') : (videos.length === 1 ? 'vídeo' : 'vídeos')} neste canal</span>
      <Link className="btn btn-primary" href={`/videos/postar?channelId=${channel.id}`}><I.upload /> Enviar vídeo</Link>
    </div>
    <ul className="ops-ch-videos">
      {videos.map(video => {
        const next = video.publications?.[0]
        return <li key={video.id} className="ops-ch-video">
          <div className="ops-ch-thumb">
            {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" /> : <I.play />}
          </div>
          <div className="ops-ch-video-main">
            <b>{video.title}</b>
            <div className="ops-ch-video-meta">
              <StatusBadge status={video.status} />
              {video.contentType === 'short' ? <span className="badge">Short</span> : null}
              {video.visibility === 'private' ? <span className="badge amber">Privado</span> : null}
              <span>{SOURCE_LABEL[video.source] || video.source}</span>
              {video.durationMs ? <span>{formatDuration(video.durationMs)}</span> : null}
              {video.createdAt ? <span>{relativeTime(video.createdAt)}</span> : null}
            </div>
          </div>
          <FileStatus video={video} />
          <div className="ops-ch-video-actions">
            {video.status === 'scheduled' && next ? <span className="ops-ch-next"><I.clock /> {formatDateTime(next.scheduledAt)}</span> : null}
            {video.status === 'draft' || video.status === 'failed' ? <a className="btn" href={`/videos/agendar?videoId=${video.id}`}><I.calendar /> Agendar</a> : null}
            {video.externalId ? <a className="btn btn-ghost" href={`https://www.youtube.com/watch?v=${video.externalId}`} target="_blank" rel="noopener noreferrer"><I.external /> YouTube</a> : null}
            <button className="icon-btn" onClick={() => remove(video)} disabled={busy === video.id + 'del'} aria-label={`Excluir ${video.title}`}>
              {busy === video.id + 'del' ? <span className="spin" /> : <I.trash />}
            </button>
          </div>
        </li>
      })}
    </ul>
  </div>
}

/* ------------------------------------------------------------- Schedule */

function startOfDay(date) { const d = new Date(date); d.setHours(0, 0, 0, 0); return d }
function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d }
function startOfWeek(date) { const d = startOfDay(date); return addDays(d, -((d.getDay() + 6) % 7)) }
function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate() }
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

export function ChannelSchedule({ channel, data, notify, onChanged }) {
  const [view, setView] = useState('upcoming')
  const [cursor, setCursor] = useState(() => startOfDay(new Date()))
  const [busy, setBusy] = useState('')
  const publications = data.publications || []
  const now = Date.now()

  const upcoming = publications
    .filter(p => p.status === 'scheduled' && p.scheduledAt && new Date(p.scheduledAt).getTime() >= now)
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
  const history = publications
    .filter(p => p.status !== 'scheduled')
    .sort((a, b) => new Date(b.updatedAt || b.scheduledAt || 0) - new Date(a.updatedAt || a.scheduledAt || 0))

  const cancel = pub => {
    if (!window.confirm(`Cancelar o agendamento de “${pub.video?.title || 'vídeo'}”?`)) return
    setBusy(pub.id)
    apiPut(`/api/publications/${pub.id}`, { action: 'cancel' })
      .then(() => { notify('Agendamento cancelado', pub.video?.title || 'O vídeo saiu da fila.', 'ok'); return onChanged() })
      .catch(error => notify('Não foi possível cancelar', formatError(error), 'err'))
      .finally(() => setBusy(''))
  }

  const publishNow = pub => {
    if (!window.confirm(`Publicar “${pub.video?.title || 'vídeo'}” agora?`)) return
    setBusy(pub.id)
    apiPost('/api/publications', { videoId: pub.videoId, channelId: channel.id, publishNow: true, allowSimulation: true })
      .then(result => { notify('Publicação concluída', result?.message || 'O vídeo foi publicado.', 'ok'); return onChanged() })
      .catch(error => notify('Não foi possível publicar', formatError(error), 'err'))
      .finally(() => setBusy(''))
  }

  const monthCells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1)
    const from = startOfWeek(first)
    return Array.from({ length: 42 }, (_, i) => addDays(from, i))
  }, [cursor])

  const byDay = useMemo(() => {
    const map = new Map()
    for (const pub of publications) {
      if (!pub.scheduledAt) continue
      const key = startOfDay(new Date(pub.scheduledAt)).toDateString()
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(pub)
    }
    return map
  }, [publications])

  const monthLabel = cursor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  const calendar = view === 'month'
    ? <div className="ops-cal-month">
      <div className="ops-cal-grid" role="grid" aria-label={`Agenda de ${monthLabel}`}>
        {WEEKDAYS.map(day => <div key={day} className="ops-cal-dow" role="columnheader">{day}</div>)}
        {monthCells.map(cell => {
          const items = byDay.get(cell.toDateString()) || []
          const outside = cell.getMonth() !== cursor.getMonth()
          return <div key={cell.toISOString()} className={`ops-cal-cell${outside ? ' is-outside' : ''}${sameDay(cell, new Date()) ? ' is-today' : ''}`} role="gridcell">
            <span className="ops-cal-num">{cell.getDate()}</span>
            {items.slice(0, 3).map(pub => (
              <span key={pub.id} className={`ops-cal-chip is-${pub.status}`} title={pub.video?.title}>
                {new Date(pub.scheduledAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} {pub.video?.title || 'Vídeo'}
              </span>
            ))}
            {items.length > 3 ? <span className="ops-cal-more">+{items.length - 3}</span> : null}
          </div>
        })}
      </div>
    </div>
    : <div className="ops-cal-week">
      <div className="ops-cal-grid is-week">
        {WEEKDAYS.map((day, index) => {
          const cell = addDays(startOfWeek(cursor), index)
          const items = byDay.get(cell.toDateString()) || []
          return <div key={day} className={`ops-cal-cell is-tall${sameDay(cell, new Date()) ? ' is-today' : ''}`}>
            <span className="ops-cal-num">{day} {cell.getDate()}</span>
            {items.filter(p => p.status === 'scheduled').map(pub => (
              <span key={pub.id} className="ops-cal-chip is-scheduled" title={pub.video?.title}>
                {new Date(pub.scheduledAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} {pub.video?.title || 'Vídeo'}
              </span>
            ))}
            {!items.filter(p => p.status === 'scheduled').length ? <span className="ops-cal-blank">Livre</span> : null}
          </div>
        })}
      </div>
    </div>

  return <div className="ops-ch-panel">
    <div className="ops-ch-toolbar">
      <Segmented value={view} onChange={setView} ariaLabel="Modo de visualização da agenda" options={toOpts([
        ['upcoming', 'Próximos'], ['month', 'Mês'], ['week', 'Semana'], ['history', 'Histórico'],
      ])} />
      <div className="ops-ch-toolbar-right">
        {view === 'month' || view === 'week' ? <div className="ops-cal-nav">
          <button className="icon-btn" onClick={() => setCursor(view === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1) : addDays(cursor, -7))} aria-label="Período anterior"><I.chevronLeft /></button>
          <b>{view === 'month' ? monthLabel : `${startOfWeek(cursor).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })} — ${addDays(startOfWeek(cursor), 6).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}`}</b>
          <button className="icon-btn" onClick={() => setCursor(view === 'month' ? new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1) : addDays(cursor, 7))} aria-label="Próximo período"><I.chevronRight /></button>
          <button className="btn btn-ghost" onClick={() => setCursor(startOfDay(new Date()))}>Hoje</button>
        </div> : null}
        <Link className="btn btn-primary" href={`/videos/agendar?channelId=${channel.id}`}><I.plus /> Agendar vídeo</Link>
      </div>
    </div>

    {view === 'upcoming' ? (
      upcoming.length ? <ul className="ops-ch-pubs">
        {upcoming.map(pub => <li key={pub.id}>
          <div className="ops-ch-pub-when">
            <b>{new Date(pub.scheduledAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</b>
            <span>{new Date(pub.scheduledAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <div className="ops-ch-pub-main">
            <b>{pub.video?.title || 'Vídeo removido'}</b>
            <span>Fuso {pub.timezone} · {pub.platform}</span>
          </div>
          {pub.error ? <span className="ops-ch-pub-error">{pub.error}</span> : null}
          <div className="ops-ch-video-actions">
            <button className="btn" onClick={() => publishNow(pub)} disabled={busy === pub.id}>{busy === pub.id ? <span className="spin" /> : <I.send />} Publicar agora</button>
            <button className="btn btn-ghost" onClick={() => cancel(pub)} disabled={busy === pub.id}>Cancelar</button>
          </div>
        </li>)}
      </ul> : <EmptyState icon={I.calendar} title="Nenhum vídeo agendado" description="Escolha um vídeo, defina data e hora, e a publicação entra na fila do canal." action={<Link className="btn btn-primary" href={`/videos/agendar?channelId=${channel.id}`}><I.plus /> Agendar vídeo</Link>} />
    ) : view === 'history' ? (
      history.length ? <ul className="ops-ch-pubs">
        {history.map(pub => <li key={pub.id}>
          <div className="ops-ch-pub-when"><b>{pub.publishedAt || pub.scheduledAt ? new Date(pub.publishedAt || pub.scheduledAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—'}</b><StatusBadge status={pub.status} /></div>
          <div className="ops-ch-pub-main"><b>{pub.video?.title || 'Vídeo removido'}</b><span>{pub.publishedAt ? `Publicado ${relativeTime(pub.publishedAt)}` : `Atualizado ${relativeTime(pub.updatedAt)}`}</span></div>
          {pub.error ? <span className="ops-ch-pub-error">{pub.error}</span> : null}
        </li>)}
      </ul> : <EmptyState icon={I.clock} title="Nenhum histórico de publicação" description="Publicações concluídas, simuladas ou canceladas aparecem aqui." />
    ) : calendar}
  </div>
}

/* ------------------------------------------------------------------ Ideas */

const IDEA_STAGES = [['ideas', 'Ideias'], ['script', 'Roteiro'], ['narracao', 'Narração'], ['edicao', 'Edição'], ['revisao', 'Revisão'], ['publicado', 'Publicado']]
const PRIORITIES = { alta: 'Alta', media: 'Média', baixa: 'Baixa' }

export function ChannelIdeas({ channel, data, notify, onChanged }) {
  const [stage, setStage] = useState('ideas')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', priority: 'media' })
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState('')
  const ideas = data.ideas || []
  const counts = data.ideaCounts || {}
  const list = ideas.filter(idea => idea.status === stage)

  const create = async () => {
    if (!form.title.trim()) return notify('Título obrigatório', 'Descreva a ideia em uma frase.', 'warn')
    setSaving(true)
    try {
      await apiPost('/api/ideas', { ...form, title: form.title.trim(), channelId: channel.id })
      notify('Ideia criada', form.title.trim(), 'ok')
      setForm({ title: '', description: '', priority: 'media' })
      setOpen(false)
      await onChanged()
    } catch (error) { notify('Não foi possível criar', formatError(error), 'err') }
    finally { setSaving(false) }
  }

  const remove = (idea) => {
    if (!confirm(`Excluir a ideia "${idea.title}"?`)) return
    setBusy(idea.id)
    apiDelete(`/api/ideas/${idea.id}`)
      .then(() => { notify('Ideia excluída', idea.title, 'ok'); return onChanged() })
      .catch(error => notify('Não foi possível excluir', formatError(error), 'err'))
      .finally(() => setBusy(''))
  }

  const move = (idea, status) => {
    setBusy(idea.id)
    apiPut(`/api/ideas/${idea.id}`, { status })
      .then(() => onChanged())
      .catch(error => notify('Não foi possível mover', formatError(error), 'err'))
      .finally(() => setBusy(''))
  }

  const openEditor = idea => {
    setBusy(idea.id)
    apiPut(`/api/ideas/${idea.id}`, { status: idea.status === 'ideas' ? 'script' : idea.status })
      .then(() => { window.location.href = `/edicao-video?idea=${idea.id}&channelId=${channel.id}` })
      .catch(error => { notify('Não foi possível abrir o editor', formatError(error), 'err'); setBusy('') })
  }

  // ARIA tabs keyboard: ArrowLeft/Right move focus, Home/End jump
  const ideasTablistRef = useRef(null)
  const handleIdeasTabKey = (e) => {
    if (!ideasTablistRef.current) return
    const tabs = Array.from(ideasTablistRef.current.querySelectorAll('[role="tab"]'))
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

  return <div className="ops-ch-panel">
    <div className="ops-ch-toolbar">
      <div className="ops-ch-tabs" ref={ideasTablistRef} role="tablist" aria-label="Etapas das ideias" onKeyDown={handleIdeasTabKey}>
        {IDEA_STAGES.map(([key, label]) => <button key={key} role="tab" aria-selected={stage === key} tabIndex={stage === key ? 0 : -1} id={`ideas-tab-${key}`} aria-controls={`ideas-panel-${key}`} className={stage === key ? 'on' : ''} onClick={() => setStage(key)}>
          {label}<em>{counts[key] || 0}</em>
        </button>)}
      </div>
      <div className="ops-ch-toolbar-right">
        <button className="btn btn-primary" onClick={() => setOpen(true)}><I.plus /> Nova ideia</button>
      </div>
    </div>

    <div role="tabpanel" id={`ideas-panel-${stage}`} aria-labelledby={`ideas-tab-${stage}`} tabIndex={0}>
    {list.length ? <ul className="ops-ch-ideas">
      {list.map(idea => <li key={idea.id} className="ops-ch-idea">
        <div className="ops-ch-idea-main">
          <b>{idea.title}</b>
          {idea.description ? <p>{idea.description}</p> : null}
          <div className="ops-ch-video-meta">
            <span className={`ops-ch-prio is-${idea.priority}`}>{PRIORITIES[idea.priority] || idea.priority}</span>
            {idea.script ? <span>Com roteiro</span> : null}
            {idea.dueDate ? <span>Prazo {new Date(idea.dueDate).toLocaleDateString('pt-BR')}</span> : null}
            <span>Atualizada {relativeTime(idea.updatedAt)}</span>
          </div>
        </div>
        <div className="ops-ch-video-actions">
          {stage !== 'publicado' ? <button className="btn" onClick={() => move(idea, IDEA_STAGES[IDEA_STAGES.findIndex(s => s[0] === stage) + 1][0])} disabled={busy === idea.id}>
            {busy === idea.id ? <span className="spin" /> : <I.chevronRight />} Avançar
          </button> : null}
          {stage === 'script' || stage === 'narracao' || stage === 'edicao' || stage === 'revisao'
            ? <button className="btn btn-ghost" onClick={() => openEditor(idea)} disabled={busy === idea.id}><I.film /> Editor</button>
            : null}
          <button className="icon-btn" onClick={() => remove(idea)} disabled={busy === idea.id} title="Excluir ideia" aria-label={`Excluir ${idea.title}`}><I.trash /></button>
        </div>
      </li>)}
    </ul> : <EmptyState
      icon={I.idea}
      title={`Nenhuma ideia em “${IDEA_STAGES.find(s => s[0] === stage)[1]}”`}
      description="As ideias deste canal aparecem aqui por etapa de produção."
      action={<button className="btn btn-primary" onClick={() => setOpen(true)}><I.plus /> Nova ideia</button>}
    />}
    </div>

    <Modal open={open} onClose={() => setOpen(false)} title="Nova ideia" subtitle={`Canal ${channel.name}`}
      footer={<>
        <button className="btn" onClick={() => setOpen(false)}>Cancelar</button>
        <button className="btn btn-primary" onClick={create} disabled={saving}>{saving ? <span className="spin" /> : <I.check />} Criar ideia</button>
      </>}>
      <div className="ops-ch-form">
        <label>Título *
          <input className="input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Ex.: 3 erros que destroem canais dark" autoFocus />
        </label>
        <label>Descrição
          <textarea className="input" rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Ângulo, promessa, referências…" />
        </label>
        <label>Prioridade
          <select className="input" value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>
            {Object.entries(PRIORITIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
    </Modal>
  </div>
}

/* --------------------------------------------------------------- Analytics */

export function ChannelAnalytics({ channel, data, notify }) {
  const [period, setPeriod] = useState('30d')
  const [metric, setMetric] = useState('views')
  const [state, setState] = useState({ loading: true, error: '', analytics: null })
  const [syncing, setSyncing] = useState(false)

  const load = useCallback(({ sync = false } = {}) => {
    if (sync) setSyncing(true); else setState(prev => ({ ...prev, loading: true, error: '' }))
    apiGet(`/api/analytics?period=${period}&channelId=${channel.id}${sync ? '&sync=1' : ''}`)
      .then(analytics => setState({ loading: false, error: '', analytics }))
      .catch(error => setState({ loading: false, error: formatError(error), analytics: null }))
      .finally(() => setSyncing(false))
  }, [period, channel.id])

  useEffect(() => { load() }, [load])

  const analytics = state.analytics
  const totals = analytics?.totals || {}
  const series = analytics?.series || []
  const availability = analytics?.availability || {}
  const suggestions = analytics?.suggestions?.items || []
  const cards = [
    ['views', 'Visualizações', I.eye, totals.views],
    ['likes', 'Curtidas', I.heart, totals.likes],
    ['comments', 'Comentários', I.send, totals.comments],
    ['followers', 'Inscritos', I.users, totals.followers],
  ]

  return <div className="ops-ch-panel">
    <div className="ops-ch-toolbar">
      <Segmented value={period} onChange={setPeriod} ariaLabel="Período das métricas" options={toOpts(PERIODS)} />
      <div className="ops-ch-toolbar-right">
        <button className="btn" onClick={() => load({ sync: true })} disabled={syncing}>
          {syncing ? <span className="spin" /> : <I.refresh />} Sincronizar YouTube
        </button>
        <Link className="btn btn-ghost" href={`/analises?channelId=${channel.id}`}><I.chart /> Análise completa</Link>
      </div>
    </div>

    {state.loading ? <div className="ops-ch-skel">{[0, 1, 2, 3].map(i => <div key={i} className="ops-ch-skel-card" />)}</div> : null}
    {state.error ? <ErrorState message={state.error} onRetry={() => load()} /> : null}

    {!state.loading && !state.error && analytics ? <>
      {!analytics.available ? <div className="ops-ch-note"><I.alert /> {analytics.note || 'Métricas ainda não sincronizadas.'}</div> : null}
      <div className="ops-ch-kpis">
        {cards.map(([key, label, Icon, value]) => <button key={key} className={`ops-ch-kpi${metric === key ? ' on' : ''}`} onClick={() => setMetric(key)} aria-pressed={metric === key}>
          <Icon />
          <b>{formatNumber(value)}</b>
          <span>{label}</span>
        </button>)}
      </div>

      <SectionCard title={`Série de ${cards.find(c => c[0] === metric)[1].toLowerCase()}`} icon={I.trend}
        actions={<span className="ops-ch-count">{series.length} {series.length === 1 ? 'ponto' : 'pontos'} no período</span>}>
        {series.length ? <LineChart data={series} yKey={metric} label={cards.find(c => c[0] === metric)[1]} height={220} /> : <EmptyState icon={I.chart} title="Nenhuma série no período" description="Sincronize o canal com o YouTube ou amplie o período." />}
      </SectionCard>

      <div className="ops-ch-two">
        <SectionCard title="Retenção e engajamento" icon={I.activity}>
          <dl className="ops-ch-metrics">
            <div><dt>Taxa de engajamento</dt><dd>{totals.engagementRate != null ? `${totals.engagementRate.toFixed(2)}%` : '—'}</dd></div>
            <div><dt>Tempo assistido</dt><dd>{totals.watchTimeMinutes != null ? `${formatNumber(totals.watchTimeMinutes)} min` : '—'}</dd></div>
            <div><dt>Retenção média</dt><dd>{totals.retention != null ? `${totals.retention.toFixed(1)}%` : '—'}</dd></div>
            <div><dt>Novos inscritos</dt><dd>{totals.followersGrowth != null ? formatNumber(totals.followersGrowth) : '—'}</dd></div>
          </dl>
          <p className="ops-ch-fine">{availability.note}</p>
        </SectionCard>
        <SectionCard title="Sugestões" icon={I.sparkles}>
          {suggestions.length ? <ul className="ops-ch-suggest">{suggestions.map((item, index) => <li key={index}>{item}</li>)}</ul>
            : <EmptyState icon={I.sparkles} title="Nenhuma sugestão" description="Sugestões aparecem quando houver métricas suficientes." />}
        </SectionCard>
      </div>
    </> : null}
  </div>
}

/* ---------------------------------------------------------- Settings */

export function ChannelSettings({ channel, notify, onChanged }) {
  const [form, setForm] = useState({
    name: channel.name || '',
    niche: channel.niche || '',
    language: channel.language || 'pt-BR',
    youtubeUrl: channel.youtubeUrl || '',
    description: channel.description || '',
  })
  const [prefs, setPrefs] = useState({
    defaultPrivacy: channel.defaultPrivacy || 'private',
    defaultCategory: channel.defaultCategory || '',
    defaultTags: channel.defaultTags || '',
  })
  // Baseline de comparação — atualiza após save bem-sucedido e quando channel muda (se não sujo)
  const [baseline, setBaseline] = useState({
    name: channel.name || '',
    niche: channel.niche || '',
    language: channel.language || 'pt-BR',
    youtubeUrl: channel.youtubeUrl || '',
    description: channel.description || '',
  })
  const [prefsBaseline, setPrefsBaseline] = useState({
    defaultPrivacy: channel.defaultPrivacy || 'private',
    defaultCategory: channel.defaultCategory || '',
    defaultTags: channel.defaultTags || '',
  })
  const [ytEdit, setYtEdit] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const formDirty = JSON.stringify(form) !== JSON.stringify(baseline)
  const prefsFormDirty = JSON.stringify(prefs) !== JSON.stringify(prefsBaseline)


  const savePrefs = async () => {
    setSaving(true); setError('')
    try {
      await apiPut(`/api/channels/${channel.id}`, {
        defaultPrivacy: prefs.defaultPrivacy,
        defaultCategory: prefs.defaultCategory || null,
        defaultTags: prefs.defaultTags.trim() || null,
      })
      // Atualiza baseline de prefs
      const savedPrefs = { defaultPrivacy: prefs.defaultPrivacy, defaultCategory: prefs.defaultCategory, defaultTags: prefs.defaultTags }
      setPrefsBaseline(savedPrefs); setPrefs(savedPrefs)
      notify('Preferências salvas', 'As opções padrão serão aplicadas a novas publicações.', 'ok')
      await onChanged()
    } catch (err) { setError(formatError(err)) }
    finally { setSaving(false) }
  }

  const saveYoutube = async event => {
    event?.preventDefault?.()
    setSaving(true); setError('')
    try {
      const result = await apiPut(`/api/channels/${channel.id}/youtube`, { name: ytEdit.name, description: ytEdit.description })
      notify('Canal atualizado no YouTube', result.message || 'Alterações confirmadas pela API do YouTube.', 'ok')
      setYtEdit(null)
      await onChanged()
    } catch (err) {
      if (err.status === 409) {
        notify('Reconexão necessária', 'As credenciais do Google expiraram. Reconecte o canal para editar no YouTube.', 'warn')
        setYtEdit(null)
        return
      }
      setError(formatError(err))
      notify('Falha na edição', formatError(err), 'err')
    } finally { setSaving(false) }
  }

  const disconnect = () => {
    if (!window.confirm('Desconectar este canal do Google? Novos agendamentos vão exigir reconexão para publicar de verdade.')) return
    apiPost('/api/oauth/google/disconnect', { channelId: channel.id })
      .then(() => { notify('Canal desconectado', 'As credenciais foram removidas do servidor.', 'ok'); return onChanged() })
      .catch(err => notify('Falha ao desconectar', formatError(err), 'err'))
  }

  const openYtEdit = async () => {
    // Carrega os dados atuais do YouTube antes de editar (separação claro/escuro).
    setYtEdit({ name: channel.name || '', description: channel.description || '' })
    try {
      const data = await apiGet(`/api/channels/${channel.id}/youtube`)
      if (data?.youtube) setYtEdit({ name: data.youtube.name || channel.name || '', description: data.youtube.description || '' })
    } catch {
      notify('Dados atuais indisponíveis', 'Sem conexão ativa, editando com os valores salvos localmente.', 'warn')
    }
  }

  const save = async () => {
    if (!form.name.trim()) { setError('O nome do canal é obrigatório.'); return }
    // Validação client-side espelhando o servidor: YouTube URL deve ser do YouTube se preenchida
    if (form.youtubeUrl && !/^https?:\/\/(www\.)?youtube\.com\//.test(form.youtubeUrl) && !/^https?:\/\/youtu\.be\//.test(form.youtubeUrl)) {
      setError('URL do YouTube inválida. Use https://youtube.com/@canal ou https://youtu.be/...'); return
    }
    setSaving(true); setError('')
    try {
      await apiPut(`/api/channels/${channel.id}`, { ...form, name: form.name.trim() })
      // Atualiza baseline para o estado salvo -> dirty=false, "Descartar" volta ao estado salvo
      const saved = { name: form.name.trim(), niche: form.niche, language: form.language, youtubeUrl: form.youtubeUrl, description: form.description }
      setBaseline(saved); setForm(saved)
      notify('Canal atualizado', form.name.trim(), 'ok')
      await onChanged()
    } catch (err) { setError(formatError(err)) }
    finally { setSaving(false) }
  }

  return <div className="ops-ch-panel">
    <div className="ops-ch-two is-form">
      <SectionCard title="Identidade do canal" icon={I.channel} actions={<span className="ops-ch-count">salvos localmente</span>}>
        <div className="ops-ch-form">
          <label>Nome *<input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
          <label>Nicho<textarea className="input" rows={2} value={form.niche} onChange={e => setForm({ ...form, niche: e.target.value })} placeholder="Ex.: histórias de terror, finanças, curiosidades" /></label>
          <label>Idioma
            <select className="input" value={form.language} onChange={e => setForm({ ...form, language: e.target.value })}>
              {['pt-BR', 'en-US', 'es-ES', 'fr-FR', 'de-DE'].map(code => <option key={code} value={code}>{code}</option>)}
            </select>
          </label>
          <label>URL do YouTube<input className="input" value={form.youtubeUrl} onChange={e => setForm({ ...form, youtubeUrl: e.target.value })} placeholder="https://youtube.com/@seucanal" /></label>
          <label>Descrição<textarea className="input" rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
          {error ? <p className="ops-ch-error">{error}</p> : null}
          <div className="ops-ch-form-actions">
            <button className="btn btn-primary" onClick={save} disabled={saving || !formDirty}>{saving ? <span className="spin" /> : <I.save />} Salvar alterações</button>
            {formDirty ? <button className="btn btn-ghost" onClick={() => setForm(baseline)} disabled={saving}>Descartar</button> : null}
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Preferências de publicação" icon={I.gear} actions={<span className="ops-ch-count">padrões para novos vídeos</span>}>
        <div className="ops-ch-form">
          <label>Visibilidade padrão
            <select className="input" value={prefs.defaultPrivacy} onChange={e => setPrefs({ ...prefs, defaultPrivacy: e.target.value })}>
              {VISIBILITIES.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </label>
          <label>Categoria padrão
            <select className="input" value={prefs.defaultCategory} onChange={e => setPrefs({ ...prefs, defaultCategory: e.target.value })}>
              <option value="">Sem categoria</option>
              {VIDEO_CATEGORIES.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </label>
          <label>Tags padrão<textarea className="input" rows={2} value={prefs.defaultTags} onChange={e => setPrefs({ ...prefs, defaultTags: e.target.value })} placeholder="separadas por vírgula" /></label>
          <p className="ops-ch-fine">Aplicadas ao agendar/publicar vídeos sem valores próprios. O avatar do canal é somente leitura via API.</p>
          <div className="ops-ch-form-actions">
            <button className="btn btn-primary" onClick={savePrefs} disabled={saving || !prefsFormDirty}>{saving ? <span className="spin" /> : <I.save />} Salvar preferências</button>
            {prefsFormDirty ? <button className="btn btn-ghost" onClick={() => setPrefs(prefsBaseline)} disabled={saving}>Descartar</button> : null}
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Dados no YouTube" icon={I.youtube} actions={channel.connectionStatus === 'connected' ? <button className="btn" onClick={openYtEdit} disabled={saving}><I.edit /> Editar nome/descrição</button> : <span className="badge">leitura</span>}>
        <dl className="ops-ch-metrics">
          <div><dt>Nome no YouTube</dt><dd>{ytEdit ? ytEdit.name : channel.name}</dd></div>
          <div><dt>ID</dt><dd>{channel.youtubeId || 'Não vinculado'}</dd></div>
          <div><dt>Handle</dt><dd>{channel.handle || '—'}</dd></div>
          <div><dt>Avatar</dt><dd>{channel.avatarUrl ? <img src={channel.avatarUrl} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} /> : '—'}</dd></div>
        </dl>
        {ytEdit ? <div className="ops-ch-form">
          <label>Nome do canal (máx. 100)<input className="input" value={ytEdit.name} maxLength={100} onChange={e => setYtEdit({ ...ytEdit, name: e.target.value })} /></label>
          <label>Descrição do canal<textarea className="input" rows={4} value={ytEdit.description} onChange={e => setYtEdit({ ...ytEdit, description: e.target.value })} /></label>
          <p className="ops-ch-fine">As alterações são enviadas à API do YouTube (channels.update) e só são confirmadas com a resposta dela.</p>
          <div className="ops-ch-form-actions">
            <button className="btn btn-primary" onClick={saveYoutube} disabled={saving}>{saving ? <span className="spin" /> : <I.send />} Atualizar no YouTube</button>
            <button className="btn btn-ghost" onClick={() => setYtEdit(null)} disabled={saving}>Fechar</button>
          </div>
        </div> : <p className="ops-ch-fine">Nome, descrição, avatar e handle acima vêm da API do YouTube. Avatar e handle exigem alteração manual no site do YouTube (a API não expõe).</p>}
      </SectionCard>

      <SectionCard title="Conexão e publicação" icon={I.link}>
        <dl className="ops-ch-metrics">
          <div><dt>Plataforma</dt><dd>{channel.platform}</dd></div>
          <div><dt>Conexão</dt><dd><StatusBadge status={channel.connectionStatus === 'expired' ? 'expired' : channel.connectionStatus === 'connected' ? 'connected' : 'disconnected'} /></dd></div>
          <div><dt>Status do canal</dt><dd><StatusBadge status={channel.status} /></dd></div>
          <div><dt>Última sincronização</dt><dd>{channel.lastSyncAt ? `${new Date(channel.lastSyncAt).toLocaleString('pt-BR')}${channel.lastSyncStatus === 'error' ? ' (erro)' : ''}` : 'Nunca sincronizado'}</dd></div>
        </dl>
        {channel.connectionStatus === 'expired'
          ? <p className="ops-ch-note" style={{ color: 'var(--amber, #fbbf24)' }}>O token do Google expirou. Reconecte para liberar publicação e edição no YouTube.</p>
          : null}
        <div className="ops-ch-form-actions">
          {channel.connectionStatus === 'connected'
            ? <p className="ops-ch-fine">Conexão ativa. Agendamentos e publicações usam as credenciais do canal.</p>
            : <button className="btn btn-primary" onClick={() => { window.location.href = `/api/oauth/google/start?returnTo=${encodeURIComponent(`/canais?canal=${channel.id}`)}&channel=${channel.id}` }}><I.google /> {channel.connectionStatus === 'expired' ? 'Reconectar Google' : 'Conectar Google'}</button>}
          {channel.connectionStatus === 'connected' || channel.connectionStatus === 'expired' ? <button className="btn btn-ghost" onClick={disconnect}><I.link /> Desconectar</button> : null}
        </div>
      </SectionCard>
    </div>
  </div>
}

