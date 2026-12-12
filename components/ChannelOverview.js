'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { I } from './Icons'
import { ChannelVideos, ChannelSchedule, ChannelIdeas, ChannelAnalytics, ChannelSettings } from './ChannelTabs'

const PIPELINE = [['ideas', 'Ideas'], ['script', 'Script'], ['narration', 'Narration'], ['editing', 'Editing'], ['review', 'Review'], ['published', 'Published']]
const TABS = [
  ['overview', 'Overview', I.dash, 'Channel'],
  ['videos', 'Videos', I.play, 'Production'],
  ['shorts', 'Shorts', I.zap, 'Production'],
  ['ideas', 'Ideas', I.idea, 'Production'],
  ['schedule', 'Schedule', I.calendar, 'Publication'],
  ['analytics', 'Analytics', I.chart, 'Intelligence'],
  ['settings', 'Settings', I.gear, 'Management'],
]
const TAB_GROUPS = TABS.reduce((groups, item) => {
  const last = groups[groups.length - 1]
  if (last && last[0] === item[3]) last[1].push(item)
  else groups.push([item[3], [item]])
  return groups
}, [])
const formatNumber = value => value == null ? '—' : Number(value).toLocaleString('en-US')
const formatDate = value => value ? new Date(value).toLocaleDateString('en-US', { day: '2-digit', month: 'short' }) : 'No deadline'

