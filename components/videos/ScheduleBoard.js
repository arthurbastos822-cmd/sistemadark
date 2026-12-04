'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  PageHeader, SectionCard, StatusBadge, InfoNote, EmptyState, ErrorState, Skeleton,
  Modal, TextField, SelectField, ConfirmDialog, PlatformBadge, FilterBar,
} from '@/components/system'
import { PUBLICATION_STATUSES } from '@/lib/constants'
import { apiGet, apiPost, apiPut, apiDelete, formatError, readQuery, toLocalInput, combineDateTime } from '@/lib/client'
import { formatDateTime, formatTime } from '@/lib/format'

const TIMEZONES = [
  { id: 'America/Sao_Paulo', label: 'Brasília (America/Sao_Paulo)' },
  { id: 'America/Manaus', label: 'Manaus (America/Manaus)' },
  { id: 'America/New_York', label: 'Nova York (America/New_York)' },
  { id: 'Europe/Lisbon', label: 'Lisboa (Europe/Lisbon)' },
  { id: 'UTC', label: 'UTC' },
]

const FREQUENCIES = [
  { id: '', label: 'Uma vez' },
  { id: 'daily', label: 'Diariamente' },
  { id: 'weekly', label: 'Semanalmente' },
]

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

function pad(value) { return String(value).padStart(2, '0') }
function dateKey(date) {
  const parsed = new Date(date)
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`
}
function tomorrow() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return toLocalInput(date)
}

function formatInZone(value, timeZone) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return date.toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: timeZone || undefined,
    })
  } catch {
    return formatDateTime(value)
  }
}

export function ScheduleBoard({ notify = () => {} }) {
  const initial = tomorrow()
  const [publications, setPublications] = useState([])
  const [videos, setVideos] = useState([])
  const [channels, setChannels] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [month, setMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1) })
  const [form, setForm] = useState({
    channelId: '',
    videoId: '',
    date: initial.date,
    time: '10:00',
    timezone: 'America/Sao_Paulo',
    frequency: '',
  })
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [publicationList, videoList, channelList] = await Promise.all([
        apiGet('/api/publications'),
        apiGet('/api/videos').catch(() => []),
        apiGet('/api/channels').catch(() => []),
      ])
      setPublications(Array.isArray(publicationList) ? publicationList : [])
      setVideos(Array.isArray(videoList) ? videoList : [])
      const safeChannels = Array.isArray(channelList) ? channelList : []
      setChannels(safeChannels)
      setForm(current => ({ ...current, channelId: current.channelId || safeChannels[0]?.id || '' }))
    } catch (err) {
      setError(formatError(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    const query = readQuery()
    const videoId = query.get('videoId') || ''
    const channelId = query.get('channelId') || ''
    if (videoId || channelId) {
      setForm(current => ({
        ...current,
        videoId: videoId || current.videoId,
        channelId: channelId || current.channelId,
      }))
    }
  }, [videos.length, channels.length])

  const filtered = useMemo(() => (
    statusFilter ? publications.filter(item => item.status === statusFilter) : publications
  ), [publications, statusFilter])

  const eventsByDay = useMemo(() => {
    const map = new Map()
    for (const publication of filtered) {
      if (!publication.scheduledAt) continue
      const key = dateKey(publication.scheduledAt)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(publication)
    }
    return map
  }, [filtered])

  const days = useMemo(() => {
    const year = month.getFullYear()
    const monthIndex = month.getMonth()
    const firstWeekday = new Date(year, monthIndex, 1).getDay()
    const total = new Date(year, monthIndex + 1, 0).getDate()
    const cells = []
    for (let index = 0; index < firstWeekday; index++) cells.push(null)
    for (let day = 1; day <= total; day++) cells.push(new Date(year, monthIndex, day))
    return cells
  }, [month])

  const todayKey = dateKey(new Date())

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  const createSchedule = async event => {
    event.preventDefault()
    if (!form.videoId) return notify('Selecione um vídeo', 'Escolha um vídeo da biblioteca.', 'warn')
    if (!form.channelId) return notify('Selecione um canal', '', 'warn')
    if (!form.date) return notify('Informe a data', '', 'warn')
    const scheduledAt = new Date(combineDateTime(form.date, form.time))
    if (Number.isNaN(scheduledAt.getTime())) return notify('Data inválida', 'Revise a data e o horário.', 'warn')
    if (scheduledAt.getTime() < Date.now() - 60_000) return notify('Data no passado', 'Escolha uma data futura.', 'warn')
    setSaving(true)
    try {
      const result = await apiPost('/api/publications', {
        videoId: form.videoId,
        channelId: form.channelId,
        scheduledAt: scheduledAt.toISOString(),
        timezone: form.timezone,
        frequency: form.frequency || null,
      })
      setPublications(current => [result.publication, ...current])
      setForm(current => ({ ...current, videoId: '', frequency: '' }))
      notify('Vídeo agendado', formatInZone(result.publication.scheduledAt, result.publication.timezone))
      if (result.warning) notify('Atenção', result.warning, 'warn')
    } catch (err) {
      notify('Não foi possível agendar', formatError(err), 'warn')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = publication => {
    const date = toLocalInput(new Date(publication.scheduledAt || Date.now()))
    setEditing(publication)
    setEditForm({
      channelId: publication.channelId || '',
      videoId: publication.videoId || '',
      date: date.date,
      time: date.time,
      timezone: publication.timezone || 'America/Sao_Paulo',
      frequency: publication.frequency || '',
    })
  }

  const saveEdit = async event => {
    event.preventDefault()
    if (!editForm) return
    const scheduledAt = new Date(combineDateTime(editForm.date, editForm.time))
    if (Number.isNaN(scheduledAt.getTime())) return notify('Data inválida', '', 'warn')
    setSaving(true)
    try {
      const updated = await apiPut(`/api/publications/${editing.id}`, {
        channelId: editForm.channelId,
        videoId: editForm.videoId,
        scheduledAt: scheduledAt.toISOString(),
        timezone: editForm.timezone,
        frequency: editForm.frequency || null,
      })
      setPublications(current => current.map(item => (item.id === updated.id ? updated : item)))
      notify('Agendamento atualizado', formatInZone(updated.scheduledAt, updated.timezone))
      setEditing(null)
    } catch (err) {
      notify('Não foi possível salvar', formatError(err), 'warn')
    } finally {
      setSaving(false)
    }
  }

  const runAction = async (publication, action) => {
    setBusyId(publication.id)
    try {
      if (action === 'cancel') {
        const updated = await apiPut(`/api/publications/${publication.id}`, { action: 'cancel' })
        setPublications(current => current.map(item => (item.id === updated.id ? updated : item)))
        notify('Agendamento cancelado', publication.video?.title || '')
      } else if (action === 'delete') {
        await apiDelete(`/api/publications/${publication.id}`)
        setPublications(current => current.filter(item => item.id !== publication.id))
        notify('Agendamento removido', '')
      } else if (action === 'publish') {
        const result = await apiPost(`/api/publications/${publication.id}/publish`)
        setPublications(current => current.map(item => (item.id === result.publication.id ? result.publication : item)))
        notify(result.simulated ? 'Publicação simulada' : 'Publicado agora', result.message, result.simulated ? 'warn' : 'ok')
      }
    } catch (err) {
      notify('Ação não concluída', formatError(err), 'warn')
    } finally {
      setBusyId('')
      setConfirm(null)
    }
  }

  const confirmAction = async () => {
    if (!confirm) return
    setConfirmBusy(true)
    await runAction(confirm.publication, confirm.action)
    setConfirmBusy(false)
  }

  const videosForChannel = form.channelId ? videos.filter(video => !video.channelId || video.channelId === form.channelId) : videos
  const upcoming = [...filtered].filter(item => item.status === 'scheduled').sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))

  return (
    <>
      <PageHeader
        eyebrow="Vídeos"
        title="Agendar vídeos"
        subtitle="Programe publicações por canal, data, horário e fuso. Edite, cancele ou publique imediatamente."
        actions={(
          <>
            <Link href="/videos/postar" className="btn"><I.upload /> Postar vídeo</Link>
            <button className="btn" onClick={load} disabled={loading}><I.refresh /> Atualizar</button>
          </>
        )}
      />

      <InfoNote tone="info" icon={I.clock} className="mb-16">
        Horários são salvos com o fuso escolhido. O envio real depende das credenciais da plataforma; sem elas, a publicação é simulada e identificada.
      </InfoNote>

      <FilterBar>
        <select className="input" value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Filtrar agendamentos por status">
          <option value="">Todos os status</option>
          {PUBLICATION_STATUSES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <span className="sys-filter-spacer" />
        <span className="dim">{publications.length} agendamento(s)</span>
      </FilterBar>

      {loading && <div className="schedule-layout"><div className="schedule-calendar"><Skeleton rows={8} /></div><div className="sys-card"><Skeleton rows={6} /></div></div>}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && (
        <div className="schedule-layout">
          <div>
            <section className="schedule-calendar" aria-label="Calendário de agendamentos">
              <div className="schedule-calendar-head">
                <h3><I.calendar /> {MONTHS[month.getMonth()]} {month.getFullYear()}</h3>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button className="icon-btn" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><I.chevronLeft /></button>
                  <button className="icon-btn" aria-label="Mês atual" onClick={() => { const now = new Date(); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)) }}><I.target /></button>
                  <button className="icon-btn" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><I.chevronRight /></button>
                </div>
              </div>
              <div className="calendar-weekdays">{WEEKDAYS.map(day => <span key={day}>{day}</span>)}</div>
              <div className="calendar-grid">
                {days.map((day, index) => {
                  if (!day) return <span key={`empty-${index}`} />
                  const key = dateKey(day)
                  const events = eventsByDay.get(key) || []
                  return (
                    <button
                      type="button"
                      key={key}
                      className={`calendar-day ${key === todayKey ? 'is-today' : ''}`}
                      onClick={() => set('date', key)}
                      aria-label={`Selecionar ${day.getDate()} de ${MONTHS[day.getMonth()]}`}
                    >
                      <b>{day.getDate()}</b>
                      {events.slice(0, 2).map(event => (
                        <span
                          key={event.id}
                          className={`calendar-event ${event.status === 'published' ? 'is-published' : event.status === 'failed' ? 'is-failed' : event.status === 'cancelled' ? 'is-cancelled' : ''}`}
                          role="button"
                          tabIndex={0}
                          onClick={click => { click.stopPropagation(); openEdit(event) }}
                          onKeyDown={keydown => { if (keydown.key === 'Enter') { keydown.stopPropagation(); openEdit(event) } }}
                        >
                          {event.video?.title || 'Vídeo'}
                        </span>
                      ))}
                      {events.length > 2 && <span className="calendar-event">+{events.length - 2}</span>}
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="sys-card mt-16">
              <header className="sys-card-head"><h2><I.list /> Próximos agendamentos</h2><span className="dim">{upcoming.length}</span></header>
              {upcoming.length === 0 && <p className="dim">Nenhum agendamento futuro. Crie um ao lado.</p>}
              <div className="schedule-list">
                {upcoming.map(publication => (
                  <div className="schedule-item" key={publication.id}>
                    <div className="schedule-thumb">{publication.video?.thumbnailUrl ? <img src={publication.video.thumbnailUrl} alt="" /> : <I.film />}</div>
                    <div className="schedule-info">
                      <strong>{publication.video?.title || 'Vídeo'}</strong>
                      <small>
                        <span>{publication.channel?.name || 'Sem canal'}</span>
                        <span>·</span>
                        <span>{formatInZone(publication.scheduledAt, publication.timezone)}</span>
                        <span>·</span>
                        <span>{publication.timezone}</span>
                      </small>
                    </div>
                    <div className="schedule-actions">
                      <button className="icon-btn" aria-label="Editar agendamento" onClick={() => openEdit(publication)}><I.edit /></button>
                      <button className="icon-btn" aria-label="Publicar agora" onClick={() => setConfirm({ publication, action: 'publish' })}><I.play /></button>
                      <button className="icon-btn" aria-label="Cancelar agendamento" onClick={() => setConfirm({ publication, action: 'cancel' })}><I.x /></button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div>
            <section className="sys-card">
              <header className="sys-card-head"><h2><I.plus /> Novo agendamento</h2></header>
              <form onSubmit={createSchedule}>
                <SelectField label="Canal" required value={form.channelId} onChange={event => set('channelId', event.target.value)} placeholder="Selecione o canal" options={channels.map(channel => ({ id: channel.id, label: `${channel.name} · ${channel.platform}` }))} />
                <SelectField label="Vídeo" required value={form.videoId} onChange={event => set('videoId', event.target.value)} placeholder={videos.length ? 'Selecione o vídeo' : 'Nenhum vídeo na biblioteca'} options={videosForChannel.map(video => ({ id: video.id, label: `${video.title} · ${video.status}` }))} hint={videos.length === 0 ? 'Poste um vídeo primeiro para poder agendar.' : undefined} />
                <div className="video-form-grid">
                  <TextField label="Data" required type="date" value={form.date} onChange={event => set('date', event.target.value)} />
                  <TextField label="Horário" required type="time" value={form.time} onChange={event => set('time', event.target.value)} />
                </div>
                <SelectField label="Fuso horário" value={form.timezone} onChange={event => set('timezone', event.target.value)} options={TIMEZONES} />
                <SelectField label="Frequência" value={form.frequency} onChange={event => set('frequency', event.target.value)} options={FREQUENCIES} hint="A recorrência fica registrada; o envio automático depende de um agendador no servidor." />
                <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={saving}>
                  {saving ? <span className="spin" /> : <I.calendar />} Agendar vídeo
                </button>
              </form>
              {videos.length === 0 && (
                <div className="mt-12"><Link href="/videos/postar" className="btn" style={{ width: '100%', justifyContent: 'center' }}><I.upload /> Enviar primeiro vídeo</Link></div>
              )}
            </section>

            <section className="sys-card mt-16">
              <header className="sys-card-head"><h2><I.list /> Todos os agendamentos</h2></header>
              {filtered.length === 0 && <p className="dim">Nenhum agendamento encontrado para este filtro.</p>}
              <div className="schedule-list">
                {filtered.map(publication => (
                  <div className="schedule-item" key={publication.id}>
                    <div className="schedule-thumb">{publication.video?.thumbnailUrl ? <img src={publication.video.thumbnailUrl} alt="" /> : <I.film />}</div>
                    <div className="schedule-info">
                      <strong>{publication.video?.title || 'Vídeo'}</strong>
                      <small>
                        <span>{publication.channel?.name || 'Sem canal'}</span>
                        <span>·</span>
                        <span>{publication.scheduledAt ? formatInZone(publication.scheduledAt, publication.timezone) : 'sem data'}</span>
                      </small>
                      <small>
                        <StatusBadge status={publication.status} />
                        {publication.simulated && <span className="badge amber">demonstração</span>}
                        {publication.platform && <PlatformBadge platform={publication.platform} />}
                        {publication.error && <span style={{ color: '#fca5a5' }}>{publication.error}</span>}
                      </small>
                    </div>
                    <div className="schedule-actions">
                      {publication.status !== 'published' && publication.status !== 'cancelled' && (
                        <>
                          <button className="icon-btn" aria-label="Editar" onClick={() => openEdit(publication)} disabled={busyId === publication.id}><I.edit /></button>
                          <button className="icon-btn" aria-label="Publicar agora" onClick={() => setConfirm({ publication, action: 'publish' })} disabled={busyId === publication.id}><I.play /></button>
                          <button className="icon-btn" aria-label="Cancelar" onClick={() => setConfirm({ publication, action: 'cancel' })} disabled={busyId === publication.id}><I.x /></button>
                        </>
                      )}
                      <button className="icon-btn" aria-label="Excluir agendamento" onClick={() => setConfirm({ publication, action: 'delete' })} disabled={busyId === publication.id}><I.trash /></button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editing && editForm)}
        onClose={() => setEditing(null)}
        title="Editar agendamento"
        subtitle={editing?.video?.title}
        footer={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)} disabled={saving}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={saveEdit} disabled={saving}>{saving ? <span className="spin" /> : <I.save />} Salvar</button>
          </>
        )}
      >
        {editForm && (
          <form onSubmit={saveEdit}>
            <SelectField label="Canal" value={editForm.channelId} onChange={event => setEditForm(current => ({ ...current, channelId: event.target.value }))} options={channels.map(channel => ({ id: channel.id, label: channel.name }))} />
            <SelectField label="Vídeo" value={editForm.videoId} onChange={event => setEditForm(current => ({ ...current, videoId: event.target.value }))} options={videos.map(video => ({ id: video.id, label: video.title }))} />
            <div className="video-form-grid">
              <TextField label="Data" type="date" value={editForm.date} onChange={event => setEditForm(current => ({ ...current, date: event.target.value }))} />
              <TextField label="Horário" type="time" value={editForm.time} onChange={event => setEditForm(current => ({ ...current, time: event.target.value }))} />
            </div>
            <SelectField label="Fuso horário" value={editForm.timezone} onChange={event => setEditForm(current => ({ ...current, timezone: event.target.value }))} options={TIMEZONES} />
            <SelectField label="Frequência" value={editForm.frequency} onChange={event => setEditForm(current => ({ ...current, frequency: event.target.value }))} options={FREQUENCIES} />
            <button type="submit" hidden />
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.action === 'publish' ? 'Publicar agora?' : confirm?.action === 'cancel' ? 'Cancelar agendamento?' : 'Excluir agendamento?'}
        message={
          confirm?.action === 'publish'
            ? 'O vídeo será publicado imediatamente. Se a integração não estiver conectada, a publicação será simulada e identificada.'
            : confirm?.action === 'cancel'
              ? 'O agendamento será marcado como cancelado. Você poderá recriá-lo depois.'
              : 'O agendamento será removido permanentemente.'
        }
        confirmLabel={confirm?.action === 'publish' ? 'Publicar' : confirm?.action === 'cancel' ? 'Cancelar agendamento' : 'Excluir'}
        danger={confirm?.action !== 'publish'}
        busy={confirmBusy || Boolean(busyId)}
        onCancel={() => setConfirm(null)}
        onConfirm={confirmAction}
      />
    </>
  )
}
