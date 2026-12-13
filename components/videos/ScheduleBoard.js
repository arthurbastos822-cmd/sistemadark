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
import { preferredChannelId } from '@/lib/channel-defaults'

const TIMEZONES = [
  { id: 'America/Sao_Paulo', label: 'Brasília (America/Sao_Paulo)' },
  { id: 'America/Manaus', label: 'Manaus (America/Manaus)' },
  { id: 'America/New_York', label: 'Nova York (America/New_York)' },
  { id: 'Europe/Lisbon', label: 'Lisboa (Europe/Lisbon)' },
  { id: 'UTC', label: 'UTC' },
]

const FREQUENCIES = [
  { id: '', label: 'Uma vez' },
  { id: 'daily', label: 'Diário' },
  { id: 'weekly', label: 'Semanal' },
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
    return date.toLocaleString('en-US', {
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
  const [historyChannel, setHistoryChannel] = useState('')
  const [historyPeriod, setHistoryPeriod] = useState('all')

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
      setForm(current => ({ ...current, channelId: current.channelId || preferredChannelId(safeChannels) }))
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
    if (!form.date) return notify('Enter a date', '', 'warn')
    const scheduledAt = new Date(combineDateTime(form.date, form.time))
    if (Number.isNaN(scheduledAt.getTime())) return notify('Invalid date', 'Review the date and time.', 'warn')
    if (scheduledAt.getTime() < Date.now() - 60_000) return notify('Date no passado', 'Choose a future date.', 'warn')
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
      notify('Video scheduled', formatInZone(result.publication.scheduledAt, result.publication.timezone))
      if (result.warning) notify('Attention', result.warning, 'warn')
    } catch (err) {
      notify('Unable to schedule', formatError(err), 'warn')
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
    if (Number.isNaN(scheduledAt.getTime())) return notify('Invalid date', '', 'warn')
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
      notify('Schedule updated', formatInZone(updated.scheduledAt, updated.timezone))
      setEditing(null)
    } catch (err) {
      notify('Unable to save', formatError(err), 'warn')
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
        notify('Schedule canceled', publication.video?.title || '')
      } else if (action === 'delete') {
        await apiDelete(`/api/publications/${publication.id}`)
        setPublications(current => current.filter(item => item.id !== publication.id))
        notify('Schedule removed', '')
      } else if (action === 'publish') {
        const result = await apiPost(`/api/publications/${publication.id}/publish`)
        setPublications(current => current.map(item => (item.id === result.publication.id ? result.publication : item)))
        notify(result.simulated ? 'Simulated publishing' : 'Published agora', result.message, result.simulated ? 'warn' : 'ok')
      }
    } catch (err) {
      notify('Action did not complete', formatError(err), 'warn')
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

  const duplicate = async publication => {
    const base = new Date(publication.scheduledAt || Date.now())
    base.setDate(base.getDate() + 7)
    setBusyId(publication.id)
    try {
      const result = await apiPost('/api/publications', {
        videoId: publication.videoId,
        channelId: publication.channelId || form.channelId,
        scheduledAt: base.toISOString(),
        timezone: publication.timezone || form.timezone,
        frequency: publication.frequency || null,
      })
      setPublications(current => [result.publication, ...current])
      notify('Schedule duplicated', `Copy created for ${formatInZone(result.publication.scheduledAt, result.publication.timezone)}.`)
    } catch (err) {
      notify('Unable to duplicate', formatError(err), 'warn')
    } finally {
      setBusyId('')
    }
  }

  const retry = async publication => {
    setBusyId(publication.id)
    try {
      const updated = await apiPut(`/api/publications/${publication.id}`, { action: 'retry' })
      setPublications(current => current.map(item => (item.id === updated.id ? updated : item)))
      notify('Queued again', 'The next server scan will retry publication.', 'ok')
    } catch (err) {
      notify('Unable to retry', formatError(err), 'warn')
    } finally {
      setBusyId('')
    }
  }

  const historyFiltered = useMemo(() => {
    let items = filtered
    if (historyChannel) items = items.filter(item => item.channelId === historyChannel)
    if (historyPeriod !== 'all') {
      const days = Number(historyPeriod)
      const cutoff = Date.now() - days * 86_400_000
      items = items.filter(item => new Date(item.updatedAt || item.scheduledAt || 0).getTime() >= cutoff)
    }
    return items
  }, [filtered, historyChannel, historyPeriod])

  const videosForChannel = form.channelId ? videos.filter(video => !video.channelId || video.channelId === form.channelId) : videos
  const upcoming = [...filtered].filter(item => item.status === 'scheduled').sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))

  return (
    <>
      <PageHeader
        title="Agendar vídeos"
        subtitle="Agende publicações por canal, data, hora e fuso horário. Edite, cancele ou publique imediatamente."
        actions={(
          <>
            <Link href="/videos/postar" className="btn"><I.upload /> Enviar vídeo</Link>
            <button className="btn" onClick={load} disabled={loading}><I.refresh /> Atualizar</button>
          </>
        )}
      />

      <InfoNote tone="info" icon={I.clock} className="mb-16">
        Os horários são salvos com o fuso selecionado. A entrega real depende das credenciais da plataforma; sem elas, a publicação é simulada e identificada.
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
                      aria-label={`Agendar ${day.getDate()} de ${MONTHS[day.getMonth()]}`}
                    >
                      <b>{day.getDate()}</b>
                      {events.slice(0, 2).map(event => (
                        <span
                          key={event.id}
                          className={`calendar-event ${event.status === 'published' ? 'is-published' : event.status === 'failed' ? 'is-failed' : event.status === 'cancelled' ? 'is-cancelled' : ''}`}
                          role="button"
                          tabIndex={0}
                          aria-label={`${event.video?.title || 'Vídeo'} — ${event.status === 'published' ? 'Publicado' : event.status === 'failed' ? 'Falhou' : event.status === 'cancelled' ? 'Cancelado' : 'Agendado'}`}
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
              {upcoming.length === 0 && <p className="dim">Nenhum agendamento próximo. Crie um ao lado.</p>}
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
                <SelectField label="Canal" required value={form.channelId} onChange={event => set('channelId', event.target.value)} placeholder="Selecione um canal" options={channels.map(channel => ({ id: channel.id, label: `${channel.name} · ${channel.platform}` }))} />
                <SelectField label="Vídeo" required value={form.videoId} onChange={event => set('videoId', event.target.value)} placeholder={videos.length ? 'Selecione um vídeo' : 'Nenhum vídeo na biblioteca'} options={videosForChannel.map(video => ({ id: video.id, label: `${video.title} · ${video.status}` }))} hint={videos.length === 0 ? 'Envie um vídeo primeiro para agendá-lo.' : undefined} />
                <div className="video-form-grid">
                  <TextField label="Data" required type="date" value={form.date} onChange={event => set('date', event.target.value)} />
                  <TextField label="Hora" required type="time" value={form.time} onChange={event => set('time', event.target.value)} />
                </div>
                <SelectField label="Fuso horário" value={form.timezone} onChange={event => set('timezone', event.target.value)} options={TIMEZONES} />
                <SelectField label="Frequência" value={form.frequency} onChange={event => set('frequency', event.target.value)} options={FREQUENCIES} hint="A recorrência é registrada; a entrega automática depende de um agendador no servidor." />
                <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={saving}>
                  {saving ? <span className="spin" /> : <I.calendar />} Agendar vídeo
                </button>
              </form>
              {videos.length === 0 && (
                <div className="mt-12"><Link href="/videos/postar" className="btn" style={{ width: '100%', justifyContent: 'center' }}><I.upload /> Envie seu primeiro vídeo</Link></div>
              )}
            </section>

            <section className="sys-card mt-16">
              <header className="sys-card-head"><h2><I.list /> Todos os agendamentos</h2></header>
              <div className="schedule-list" style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <select className="input" style={{ flex: 1, minWidth: 160 }} value={historyChannel} onChange={event => setHistoryChannel(event.target.value)} aria-label="Filtrar por canal">
                    <option value="">Todos os canais</option>
                    {channels.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
                  </select>
                  <select className="input" style={{ width: 150 }} value={historyPeriod} onChange={event => setHistoryPeriod(event.target.value)} aria-label="Filtrar por período">
                    <option value="all">Todo o período</option>
                    <option value="7">Últimos 7 dias</option>
                    <option value="30">Últimos 30 dias</option>
                    <option value="90">Últimos 90 dias</option>
                  </select>
                </div>
              </div>
              {historyFiltered.length === 0 && <p className="dim">Nenhum agendamento encontrado para este filtro.</p>}
              <div className="schedule-list">
                {historyFiltered.map(publication => (
                  <div className="schedule-item" key={publication.id}>
                    <div className="schedule-thumb">{publication.video?.thumbnailUrl ? <img src={publication.video.thumbnailUrl} alt="" /> : <I.film />}</div>
                    <div className="schedule-info">
                      <strong>{publication.video?.title || publication.videoTitle || 'Video'}</strong>
                      <small>
                        <span>{publication.channel?.name || 'No channel'}</span>
                        <span>·</span>
                        <span>{publication.scheduledAt ? formatInZone(publication.scheduledAt, publication.timezone) : 'no date'}</span>
                      </small>
                      <small>
                        <StatusBadge status={publication.status} />
                        {publication.simulated && <span className="badge amber">demonstração</span>}
                        {publication.platform && <PlatformBadge platform={publication.platform} />}
                        {publication.error && <span style={{ color: '#fca5a5' }}>{publication.error}</span>}
                        {publication.status === 'scheduled' && publication.nextRetryAt && <span className="dim"> · retry in {formatInZone(publication.nextRetryAt, publication.timezone)}</span>}
                      </small>
                    </div>
                    <div className="schedule-actions">
                      {publication.status !== 'published' && publication.status !== 'cancelled' && (
                        <>
                          <button className="icon-btn" aria-label="Duplicate schedule" title="Duplicar (mesmo video, 7 dias à frente)" onClick={() => duplicate(publication)} disabled={busyId === publication.id}><I.copy /></button>
                          <button className="icon-btn" aria-label="Edit" onClick={() => openEdit(publication)} disabled={busyId === publication.id}><I.edit /></button>
                          <button className="icon-btn" aria-label="Publish agora" onClick={() => setConfirm({ publication, action: 'publish' })} disabled={busyId === publication.id}><I.play /></button>
                          {(publication.status === 'needs_auth' || publication.status === 'failed' || publication.status === 'scheduled') && (
                            <button className="icon-btn" aria-label="Try again" title="Queue again on the server" onClick={() => retry(publication)} disabled={busyId === publication.id}><I.refresh /></button>
                          )}
                          <button className="icon-btn" aria-label="Cancel schedule" onClick={() => setConfirm({ publication, action: 'cancel' })} disabled={busyId === publication.id}><I.x /></button>
                        </>
                      )}
                      <button className="icon-btn" aria-label="Delete schedule" onClick={() => setConfirm({ publication, action: 'delete' })} disabled={busyId === publication.id}><I.trash /></button>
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
        title="Edit schedule"
        subtitle={editing?.video?.title}
        footer={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={saveEdit} disabled={saving}>{saving ? <span className="spin" /> : <I.save />} Save</button>
          </>
        )}
      >
        {editForm && (
          <form onSubmit={saveEdit}>
            <SelectField label="Channel" value={editForm.channelId} onChange={event => setEditForm(current => ({ ...current, channelId: event.target.value }))} options={channels.map(channel => ({ id: channel.id, label: channel.name }))} />
            <SelectField label="Video" value={editForm.videoId} onChange={event => setEditForm(current => ({ ...current, videoId: event.target.value }))} options={videos.map(video => ({ id: video.id, label: video.title }))} />
            <div className="video-form-grid">
              <TextField label="Date" type="date" value={editForm.date} onChange={event => setEditForm(current => ({ ...current, date: event.target.value }))} />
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
        title={confirm?.action === 'publish' ? 'Publish agora?' : confirm?.action === 'cancel' ? 'Cancel schedule?' : 'Delete schedule?'}
        message={
          confirm?.action === 'publish'
            ? 'O video será publicado imediatamente. Se a integração não estiver conectada, a publicação será simulada e identificada.'
            : confirm?.action === 'cancel'
              ? 'O schedule será marcado como cancelado. Você poderá recriá-lo depois.'
              : 'O schedule será removido permanentemente.'
        }
        confirmLabel={confirm?.action === 'publish' ? 'Publish' : confirm?.action === 'cancel' ? 'Cancel schedule' : 'Delete'}
        danger={confirm?.action !== 'publish'}
        busy={confirmBusy || Boolean(busyId)}
        onCancel={() => setConfirm(null)}
        onConfirm={confirmAction}
      />
    </>
  )
}