export function ChannelOverview({ channelId, onClose, onEdit, notify }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('overview')

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    try {
      const response = await fetch(`/api/channels/${channelId}/overview`)
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Unable to load channel')
      setData(body)
    } catch (error) {
      notify('Error', error.message, 'warn')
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

  if (loading && !data) return <div className="channel-overview"><div className="channel-loading" role="status" aria-live="polite"><span className="spin" /> Loading channel overview…</div></div>
  if (!data) return null
  const { channel, ideas, narrations, ideaCounts, youtube } = data
  const activeIdeas = (ideaCounts.script || 0) + (ideaCounts.narracao || 0) + (ideaCounts.edicao || 0) + (ideaCounts.revisao || 0)

  const coverAlt = youtube?.thumbnail ? `Channel cover ${channel.name}` : ''
  const coverSmallAlt = youtube?.thumbnail ? `Channel thumbnail ${channel.name}` : ''

  return <div className="channel-overview">
    <div className="channel-overview-head"><button className="btn btn-ghost" onClick={onClose}>← Channels</button><div className="channel-head-main"><div className="channel-cover">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt={coverAlt} /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><h1>{channel.name} <span className={`badge ${channel.status === 'ativo' ? 'lime' : ''}`}>{channel.status}</span></h1><p className="sub">Niche: {channel.niche || 'No niche'} <i /> Status: {channel.status}</p></div></div><div className="channel-head-actions">{channel.platform === 'youtube' && channel.connectionStatus === 'connected' && <span className="badge green"><I.checkCircle /> Google connected</span>}{channel.platform === 'youtube' && channel.connectionStatus === 'expired' && <span className="badge amber" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><I.alert /> Token expired — reconnect</span>}{channel.platform === 'youtube' && channel.connectionStatus !== 'connected' && <button className="btn" onClick={() => { window.location.href = `/api/oauth/google/start?returnTo=${encodeURIComponent(`/canais?canal=${channel.id}`)}&channel=${channel.id}` }}><I.google /> {channel.connectionStatus === 'expired' ? 'Reconnect Google' : 'Connect Google'}</button>}{channel.youtubeUrl && <a className="btn" href={channel.youtubeUrl} target="_blank" rel="noopener noreferrer"><I.external /> View on YouTube</a>}<button className="btn" onClick={onEdit}><I.edit /> Edit channel</button><Link className="btn btn-primary" href={`/videos/postar?channelId=${channel.id}`}><I.plus /> New video</Link></div></div>
    <nav className="channel-tabs" ref={tabNavRef} role="tablist" aria-label="Channel sections" onKeyDown={handleTabNavKey}>{TAB_GROUPS.map(([group, items]) => <div key={group} className="channel-tabs-group"><span className="channel-tabs-group-label">{group}</span><div className="channel-tabs-group-row">{items.map(([key, label, Icon]) => <button key={key} role="tab" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} id={`ch-tab-${key}`} aria-controls={`ch-panel-${key}`} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}><Icon /> {label}</button>)}</div></div>)}</nav>
    <div role="tabpanel" id={`ch-panel-${tab}`} aria-labelledby={`ch-tab-${tab}`} tabIndex={0}>
    {tab === 'videos' ? <ChannelVideos channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'shorts' ? <ChannelVideos channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} shortsOnly />
      : tab === 'schedule' ? <ChannelSchedule channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'ideas' ? <ChannelIdeas channel={channel} data={data} notify={notify} onChanged={() => load({ silent: true })} />
      : tab === 'analytics' ? <ChannelAnalytics channel={channel} data={data} notify={notify} />
      : tab === 'settings' ? <ChannelSettings channel={channel} notify={notify} onChanged={() => load({ silent: true })} />
      : <div className="channel-columns">
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2>Channel</h2><button className="icon-btn" onClick={onEdit} aria-label="Edit channel"><I.edit /></button></div><div className="channel-profile"><div className="channel-cover small">{youtube?.thumbnail ? <img src={youtube.thumbnail} alt={coverSmallAlt} /> : <span>{channel.name.slice(0, 2).toUpperCase()}</span>}</div><div><b>{channel.name}</b><span>YouTube channel</span></div></div><dl className="channel-details"><div><dt>Category / Niche</dt><dd>{channel.niche || '—'}</dd></div><div><dt>Language</dt><dd>{channel.language}</dd></div><div><dt>YouTube URL</dt><dd>{channel.youtubeUrl || 'Not configured'}</dd></div><div><dt>Description</dt><dd>{channel.description || 'No description'}</dd></div></dl><div className="mini-stats"><div><b>{youtube ? formatNumber(youtube.videos) : '—'}</b><span>Published videos</span></div><div><b>{activeIdeas}</b><span>In production</span></div><div><b>{ideas.length}</b><span>Local ideas</span></div></div></section></div>
      <div className="channel-column channel-column-wide"><section className="card channel-card"><div className="section-title"><h2>Production</h2><Link href={`/ideas?channelId=${channel.id}`}>View all ideas</Link></div><div className="pipeline">{PIPELINE.map(([key, label]) => <div className="pipeline-row" key={key}><span className="pipeline-dot" /><b>{label}</b><span className="pipeline-count">{ideaCounts[key] || 0}</span></div>)}</div></section><section className="card channel-card"><div className="section-title"><h2>Production shortcuts</h2><span className="badge">from script to upload</span></div><div className="quick-actions"><Link className="btn" href={`/ideas?channelId=${channel.id}`}><I.idea /> New idea</Link><Link className="btn" href="/edicao-video"><I.film /> Video editor</Link><Link className="btn" href="/text-to-speech"><I.wave /> Voiceover</Link><Link className="btn btn-primary" href={`/videos/postar?channelId=${channel.id}`}><I.upload /> Upload video</Link></div><p className="data-note">Each step has its own screen; the idea follows the pipeline to publication.</p></section></div>
      <div className="channel-column"><section className="card channel-card"><div className="section-title"><h2>Schedule</h2><Link className="btn" href={`/videos/agendar?channelId=${channel.id}`}><I.plus /> Schedule video</Link></div>{(data.upcoming || []).length ? <ul className="ops-ch-mini">{(data.upcoming || []).slice(0, 4).map(pub => <li key={pub.id}><I.clock /><div><b>{pub.video?.title || 'Video'}</b><span>{formatDate(pub.scheduledAt)} · {new Date(pub.scheduledAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span></div></li>)}</ul> : <div className="calendar-empty"><I.calendar /><b>No scheduled video</b><span>Choose a video and set a date and time.</span></div>}<button className="btn btn-ghost ops-ch-inline-link" onClick={() => setTab('schedule')}>View full schedule →</button></section><section className="card channel-card"><div className="section-title"><h2>Metrics <small>(YouTube connected)</small></h2></div><div className="analytics-grid"><div><b>{youtube ? formatNumber(youtube.views) : '—'}</b><span>Views</span></div><div><b>{youtube ? formatNumber(youtube.subscribers) : '—'}</b><span>Subscribers</span></div><div><b>{formatNumber(narrations.length)}</b><span>Voiceovers</span></div><div><b>{formatNumber(ideaCounts.publicado || 0)}</b><span>Published</span></div></div>{!youtube && <p className="data-note">Connect the channel to Google to unlock analytics and real publishing.</p>}</section></div>
    </div>}
    </div>
  </div>
}
