'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  PageHeader, InfoNote, TextField, SelectField, Segmented,
  ConfirmDialog, PlatformBadge, StatusBadge, Skeleton,
} from '@/components/system'
import { VIDEO_CATEGORIES, VISIBILITIES, PLATFORM_MAP } from '@/lib/constants'
import { apiGet, apiPost, apiPut, uploadFile, formatError } from '@/lib/client'
import { formatBytes, formatDuration } from '@/lib/format'
import { preferredChannelId } from '@/lib/channel-defaults'

const emptyForm = {
  channelId: '',
  title: '',
  description: '',
  caption: '',
  hashtags: '',
  category: '',
  tags: '',
  visibility: 'private',
  contentType: 'normal',
  madeForKids: '',
  publish: 'draft',
}

function durationOf(file) {
  return new Promise(resolve => {
    try {
      const url = URL.createObjectURL(file)
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.onloadedmetadata = () => {
        URL.revokeObjectURL(url)
        resolve({ durationMs: Math.round((video.duration || 0) * 1000) || null, width: video.videoWidth || null, height: video.videoHeight || null })
      }
      video.onerror = () => { URL.revokeObjectURL(url); resolve({ durationMs: null, width: null, height: null }) }
      video.src = url
    } catch { resolve({ durationMs: null, width: null, height: null }) }
  })
}

