'use client'
import { useEffect, useState } from 'react'
import { I } from '@/components/Icons'
import { StatusBadge, ConfirmDialog } from '@/components/system'
import { apiGet, apiPost, apiDelete, formatError } from '@/lib/client'
import { compactNumber, formatDate, formatDuration } from '@/lib/format'

function youtubeUrl(video) {
  return video.externalId ? `https://youtu.be/${video.externalId}` : null
}

export function ChannelVideosPanel({ channel, videos = [], reload = () => {}, notify = () => {}, onSchedule }) {
  const [youtube, setYoutube] = useState(null)
  const [youtubeLoading, setYoutubeLoading] = useState(true)
  const [youtubeError, setYoutubeError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [confirm, setConfirm] = useState(null)

  const channelVideos = videos.filter(video => video.channelId === channel.id)

  useEffect(() => {
    let alive = true
    setYoutubeLoading(true)
    setYoutubeError('')
    apiGet(`/api/channels/${channel.id}/youtube`)
      .then(data => { if (alive) setYoutube(data) })
      .catch(error => { if (alive) setYoutubeError(formatError(error)) })
      .finally(() => { if (alive) setYoutubeLoading(false) })
    return () => { alive = false }
  }, [channel.id])

  const runAction = async () => {
    if (!confirm) return
    const { video, action } = confirm
    setBusyId(video.id)
    try {
      if (action === 'publish') {
        const result = await apiPost('/api/publications', {
          videoId: video.id,
          channelId: channel.id,
          publishNow: true,
          allowSimulation: true,
        })
        notify(result.simulated ? 'Simulated publishing' : 'Video published', result.message, result.simulated ? 'warn' : 'ok')
      } else {
        await apiDelete(`/api/videos/${video.id}`)
        notify('Video removed', video.title)
      }
      reload()
    } catch (error) {
      notify('Action did not complete', formatError(error), 'warn')
    } finally {
      setBusyId('')
      setConfirm(null)
    }
  }

  const published = channelVideos.filter(video => video.status === 'published').length
  const drafts = channelVideos.filter(video => video.status === 'draft').length

  return (
    <div className="channel-tab-stack">
      <section className="card channel-card">
        <div className="section-title">
          <h2><I.film /> Channel library</h2>
          <span className="dim">{channelVideos.length} video(s) · {drafts} draft(s) · {published} published</span>
        </div>

        {channelVideos.length === 0 && (
          <div className="channel-empty-inline">
            <I.film />
            <div><b>No videos in the library</b><span>Use the “Upload video” card above to upload the first file.</span></div>
          </div>
        )}

        <div className="channel-video-list">
          {channelVideos.map(video => {
            const url = youtubeUrl(video)
            return (
              <div className="channel-video-row" key={video.id}>
                <div className="channel-video-thumb">
                  {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" /> : <I.film />}
                  {video.durationMs ? <span>{formatDuration(video.durationMs)}</span> : null}
                </div>
                <div className="channel-video-info">
                  <b>{video.title}</b>
                  <span>{formatDate(video.createdAt)} · {video.visibility === 'public' ? 'Public' : video.visibility === 'unlisted' ? 'Unlisted' : 'Private'}</span>
                  <small>
                    <StatusBadge status={video.status} />
                    {video.simulated && <span className="badge amber">demo</span>}
                    {video.format && <span className="badge">{video.format}</span>}
                  </small>
                </div>
                <div className="channel-row-actions">
                  {url && <a className="icon-btn" href={url} target="_blank" rel="noopener noreferrer" aria-label="Ver no YouTube"><I.external /></a>}
                  {video.status !== 'published' && (
                    <>
                      <button className="icon-btn" aria-label="Schedule video" onClick={() => onSchedule(video.id)} disabled={busyId === video.id}><I.calendar /></button>
                      <button className="icon-btn" aria-label="Publicar agora" onClick={() => setConfirm({ video, action: 'publish' })} disabled={busyId === video.id}><I.play /></button>
                    </>
                  )}
                  <button className="icon-btn" aria-label="Delete video" onClick={() => setConfirm({ video, action: 'delete' })} disabled={busyId === video.id}><I.trash /></button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="card channel-card">
        <div className="section-title">
          <h2><I.play /> Videos no YouTube</h2>
          <span className="dim">Last 12</span>
        </div>
        {youtubeLoading && <div className="channel-loading-inline"><span className="spin" /> Consultando YouTube…</div>}
        {!youtubeLoading && youtubeError && (
          <p className="data-note">{youtubeError} Connect the channel to Google to import real videos.</p>
        )}
        {!youtubeLoading && !youtubeError && youtube?.videos?.length === 0 && (
          <p className="dim">The channel has no public videos returned by the API.</p>
        )}
        {!youtubeLoading && !youtubeError && youtube?.videos?.length > 0 && (
          <div className="channel-video-list">
            {youtube.videos.map(video => (
              <div className="channel-video-row" key={video.id}>
                <div className="channel-video-thumb">
                  {video.thumbnail ? <img src={video.thumbnail} alt="" /> : <I.film />}
                </div>
                <div className="channel-video-info">
                  <b>{video.title}</b>
                  <span>{video.publishedAt ? formatDate(video.publishedAt) : '—'}</span>
                  <small className="channel-video-stats">
                    <span><I.eye /> {compactNumber(video.views)}</span>
                    <span><I.heart /> {compactNumber(video.likes)}</span>
                    <span><I.message /> {compactNumber(video.comments)}</span>
                  </small>
                </div>
                <div className="channel-row-actions">
                  <a className="icon-btn" href={`https://youtu.be/${video.id}`} target="_blank" rel="noopener noreferrer" aria-label="Open video on YouTube"><I.external /></a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.action === 'publish' ? 'Publish video now?' : 'Delete video?'}
        message={
          confirm?.action === 'publish'
            ? 'O video será publicado imediatamente. Se o canal não estiver conectado, a publicação será simulada e identificada como demo.'
            : 'The video and its schedules will be permanently removed.'
        }
        confirmLabel={confirm?.action === 'publish' ? 'Publicar' : 'Delete'}
        danger={confirm?.action !== 'publish'}
        busy={Boolean(busyId)}
        onCancel={() => setConfirm(null)}
        onConfirm={runAction}
      />
    </div>
  )
}
