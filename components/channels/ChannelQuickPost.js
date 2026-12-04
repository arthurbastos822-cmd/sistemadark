'use client'
import { useRef, useState } from 'react'
import { I } from '@/components/Icons'
import { ConfirmDialog } from '@/components/system'
import { apiPost, uploadFile, formatError } from '@/lib/client'
import { formatBytes } from '@/lib/format'

const VISIBILITIES = [
  { id: 'private', label: 'Privado' },
  { id: 'unlisted', label: 'Não listado' },
  { id: 'public', label: 'Público' },
]

// Card de publicação rápida usado na visão geral e na aba Vídeos.
// Cria um vídeo de verdade na biblioteca e, se pedido, publica na hora.
export function ChannelQuickPost({ channel, notify = () => {}, onChanged = () => {}, onOpenSchedule, compact = false }) {
  const fileRef = useRef(null)
  const [file, setFile] = useState(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [visibility, setVisibility] = useState('private')
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState('')
  const [drag, setDrag] = useState(false)
  const [confirmSimulation, setConfirmSimulation] = useState(null)

  const chooseFile = selected => {
    if (!selected) return
    setFile(selected)
    setProgress(0)
  }

  const reset = () => {
    setFile(null)
    setTitle('')
    setDescription('')
    setVisibility('private')
    setProgress(0)
    if (fileRef.current) fileRef.current.value = ''
  }

  const save = async ({ publish, allowSimulation = false } = {}) => {
    if (busy) return
    if (!file) return notify('Selecione um vídeo', 'Envie um arquivo de vídeo para continuar.', 'warn')
    if (!title.trim()) return notify('Título obrigatório', 'Dê um título ao vídeo antes de salvar.', 'warn')

    setBusy(publish ? 'publish' : 'draft')
    try {
      const uploaded = await uploadFile(file, 'video', setProgress)
      const video = await apiPost('/api/videos', {
        channelId: channel.id,
        title: title.trim(),
        description: description.trim(),
        visibility,
        fileUrl: uploaded.url,
        format: uploaded.format,
        sizeBytes: uploaded.size,
        source: 'upload',
        status: 'draft',
      })

      if (!publish) {
        notify('Rascunho salvo', 'O vídeo está na biblioteca do canal e pode ser agendado.')
        reset()
        onChanged()
        return
      }

      try {
        const result = await apiPost('/api/publications', {
          videoId: video.id,
          channelId: channel.id,
          publishNow: true,
          allowSimulation,
        })
        notify(
          result.simulated ? 'Publicação simulada' : 'Vídeo publicado',
          result.message || 'A publicação foi processada.',
          result.simulated ? 'warn' : 'ok',
        )
        reset()
        onChanged()
      } catch (error) {
        if (error.status === 409 && error.data?.requiresConfirmation) {
          setConfirmSimulation({ video })
          notify('Canal desconectado', error.message, 'warn')
          return
        }
        throw error
      }
    } catch (error) {
      notify('Não foi possível salvar', formatError(error), 'warn')
    } finally {
      setBusy('')
      setProgress(0)
    }
  }

  const confirmPublish = async () => {
    const pending = confirmSimulation
    setConfirmSimulation(null)
    if (!pending) return
    setBusy('publish')
    try {
      const result = await apiPost('/api/publications', {
        videoId: pending.video.id,
        channelId: channel.id,
        publishNow: true,
        allowSimulation: true,
      })
      notify(
        result.simulated ? 'Publicação simulada' : 'Vídeo publicado',
        result.message || 'A publicação foi processada.',
        result.simulated ? 'warn' : 'ok',
      )
      reset()
      onChanged()
    } catch (error) {
      notify('Não foi possível publicar', formatError(error), 'warn')
    } finally {
      setBusy('')
    }
  }

  const disabled = Boolean(busy) || !file || !title.trim()

  return (
    <div className={`channel-quick-post ${compact ? 'is-compact' : ''}`}>
      <div className="channel-quick-post-grid">
        <button
          type="button"
          className={`channel-upload ${drag ? 'is-drag' : ''} ${file ? 'has-file' : ''}`}
          onClick={() => fileRef.current?.click()}
          onDragOver={event => { event.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={event => {
            event.preventDefault()
            setDrag(false)
            chooseFile(event.dataTransfer?.files?.[0])
          }}
          aria-label="Selecionar arquivo de vídeo"
        >
          <input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-msvideo,video/x-matroska"
            hidden
            onChange={event => chooseFile(event.target.files?.[0])}
          />
          {file ? <I.film /> : <I.upload />}
          <b>{file ? file.name : 'Thumbnail do vídeo'}</b>
          <span>{file ? formatBytes(file.size) : 'MP4, MOV ou WEBM'}</span>
        </button>

        <div className="channel-quick-fields">
          <label>
            <span>Título do vídeo *</span>
            <input className="input" value={title} onChange={event => setTitle(event.target.value)} placeholder="Digite o título do vídeo…" maxLength={100} />
          </label>
          <label>
            <span>Descrição</span>
            <textarea className="input" rows={compact ? 2 : 3} value={description} onChange={event => setDescription(event.target.value)} placeholder="Digite a descrição do vídeo…" />
          </label>
          <div className="channel-quick-row">
            <select className="input" value={visibility} onChange={event => setVisibility(event.target.value)} aria-label="Visibilidade do vídeo">
              {VISIBILITIES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <div className="channel-quick-actions">
              <button type="button" className="btn" onClick={() => save({ publish: false })} disabled={disabled || busy === 'publish'}>
                {busy === 'draft' ? <span className="spin" /> : <I.save />} Salvar rascunho
              </button>
              <button type="button" className="btn btn-primary" onClick={() => save({ publish: true })} disabled={disabled || busy === 'draft'}>
                {busy === 'publish' ? <span className="spin" /> : <I.send />} Publicar vídeo
              </button>
            </div>
          </div>
          {busy === 'publish' && progress > 0 && progress < 100 && (
            <div className="channel-upload-progress">
              <small><span>Enviando arquivo…</span><b>{progress}%</b></small>
              <div className="progress"><i style={{ width: `${progress}%` }} /></div>
            </div>
          )}
          <div className="channel-quick-foot">
            <span className="dim">{channel.connectionStatus === 'connected' ? 'Canal conectado: publicação real habilitada.' : 'Canal desconectado: a publicação será simulada e identificada.'}</span>
            {onOpenSchedule && <button type="button" className="linklike" onClick={onOpenSchedule}><I.calendar /> Agendar em vez de publicar</button>}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmSimulation)}
        title="Publicar em modo demonstração?"
        message={`O canal “${channel.name}” não está conectado com credenciais válidas. A publicação será simulada e marcada como demonstração; nenhum vídeo será enviado à plataforma real.`}
        confirmLabel="Publicar simulado"
        busy={busy === 'publish'}
        onCancel={() => setConfirmSimulation(null)}
        onConfirm={confirmPublish}
      />
    </div>
  )
}