export function PostVideoForm({ notify = () => {} }) {
  const [channels, setChannels] = useState([])
  const [videos, setVideos] = useState([])
  const [integrations, setIntegrations] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState('upload')
  const [form, setForm] = useState(emptyForm)
  const [file, setFile] = useState(null)
  const [durationMs, setDurationMs] = useState(null)
  const [videoDimensions, setVideoDimensions] = useState({ width: null, height: null })
  const [existing, setExisting] = useState(null)
  const [coverUrl, setCoverUrl] = useState('')
  const [coverUploading, setCoverUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState({})
  const [confirmSimulation, setConfirmSimulation] = useState(false)
  const [pendingVideo, setPendingVideo] = useState(null)
  const [result, setResult] = useState(null)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef(null)
  const coverRef = useRef(null)

  useEffect(() => {
    let alive = true
    Promise.all([
      apiGet('/api/channels').catch(() => []),
      apiGet('/api/videos').catch(() => []),
      apiGet('/api/integrations').catch(() => null),
    ]).then(([channelList, videoList, integrationList]) => {
      if (!alive) return
      const safeChannels = Array.isArray(channelList) ? channelList : []
      setChannels(safeChannels)
      setVideos(Array.isArray(videoList) ? videoList : [])
      setIntegrations(integrationList)
      setForm(current => ({ ...current, channelId: current.channelId || preferredChannelId(safeChannels) }))
      setLoading(false)
    })
    return () => { alive = false }
  }, [])

  const channel = useMemo(() => channels.find(item => item.id === form.channelId) || null, [channels, form.channelId])
  const platform = channel ? PLATFORM_MAP[channel.platform] || null : null

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  const chooseFile = async selected => {
    if (!selected) return
    setFile(selected)
    setErrors(current => ({ ...current, file: undefined }))
    setUploadProgress(0)
    const metadata = await durationOf(selected)
    setDurationMs(metadata.durationMs)
    setVideoDimensions({ width: metadata.width, height: metadata.height })
  }

  const onDrop = event => {
    event.preventDefault()
    setDrag(false)
    const selected = event.dataTransfer?.files?.[0]
    if (selected) chooseFile(selected)
  }

  const uploadCover = async selected => {
    if (!selected) return
    setCoverUploading(true)
    try {
      const uploaded = await uploadFile(selected, 'image')
      setCoverUrl(uploaded.url)
      notify('Capa enviada', uploaded.name)
    } catch (error) {
      notify('Thumbnail upload failed', formatError(error), 'warn')
    } finally {
      setCoverUploading(false)
    }
  }

  const selectExisting = id => {
    const video = videos.find(item => item.id === id) || null
    setExisting(video)
    if (!video) return
    setForm(current => ({
      ...current,
      title: video.title || '',
      description: video.description || '',
      caption: video.caption || '',
      hashtags: video.hashtags || '',
      category: video.category || '',
      tags: video.tags || '',
      visibility: video.visibility || 'private',
      contentType: video.contentType || 'normal',
      madeForKids: video.madeForKids ? 'yes' : '',
    }))
    setCoverUrl(video.thumbnailUrl || '')
    setDurationMs(video.durationMs || null)
    setVideoDimensions({ width: video.width || null, height: video.height || null })
  }

  const validate = () => {
    const next = {}
    if (!form.channelId) next.channelId = 'Select a channel.'
    if (!form.title.trim()) next.title = 'Informe um title para o video.'
    if (mode === 'upload' && !file) next.file = 'Upload a video file.'
    if (mode === 'existing' && !existing) next.existing = 'Select a video da library.'
    const likelyShort = videoDimensions.width && videoDimensions.height && videoDimensions.height >= videoDimensions.width && durationMs && durationMs <= 180000
    if (!['normal', 'short'].includes(form.contentType)) next.contentType = 'Escolha entre video normal e Short.'
    if (form.contentType === 'normal' && likelyShort) next.contentType = 'Este arquivo é vertical e curto. Escolha Short ou envie um video horizontal/mais longo para publicar como video normal.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const buildPayload = extra => ({
    channelId: form.channelId,
    title: form.title.trim(),
    description: form.description.trim(),
    caption: form.caption.trim(),
    hashtags: form.hashtags.trim(),
    category: form.category || null,
    tags: form.tags.trim(),
    visibility: form.visibility,
    contentType: form.contentType,
    madeForKids: form.madeForKids === 'yes',
    thumbnailUrl: coverUrl || null,
    durationMs,
    width: videoDimensions.width,
    height: videoDimensions.height,
    ...extra,
  })

  const submit = async ({ allowSimulation = false } = {}) => {
    if (submitting || uploading) return
    if (!validate()) return
    if (form.publish === 'publish' && channel?.connectionStatus !== 'connected' && !allowSimulation) {
      setConfirmSimulation(true)
      return
    }

    setSubmitting(true)
    setErrors({})
    try {
      let video
      if (mode === 'upload') {
        setUploading(true)
        const uploaded = await uploadFile(file, 'video', setUploadProgress)
        setUploading(false)
        video = await apiPost('/api/videos', buildPayload({
          fileUrl: uploaded.url,
          format: uploaded.format,
          sizeBytes: uploaded.size,
          source: 'upload',
          status: 'draft',
        }))
      } else {
        video = await apiPut(`/api/videos/${existing.id}`, buildPayload({ source: existing.source || 'upload' }))
      }

      if (form.publish === 'publish') {
        try {
          const publication = await apiPost('/api/publications', {
            videoId: video.id,
            channelId: form.channelId,
            publishNow: true,
            allowSimulation,
          })
          setResult({ video, publication: publication.publication, simulated: publication.simulated, message: publication.message })
          notify(publication.simulated ? 'Simulated publishing' : 'Video published', publication.message, publication.simulated ? 'warn' : 'ok')
        } catch (error) {
          if (error.status === 409 && error.data?.requiresConfirmation) {
            setPendingVideo(video)
            setConfirmSimulation(true)
            notify('Channel desconectado', error.message, 'warn')
            return
          }
          throw error
        }
      } else {
        setResult({ video, draft: true })
        notify('Draft saved', 'The video is in the library and can be scheduled.', 'ok')
      }
    } catch (error) {
      notify('Unable to save', formatError(error), 'warn')
    } finally {
      setSubmitting(false)
      setUploading(false)
    }
  }

  const confirmAndPublish = async () => {
    setConfirmSimulation(false)
    if (pendingVideo) {
      const video = pendingVideo
      setPendingVideo(null)
      setSubmitting(true)
      try {
        const publication = await apiPost('/api/publications', {
          videoId: video.id,
          channelId: form.channelId,
          publishNow: true,
          allowSimulation: true,
        })
        setResult({ video, publication: publication.publication, simulated: publication.simulated, message: publication.message })
        notify(publication.simulated ? 'Simulated publishing' : 'Video published', publication.message, publication.simulated ? 'warn' : 'ok')
      } catch (error) {
        notify('Unable to publicar', formatError(error), 'warn')
      } finally {
        setSubmitting(false)
      }
      return
    }
    submit({ allowSimulation: true })
  }

  const reset = () => {
    setResult(null)
    setFile(null)
    setExisting(null)
    setDurationMs(null)
    setVideoDimensions({ width: null, height: null })
    setCoverUrl('')
    setForm({ ...emptyForm, channelId: preferredChannelId(channels) })
    setUploadProgress(0)
    setErrors({})
    if (fileRef.current) fileRef.current.value = ''
    if (coverRef.current) coverRef.current.value = ''
  }

  const title = form.title || (existing?.title || 'Title do video')
  const description = form.description || existing?.description || 'A description aparecerá aqui conforme você preenche o formulário.'
  const tagList = String(form.tags || existing?.tags || '').split(',').map(tag => tag.trim()).filter(Boolean)

  if (loading) {
    return (
      <>
        <PageHeader title="Postar videos" subtitle="Loading canais e library…" />
        <div className="video-workbench">
          <div className="video-form-card"><Skeleton rows={9} /></div>
          <div className="video-preview-card"><Skeleton rows={5} /></div>
        </div>
      </>
    )
  }

  if (result) {
    const simulated = result.simulated || result.video?.simulated
    return (
      <>
        <PageHeader title={result.draft ? 'Draft saved' : 'Publishing complete'} subtitle="Review the result and next step." />
        <section className="sys-card" style={{ maxWidth: 720, margin: '0 auto', textAlign: 'center', padding: '34px 24px' }}>
          <span className="sys-empty-icon" style={{ margin: '0 auto 14px', width: 58, height: 58, color: '#4ade80', borderColor: 'rgba(74,222,128,.25)', background: 'rgba(74,222,128,.08)' }}><I.checkCircle /></span>
          <h2 style={{ fontSize: 19, marginBottom: 6 }}>{result.draft ? 'Draft saved' : simulated ? 'Simulated publishing' : 'Video published'}</h2>
          <p className="dim" style={{ maxWidth: 520, margin: '0 auto 16px', lineHeight: 1.6 }}>
            {result.draft
              ? 'The video was saved to the library. You can schedule or publish it whenever you want.'
              : result.message || 'The publication was processed.'}
          </p>
          {simulated && (
            <InfoNote tone="warn" icon={I.alert} className="mb-16">
              This was a simulated publication. Real publishing requires OAuth credentials configured on the server.
            </InfoNote>
          )}
          {!simulated && result.publication?.externalId && (
            <div className="mt-12"><a className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} href={`https://youtu.be/${result.publication.externalId}`} target="_blank" rel="noopener noreferrer"><I.external /> Open video no YouTube</a></div>
          )}
          <div className="result-meta" style={{ textAlign: 'left' }}>
            <div><span>Video</span><b>{result.video?.title}</b></div>
            <div><span>Channel</span><b>{channel?.name || '—'}</b></div>
            <div><span>Status</span><b>{result.draft ? 'Draft' : simulated ? 'Simulado' : 'Published'}</b></div>
            <div><span>Visibilidade</span><b>{VISIBILITIES.find(item => item.id === form.visibility)?.label || form.visibility}</b></div>
          </div>
          <div className="result-actions" style={{ marginTop: 18, justifyContent: 'center' }}>
            {result.draft && <Link className="btn btn-primary" href={`/videos/agendar?videoId=${result.video?.id || ''}`}><I.calendar /> Schedule this video</Link>}
            <Link className="btn" href="/videos/agendar"><I.clock /> View schedules</Link>
            <button className="btn" onClick={reset}><I.plus /> Upload outro video</button>
          </div>
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Postar videos"
        subtitle="Upload a file or use a video from the library, review the metadata, and publish with validation."
        actions={<Link href="/videos/agendar" className="btn"><I.calendar /> Schedule videos</Link>}
      />

      {integrations?.youtube && (
        <InfoNote tone={integrations.youtube.oauth ? 'good' : 'warn'} icon={I.shield} className="mb-16">
          <strong>Publishing: </strong>
          {integrations.youtube.oauth
            ? 'OAuth do YouTube configurado no servidor. O envio real será tentado ao publicar.'
            : 'No OAuth configurado, a publicação é simulada e identificada como demonstração. Noa chave é exposta no navegador.'}
        </InfoNote>
      )}

      <div className="video-workbench">
        <section className="video-form-card">
          <div className="sys-card-head" style={{ marginTop: 0 }}>
            <h2><I.upload /> Content</h2>
            <Segmented
              ariaLabel="Origem do video"
              value={mode}
              onChange={next => { setMode(next); setErrors({}) }}
              options={[{ id: 'upload', label: 'Upload' }, { id: 'existing', label: 'Library' }]}
            />
          </div>

          {mode === 'upload' ? (
            <div className="field">
              <label>Video file <b className="sys-req">*</b></label>
              <div
                className={`upload-zone ${drag ? 'is-drag' : ''}`}
                onDragOver={event => { event.preventDefault(); setDrag(true) }}
                onDragLeave={() => setDrag(false)}
                onDrop={onDrop}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,video/x-msvideo,video/x-matroska"
                  onChange={event => chooseFile(event.target.files?.[0])}
                  aria-label="Select video file"
                />
                <I.upload />
                <b>{file ? file.name : 'Drag a video here or click to select'}</b>
                <span>{file ? `${formatBytes(file.size)}${durationMs ? ` · ${formatDuration(durationMs)}` : ''}` : 'MP4, MOV, WEBM, AVI ou MKV · até 1 GB neste ambiente'}</span>
              </div>
              {file && (
                <>
                  <div className="upload-file">
                    <I.film />
                    <span>{file.name}</span>
                    <button type="button" aria-label="Remove file" onClick={() => { setFile(null); setDurationMs(null); setUploadProgress(0); if (fileRef.current) fileRef.current.value = '' }}><I.x /></button>
                  </div>
                  {uploading && (
                    <div className="upload-progress">
                      <small><span>Uploading file…</span><b>{uploadProgress}%</b></small>
                      <div className="progress"><i style={{ width: `${uploadProgress}%` }} /></div>
                    </div>
                  )}
                </>
              )}
              {errors.file && <small className="sys-field-error">{errors.file}</small>}
            </div>
          ) : (
            <div className="field">
              <label>Video da library <b className="sys-req">*</b></label>
              <select className="input" value={existing?.id || ''} onChange={event => selectExisting(event.target.value)} aria-label="Select video from library">
                <option value="">Select a video</option>
                {videos.map(video => (
                  <option key={video.id} value={video.id}>{video.title} · {video.status}</option>
                ))}
              </select>
              {errors.existing && <small className="sys-field-error">{errors.existing}</small>}
              {existing && (
                <div className="upload-file" style={{ marginTop: 8 }}>
                  <I.film />
                  <span>{existing.title}</span>
                  <StatusBadge status={existing.status} />
                </div>
              )}
              {videos.length === 0 && <small className="sys-hint">No video in the library. Use the Upload tab to add the first one.</small>}
            </div>
          )}

          <div className="video-form-grid">
            <SelectField className="is-full" label="Channel" required value={form.channelId} onChange={event => set('channelId', event.target.value)} placeholder="Select the channel" options={channels.map(item => ({ id: item.id, label: `${item.name} · ${PLATFORM_MAP[item.platform]?.label || item.platform}` }))} error={errors.channelId} hint={channel ? `Connection status: ${channel.connectionStatus === 'connected' ? 'conectado' : 'desconectado'}` : undefined} />
            <TextField className="is-full" label="Title" required value={form.title} onChange={event => set('title', event.target.value)} placeholder="A clear and specific title" error={errors.title} hint={`${form.title.length}/100 caracteres`} maxLength={100} />
            <TextField className="is-full" as="textarea" rows={4} label="Description" value={form.description} onChange={event => set('description', event.target.value)} placeholder="Descreva o video, inclua contexto e chamadas para ação." />
            <TextField className="is-full" as="textarea" rows={2} label="Caption / CTA" value={form.caption} onChange={event => set('caption', event.target.value)} placeholder="Ex.: Siga o canal para mais conteúdos como este." />
            <TextField label="Hashtags" value={form.hashtags} onChange={event => set('hashtags', event.target.value)} placeholder="#conteudo #curiosidades" />
            <TextField label="Tags" value={form.tags} onChange={event => set('tags', event.target.value)} placeholder="comma-separated" hint="Used for search and publishing." />
            <SelectField label="Category" value={form.category} onChange={event => set('category', event.target.value)} placeholder="No categoria" options={VIDEO_CATEGORIES} />
            <SelectField label="Visibilidade" value={form.visibility} onChange={event => set('visibility', event.target.value)} options={VISIBILITIES.map(item => ({ id: item.id, label: item.label }))} />
            <SelectField className="is-full" label="Content type" required value={form.contentType} onChange={event => set('contentType', event.target.value)} options={[{ id: 'normal', label: 'Standard video' }, { id: 'short', label: 'Short' }]} error={errors.contentType} hint="Escolha antes de publicar. Arquivos verticais curtos devem ser enviados como Short." />
            <SelectField label="Content para crianças" value={form.madeForKids} onChange={event => set('madeForKids', event.target.value)} options={[{ id: '', label: 'Not set (default)' }, { id: 'no', label: 'Not made for kids' }, { id: 'yes', label: 'Made for kids (COPPA)' }]} hint="Definir como 'para crianças' habilita proteções especiais no YouTube." />
          </div>

          <div className="field">
            <label>Capa do video</label>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={() => coverRef.current?.click()} disabled={coverUploading}>
                {coverUploading ? <span className="spin" /> : <I.image />} {coverUrl ? 'Trocar capa' : 'Upload capa'}
              </button>
              {coverUrl && <span className="upload-file" style={{ padding: '6px 9px' }}><I.check /> Capa enviada <button type="button" aria-label="Remover capa" onClick={() => setCoverUrl('')}><I.x /></button></span>}
              <input ref={coverRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={event => uploadCover(event.target.files?.[0])} />
            </div>
            <small className="sys-hint">JPG, PNG ou WEBP até 10 MB. No capa, a plataforma pode gerar automaticamente.</small>
          </div>

          <div className="sys-card-head" style={{ marginTop: 8 }}>
            <h2><I.send /> Publishing</h2>
          </div>
          <Segmented
            ariaLabel="Action de publicação"
            value={form.publish}
            onChange={next => set('publish', next)}
            options={[{ id: 'draft', label: 'Save draft' }, { id: 'publish', label: 'Publish now' }]}
          />

          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-ghost" onClick={reset} disabled={submitting}>Limpar</button>
            <button type="button" className="btn btn-primary" onClick={() => submit()} disabled={submitting || uploading}>
              {submitting || uploading ? <span className="spin" /> : form.publish === 'publish' ? <I.send /> : <I.save />}
              {form.publish === 'publish' ? 'Publish video' : 'Save draft'}
            </button>
          </div>
        </section>

        <aside className="video-preview-card">
          <div className="sys-card-head" style={{ marginTop: 0 }}>
            <h2><I.eye /> Prévia</h2>
            {platform && <PlatformBadge platform={platform.id} label={platform.label} />}
          </div>
          <div className="video-preview-media">
            {coverUrl
              ? <img src={coverUrl} alt="Prévia da capa do video" />
              : <span className="sys-empty-icon"><I.film /></span>}
          </div>
          <div className="video-preview-body">
            <h3>{title}</h3>
            <p>{description}</p>
            <div className="video-preview-tags">
              {tagList.slice(0, 6).map(tag => <span key={tag}>{tag}</span>)}
              {form.hashtags && <span>{form.hashtags}</span>}
            </div>
            <div className="chat-context-list" style={{ marginTop: 12 }}>
              <div><span>Channel</span><b>{channel?.name || '—'}</b></div>
              <div><span>Visibilidade</span><b>{VISIBILITIES.find(item => item.id === form.visibility)?.label || '—'}</b></div>
              <div><span>Para crianças</span><b>{form.madeForKids === 'yes' ? 'Sim (COPPA)' : form.madeForKids === 'no' ? 'Não' : 'Não marcado'}</b></div>
              <div><span>Action</span><b>{form.publish === 'publish' ? 'Publish now' : 'Save draft'}</b></div>
              <div><span>Duração</span><b>{durationMs ? formatDuration(durationMs) : '—'}</b></div>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmSimulation}
        title="Publicar em modo demonstração?"
        message={`O canal “${channel?.name || ''}” não está conectado com credenciais válidas. A publicação será simulada e marcada como demonstração; nenhum video será enviado à plataforma real.`}
        confirmLabel="Publicar simulado"
        busy={submitting}
        onCancel={() => setConfirmSimulation(false)}
        onConfirm={confirmAndPublish}
      />
    </>
  )
}
