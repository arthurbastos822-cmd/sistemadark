'use client'
import { useEffect, useMemo, useState } from 'react'
import { I } from '@/components/Icons'
import { StatusBadge, ConfirmDialog, Modal, TextField, SelectField } from '@/components/system'
import { apiPost, apiPut, apiDelete, formatError, toLocalInput, combineDateTime } from '@/lib/client'
import { formatDateTime } from '@/lib/format'

const TIMEZONES = [
  { id: 'America/Sao_Paulo', label: 'Brasília (America/Sao_Paulo)' },
  { id: 'America/Manaus', label: 'Manaus (America/Manaus)' },
  { id: 'America/New_York', label: 'Nova York (America/New_York)' },
  { id: 'Europe/Lisbon', label: 'Lisboa (Europe/Lisbon)' },
  { id: 'UTC', label: 'UTC' },
]

function tomorrow() {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return toLocalInput(date)
}

export function formatInZone(value, timeZone) {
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

function sortByDate(list) {
  return [...list].sort((a, b) => new Date(a.scheduledAt || 0) - new Date(b.scheduledAt || 0))
}

// Painel completo de schedule do canal (aba Schedule).
export function ChannelSchedulePanel({ channel, videos = [], publications = [], reload = () => {}, notify = () => {}, initialVideoId = '' }) {
  const initial = tomorrow()
  const [form, setForm] = useState({
    videoId: initialVideoId || '',
    date: initial.date,
    time: '10:00',
    timezone: 'America/Sao_Paulo',
    frequency: '',
  })
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState(null)

  useEffect(() => {
    if (initialVideoId) setForm(current => ({ ...current, videoId: initialVideoId }))
  }, [initialVideoId])

  const channelVideos = useMemo(
    () => videos.filter(video => video.channelId === channel.id && ['draft', 'failed', 'cancelled', 'scheduled'].includes(video.status)),
    [videos, channel.id],
  )
  const channelPublications = useMemo(
    () => sortByDate(publications.filter(publication => publication.channelId === channel.id)),
    [publications, channel.id],
  )
  const upcoming = channelPublications.filter(publication => publication.status === 'scheduled')

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  const schedule = async event => {
    event.preventDefault()
    if (!form.videoId) return notify('Select a video', 'Choose a video from the channel library.', 'warn')
    if (!form.date) return notify('Enter a date', '', 'warn')
    const scheduledAt = new Date(combineDateTime(form.date, form.time))
    if (Number.isNaN(scheduledAt.getTime())) return notify('Invalid date', 'Review the date and time.', 'warn')
    if (scheduledAt.getTime() < Date.now() - 60_000) return notify('Date is in the past', 'Choose a future date.', 'warn')

    setSaving(true)
    try {
      const result = await apiPost('/api/publications', {
        videoId: form.videoId,
        channelId: channel.id,
        scheduledAt: scheduledAt.toISOString(),
        timezone: form.timezone,
        frequency: form.frequency || null,
      })
      notify('Video scheduled', formatInZone(result.publication.scheduledAt, result.publication.timezone))
      if (result.warning) notify('Attention', result.warning, 'warn')
      setForm(current => ({ ...current, videoId: '', frequency: '' }))
      reload()
    } catch (error) {
      notify('Unable to schedule', formatError(error), 'warn')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = publication => {
    const date = toLocalInput(new Date(publication.scheduledAt || Date.now()))
    setEditing(publication)
    setEditForm({
      date: date.date,
      time: date.time,
      timezone: publication.timezone || 'America/Sao_Paulo',
      frequency: publication.frequency || '',
    })
  }

  const saveEdit = async event => {
    event.preventDefault()
    if (!editing || !editForm) return
    const scheduledAt = new Date(combineDateTime(editForm.date, editForm.time))
    if (Number.isNaN(scheduledAt.getTime())) return notify('Invalid date', '', 'warn')
    setSaving(true)
    try {
      const updated = await apiPut(`/api/publications/${editing.id}`, {
        scheduledAt: scheduledAt.toISOString(),
        timezone: editForm.timezone,
        frequency: editForm.frequency || null,
      })
      notify('Schedule updated', formatInZone(updated.scheduledAt, updated.timezone))
      setEditing(null)
      reload()
    } catch (error) {
      notify('Unable to save', formatError(error), 'warn')
    } finally {
      setSaving(false)
    }
  }

  const runAction = async () => {
    if (!confirm) return
    const { publication, action } = confirm
    setBusyId(publication.id)
    try {
      if (action === 'publish') {
        const result = await apiPost(`/api/publications/${publication.id}/publish`)
        notify(result.simulated ? 'Publishing simulada' : 'Published agora', result.message, result.simulated ? 'warn' : 'ok')
      } else if (action === 'cancel') {
        await apiPut(`/api/publications/${publication.id}`, { action: 'cancel' })
        notify('Schedule canceled', publication.video?.title || '')
      } else {
        await apiDelete(`/api/publications/${publication.id}`)
        notify('Schedule removed', publication.video?.title || '')
      }
      reload()
    } catch (error) {
      notify('Action did not complete', formatError(error), 'warn')
    } finally {
      setBusyId('')
      setConfirm(null)
    }
  }

  return (
    <div className="channel-tab-layout">
      <div className="channel-tab-main">
        <section className="card channel-card">
          <div className="section-title"><h2><I.calendar /> Upcoming publications</h2><span className="dim">{upcoming.length} scheduled</span></div>
          {upcoming.length === 0 && (
            <div className="channel-empty-inline">
              <I.calendar />
              <div><b>No scheduled video</b><span>Create the first schedule beside it. Without a connection, publishing is simulated.</span></div>
            </div>
          )}
          <div className="channel-schedule-list">
            {upcoming.map(publication => (
              <div className="channel-schedule-item" key={publication.id}>
                <div className="channel-schedule-thumb">{publication.video?.thumbnailUrl ? <img src={publication.video.thumbnailUrl} alt="" /> : <I.film />}</div>
                <div className="channel-schedule-info">
                  <b>{publication.video?.title || 'Video'}</b>
                  <span>{formatInZone(publication.scheduledAt, publication.timezone)} · {publication.timezone}</span>
                  <small>
                    <StatusBadge status={publication.status} />
                    {publication.frequency && <span className="badge">{publication.frequency}</span>}
                  </small>
                </div>
                <div className="channel-row-actions">
                  <button className="icon-btn" aria-label="Edit schedule" onClick={() => openEdit(publication)} disabled={busyId === publication.id}><I.edit /></button>
                  <button className="icon-btn" aria-label="Publicar agora" onClick={() => setConfirm({ publication, action: 'publish' })} disabled={busyId === publication.id}><I.play /></button>
                  <button className="icon-btn" aria-label="Cancel schedule" onClick={() => setConfirm({ publication, action: 'cancel' })} disabled={busyId === publication.id}><I.x /></button>
                  <button className="icon-btn" aria-label="Delete schedule" onClick={() => setConfirm({ publication, action: 'delete' })} disabled={busyId === publication.id}><I.trash /></button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card channel-card">
          <div className="section-title"><h2><I.list /> History de schedules</h2></div>
          {channelPublications.length === 0 && <p className="dim">No schedules recorded for this channel.</p>}
          <div className="channel-schedule-list">
            {channelPublications.filter(publication => publication.status !== 'scheduled').map(publication => (
              <div className="channel-schedule-item" key={publication.id}>
                <div className="channel-schedule-thumb">{publication.video?.thumbnailUrl ? <img src={publication.video.thumbnailUrl} alt="" /> : <I.film />}</div>
                <div className="channel-schedule-info">
                  <b>{publication.video?.title || 'Video'}</b>
                  <span>{formatInZone(publication.publishedAt || publication.scheduledAt, publication.timezone)}</span>
                  <small>
                    <StatusBadge status={publication.status} />
                    {publication.simulated && <span className="badge amber">demo</span>}
                    {publication.error && <span className="channel-error">{publication.error}</span>}
                  </small>
                </div>
                <div className="channel-row-actions">
                  {publication.status !== 'published' && publication.status !== 'cancelled' && (
                    <button className="icon-btn" aria-label="Publicar agora" onClick={() => setConfirm({ publication, action: 'publish' })} disabled={busyId === publication.id}><I.play /></button>
                  )}
                  <button className="icon-btn" aria-label="Delete schedule" onClick={() => setConfirm({ publication, action: 'delete' })} disabled={busyId === publication.id}><I.trash /></button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <aside className="channel-tab-side">
        <section className="card channel-card">
          <div className="section-title"><h2><I.plus /> Novo schedule</h2></div>
          <form className="channel-form" onSubmit={schedule}>
            <SelectField
              label="Video"
              required
              value={form.videoId}
              onChange={event => set('videoId', event.target.value)}
              placeholder={channelVideos.length ? 'Selecione o video' : 'No video available'}
              options={channelVideos.map(video => ({ id: video.id, label: `${video.title} · ${video.status}` }))}
              hint={channelVideos.length === 0 ? 'Upload a video first to schedule it.' : undefined}
            />
            <div className="channel-form-grid">
              <TextField label="Date" required type="date" value={form.date} onChange={event => set('date', event.target.value)} />
              <TextField label="Time" required type="time" value={form.time} onChange={event => set('time', event.target.value)} />
            </div>
            <SelectField label="Time zone" value={form.timezone} onChange={event => set('timezone', event.target.value)} options={TIMEZONES} />
            <SelectField label="Frequency" value={form.frequency} onChange={event => set('frequency', event.target.value)} options={[{ id: '', label: 'Once' }, { id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }]} hint="Recurrence is recorded; automatic delivery depends on a server scheduler." />
            <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={saving || channelVideos.length === 0}>
              {saving ? <span className="spin" /> : <I.calendar />} Schedule video
            </button>
          </form>
          {channelVideos.length === 0 && (
            <p className="dim" style={{ marginTop: 10 }}>Upload a video from the Videos tab to enable scheduling.</p>
          )}
        </section>
      </aside>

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
            <div className="channel-form-grid">
              <TextField label="Date" type="date" value={editForm.date} onChange={event => setEditForm(current => ({ ...current, date: event.target.value }))} />
              <TextField label="Time" type="time" value={editForm.time} onChange={event => setEditForm(current => ({ ...current, time: event.target.value }))} />
            </div>
            <SelectField label="Time zone" value={editForm.timezone} onChange={event => setEditForm(current => ({ ...current, timezone: event.target.value }))} options={TIMEZONES} />
            <SelectField label="Frequency" value={editForm.frequency} onChange={event => setEditForm(current => ({ ...current, frequency: event.target.value }))} options={[{ id: '', label: 'Once' }, { id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }]} />
            <button type="submit" hidden />
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.action === 'publish' ? 'Publicar agora?' : confirm?.action === 'cancel' ? 'Cancel schedule?' : 'Delete schedule?'}
        message={
          confirm?.action === 'publish'
            ? 'The video will be published immediately. Without a connected integration, publishing is simulated and labeled.'
            : confirm?.action === 'cancel'
              ? 'The schedule will be marked as canceled.'
              : 'The schedule will be permanently removed.'
        }
        confirmLabel={confirm?.action === 'publish' ? 'Publicar' : confirm?.action === 'cancel' ? 'Cancel schedule' : 'Delete'}
        danger={confirm?.action !== 'publish'}
        busy={Boolean(busyId)}
        onCancel={() => setConfirm(null)}
        onConfirm={runAction}
      />
    </div>
  )
}

// Card resumido da visão geral.
export function ChannelScheduleCard({ channel, publications = [], onOpen, notify = () => {} }) {
  const upcoming = sortByDate(publications.filter(publication => publication.channelId === channel.id && publication.status === 'scheduled'))
  const next = upcoming[0] || null
  return (
    <section className="card channel-card">
      <div className="section-title">
        <h2><I.calendar /> Sistema de schedule</h2>
        <button className="btn" onClick={onOpen}><I.plus /> Schedule video</button>
      </div>
      {next ? (
        <div className="channel-next-schedule">
          <div className="channel-next-date">
            <b>{new Date(next.scheduledAt).getDate()}</b>
            <span>{new Date(next.scheduledAt).toLocaleDateString('en-US', { month: 'short' })}</span>
          </div>
          <div className="channel-next-info">
            <b>{next.video?.title || 'Video'}</b>
            <span>{formatInZone(next.scheduledAt, next.timezone)}</span>
            <small>{upcoming.length} schedule(s) futuro(s)</small>
          </div>
          <button className="icon-btn" aria-label="Ver schedules" onClick={onOpen}><I.chevronRight /></button>
        </div>
      ) : (
        <div className="calendar-empty">
          <I.calendar />
          <b>Agenda pronta para conectar</b>
          <span>No scheduled video localmente.</span>
          <button className="btn" onClick={onOpen} style={{ marginTop: 8 }}><I.plus /> Schedule video</button>
        </div>
      )}
      {next && (
        <div className="channel-upcoming-mini">
          {upcoming.slice(1, 3).map(publication => (
            <div key={publication.id}>
              <span>{formatInZone(publication.scheduledAt, publication.timezone)}</span>
              <b>{publication.video?.title || 'Video'}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function ChannelUpcomingCard({ channel, publications = [], onOpen }) {
  const upcoming = sortByDate(publications.filter(publication => publication.channelId === channel.id && publication.status === 'scheduled'))
  return (
    <section className="card channel-card">
      <div className="section-title"><h2>Upcoming publications</h2><button className="linklike" onClick={onOpen}>View schedule →</button></div>
      {upcoming.length === 0
        ? <div className="empty">Noa publicação agendada.</div>
        : (
          <div className="channel-upcoming-list">
            {upcoming.slice(0, 4).map(publication => (
              <div key={publication.id} className="channel-upcoming-row">
                <span className="channel-upcoming-dot" />
                <div>
                  <b>{publication.video?.title || 'Video'}</b>
                  <span>{formatInZone(publication.scheduledAt, publication.timezone)}</span>
                </div>
                <StatusBadge status={publication.status} />
              </div>
            ))}
          </div>
        )}
    </section>
  )
}
