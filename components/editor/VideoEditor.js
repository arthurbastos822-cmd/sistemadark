'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  PageHeader, SectionCard, StatusBadge, InfoNote, EmptyState, ErrorState,
  Skeleton, TextField, SelectField, Modal, ConfirmDialog, PlatformBadge,
} from '@/components/system'
import {
  ASPECT_RATIOS, NARRATION_TONES, NARRATION_TYPES, MUSIC_OPTIONS, SUBTITLE_STYLES,
  EDIT_STAGES, VISIBILITIES, VIDEO_CATEGORIES,
} from '@/lib/constants'
import { apiGet, apiPost, apiPut, apiDelete, formatError, readQuery } from '@/lib/client'
import { formatBytes, formatDuration, relativeTime } from '@/lib/format'

const DEFAULT_SETTINGS = {
  aspectRatio: '9:16',
  duration: 45,
  scenes: 5,
  tone: 'Misteriosa',
  narrationType: 'Narração IA',
  music: 'Suspense',
  musicVolume: 0.2,
  subtitles: 'Dinâmica',
  keywords: '',
  cta: 'Siga o canal para mais conteúdos como este.',
}

function stageLabel(status) {
  return EDIT_STAGES.find(stage => stage.id === status)?.label || 'Processando'
}

const STAGES = ['Briefing', 'Roteiro', 'Narração', 'Cenas', 'Renderização', 'Publicação']
const STAGE_LABEL = {
  draft: 'Aguardando geração',
  analyzing: 'Analisando estilo do canal',
  generating: 'Gerando — acompanhe o progresso',
  done: 'Pronto para revisão',
  failed: 'Falhou — revise o briefing',
  cancelled: 'Cancelado',
}

export function VideoEditor({ notify = () => {} }) {
  const [channels, setChannels] = useState([])
  const [assets, setAssets] = useState([])
  const [projects, setProjects] = useState([])
  const [libraryQuery, setLibraryQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [channelId, setChannelId] = useState('')
  const [theme, setTheme] = useState('')
  const [prompt, setPrompt] = useState('')
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [selectedAssets, setSelectedAssets] = useState([])
  const [project, setProject] = useState(null)
  const [style, setStyle] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [progress, setProgress] = useState(0)
  const [statusText, setStatusText] = useState('')
  const [genError, setGenError] = useState('')
  const [libraryBusy, setLibraryBusy] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveForm, setSaveForm] = useState({ title: '', description: '', hashtags: '', tags: '', category: '', visibility: 'private' })
  const [confirm, setConfirm] = useState(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const pollRef = useRef(null)
  const aliveRef = useRef(true)

  const channel = useMemo(() => channels.find(item => item.id === channelId) || null, [channels, channelId])

  const loadProjects = useCallback(async () => {
    try {
      const list = await apiGet('/api/video-projects')
      setProjects(Array.isArray(list) ? list : [])
    } catch { /* lista é secundária */ }
  }, [])

  const loadLibrary = useCallback(async query => {
    setLibraryBusy(true)
    try {
      const params = new URLSearchParams({ limit: '24' })
      if (query) params.set('query', query)
      const result = await apiGet(`/api/video-library?${params.toString()}`)
      setAssets(Array.isArray(result?.assets) ? result.assets : [])
    } catch (err) {
      notify('Biblioteca indisponível', formatError(err), 'warn')
    } finally {
      setLibraryBusy(false)
    }
  }, [notify])

  useEffect(() => {
    aliveRef.current = true
    Promise.all([
      apiGet('/api/channels').catch(() => []),
      apiGet('/api/video-projects').catch(() => []),
    ]).then(([channelList, projectList]) => {
      if (!aliveRef.current) return
      const safeChannels = Array.isArray(channelList) ? channelList : []
      setChannels(safeChannels)
      setProjects(Array.isArray(projectList) ? projectList : [])
      const query = readQuery()
      const queryChannel = query.get('channelId')
      setChannelId(queryChannel && safeChannels.some(item => item.id === queryChannel) ? queryChannel : safeChannels[0]?.id || '')
      setLoading(false)
    })
    loadLibrary('')
    return () => { aliveRef.current = false; if (pollRef.current) clearInterval(pollRef.current) }
  }, [loadLibrary])

  useEffect(() => {
    const timer = setTimeout(() => { loadLibrary(libraryQuery) }, 350)
    return () => clearTimeout(timer)
  }, [libraryQuery, loadLibrary])

  const setSetting = (key, value) => setSettings(current => ({ ...current, [key]: value }))

  const toggleAsset = asset => {
    setSelectedAssets(current => {
      const exists = current.some(item => item.id === asset.id)
      if (exists) return current.filter(item => item.id !== asset.id)
      return [...current, asset]
    })
  }

  const moveAsset = (index, direction) => {
    setSelectedAssets(current => {
      const next = [...current]
      const target = index + direction
      if (target < 0 || target >= next.length) return current
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  const buildSettings = () => ({
    ...settings,
    keywords: settings.keywords || '',
    libraryAssetIds: selectedAssets.map(asset => asset.id),
  })

  const ensureProject = async () => {
    if (project && project.channelId === channelId) return project
    if (!channelId) {
      notify('Selecione um canal', 'O projeto precisa de um canal para analisar o estilo.', 'warn')
      return null
    }
    const created = await apiPost('/api/video-projects', {
      channelId,
      title: theme.trim() || `Projeto · ${channel?.name || 'vídeo'}`,
      theme: theme.trim(),
      prompt: prompt.trim(),
      settings: buildSettings(),
    })
    setProject(created)
    setProjects(current => [created, ...current])
    return created
  }

  const analyze = async () => {
    setAnalyzing(true)
    try {
      const target = await ensureProject()
      if (!target) return
      const result = await apiPost(`/api/video-projects/${target.id}/analyze`)
      setStyle(result.style)
      setProject(current => (current ? { ...current, styleAnalysis: result.style } : current))
      notify('Estilo analisado', result.style?.source === 'ai-live' ? 'Análise gerada pela IA real.' : 'Análise em modo demonstração.', result.style?.source === 'ai-live' ? 'ok' : 'warn')
    } catch (err) {
      notify('Não foi possível analisar', formatError(err), 'warn')
    } finally {
      setAnalyzing(false)
    }
  }

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }

  const poll = id => {
    stopPolling()
    pollRef.current = setInterval(async () => {
      try {
        const status = await apiGet(`/api/video-projects/${id}/status`)
        if (!aliveRef.current) return
        setProgress(Number(status.progress) || 0)
        setStatusText(status.status === 'generating' ? stageLabel(status.status) : '')
        if (['done', 'failed', 'cancelled'].includes(status.status)) {
          stopPolling()
          setGenerating(false)
          if (status.status === 'failed') setGenError(status.error || 'Falha na geração.')
          if (status.status === 'cancelled') setGenError('Geração cancelada. Você pode iniciar novamente.')
          if (status.status === 'done') {
            const full = await apiGet(`/api/video-projects/${id}`)
            if (!aliveRef.current) return
            setProject(full)
            setProgress(100)
            setStatusText('Concluído')
            setSaveForm({
              title: full.settings?.generatedTitle || full.title || '',
              description: full.description || '',
              hashtags: full.settings?.hashtags || '',
              tags: full.settings?.keywords || '',
              category: channel?.niche || '',
              visibility: 'private',
            })
            notify('Vídeo gerado', full.simulated ? 'Prévia demonstrativa pronta.' : 'Renderização concluída.', full.simulated ? 'warn' : 'ok')
          }
        }
      } catch {
        /* mantém a última barra até o próximo ciclo */
      }
    }, 900)
  }

  const generate = async () => {
    if (!channelId) return notify('Selecione um canal', 'Escolha o canal do vídeo.', 'warn')
    if (!theme.trim() && !prompt.trim()) return notify('Descreva o vídeo', 'Informe um tema ou prompt para a IA.', 'warn')
    setGenerating(true)
    setGenError('')
    setProgress(4)
    setStatusText('Analisando canal')
    setStyle(null)
    try {
      const target = await ensureProject()
      if (!target) { setGenerating(false); return }
      const updated = await apiPut(`/api/video-projects/${target.id}`, {
        channelId,
        title: theme.trim() || target.title,
        theme: theme.trim(),
        prompt: prompt.trim(),
        settings: buildSettings(),
        status: 'draft',
      })
      setProject(updated)
      poll(target.id)
      await apiPost(`/api/video-projects/${target.id}/generate`, {
        prompt: prompt.trim() || theme.trim(),
        theme: theme.trim(),
        ...buildSettings(),
      })
      const full = await apiGet(`/api/video-projects/${target.id}`)
      if (!aliveRef.current) return
      stopPolling()
      setProject(full)
      if (full.status === 'done') {
        setProgress(100)
        setStatusText('Concluído')
        setSaveForm({
          title: full.settings?.generatedTitle || full.title || '',
          description: full.description || '',
          hashtags: full.settings?.hashtags || '',
          tags: full.settings?.keywords || '',
          category: channel?.niche || '',
          visibility: 'private',
        })
      }
      await loadProjects()
    } catch (err) {
      stopPolling()
      setGenError(formatError(err))
      notify('Geração falhou', formatError(err), 'warn')
    } finally {
      setGenerating(false)
    }
  }

  const cancelGeneration = async () => {
    if (!project) return
    try {
      await apiPost(`/api/video-projects/${project.id}/cancel`)
      stopPolling()
      setGenerating(false)
      setProgress(0)
      setStatusText('')
      setGenError('Geração cancelada. Você pode ajustar as configurações e tentar novamente.')
      notify('Geração cancelada', 'O projeto continua salvo para retomar.', 'warn')
    } catch (err) {
      notify('Não foi possível cancelar', formatError(err), 'warn')
    }
  }

  const openSave = () => {
    if (!project) return
    setSaveForm(current => ({
      ...current,
      title: current.title || project.settings?.generatedTitle || project.title || '',
      description: current.description || project.description || '',
      hashtags: current.hashtags || project.settings?.hashtags || '',
      tags: current.tags || project.settings?.keywords || '',
      category: current.category || channel?.niche || '',
    }))
    setSaveOpen(true)
  }

  const saveDraft = async () => {
    if (!project) return
    if (!saveForm.title.trim()) return notify('Informe um título', 'O vídeo precisa de um título.', 'warn')
    setSaving(true)
    try {
      const video = await apiPost(`/api/video-projects/${project.id}/save-video`, saveForm)
      setProject(current => (current ? { ...current, video, videoId: video.id } : current))
      notify('Vídeo salvo na biblioteca', video.title)
      setSaveOpen(false)
      setConfirm({ action: 'saved', video })
    } catch (err) {
      notify('Não foi possível salvar', formatError(err), 'warn')
    } finally {
      setSaving(false)
    }
  }

  const publishNow = async (video, allowSimulation = false) => {
    setConfirmBusy(true)
    try {
      const result = await apiPost('/api/publications', { videoId: video.id, channelId, publishNow: true, allowSimulation })
      notify(result.simulated ? 'Publicação simulada' : 'Vídeo publicado', result.message, result.simulated ? 'warn' : 'ok')
      setConfirm({ action: 'published', simulated: result.simulated, message: result.message, video })
    } catch (err) {
      if (err.status === 409 && err.data?.requiresConfirmation) {
        setConfirm({ action: 'confirmPublish', video, message: err.message })
      } else {
        notify('Não foi possível publicar', formatError(err), 'warn')
      }
    } finally {
      setConfirmBusy(false)
    }
  }

  const deleteProject = async () => {
    if (!project) return
    setConfirmBusy(true)
    try {
      await apiDelete(`/api/video-projects/${project.id}`)
      setProjects(current => current.filter(item => item.id !== project.id))
      notify('Projeto excluído', '')
      resetProject()
    } catch (err) {
      notify('Não foi possível excluir', formatError(err), 'warn')
    } finally {
      setConfirmBusy(false)
      setConfirm(null)
    }
  }

  const resetProject = () => {
    stopPolling()
    setProject(null)
    setStyle(null)
    setProgress(0)
    setStatusText('')
    setGenError('')
    setTheme('')
    setPrompt('')
    setSelectedAssets([])
    setSettings(DEFAULT_SETTINGS)
  }

  const openProject = async id => {
    try {
      const full = await apiGet(`/api/video-projects/${id}`)
      setProject(full)
      setStyle(full.styleAnalysis)
      setChannelId(full.channelId)
      setTheme(full.theme || '')
      setPrompt(full.prompt || '')
      setSettings({ ...DEFAULT_SETTINGS, ...(full.settings || {}) })
      const savedIds = Array.isArray(full.settings?.libraryAssetIds) ? full.settings.libraryAssetIds : []
      setSelectedAssets(savedIds.map(id => assets.find(asset => asset.id === id)).filter(Boolean))
      setProgress(Number(full.progress) || 0)
      setGenError(full.error || '')
      if (full.video) {
        setSaveForm({
          title: full.video.title || '',
          description: full.video.description || '',
          hashtags: full.video.hashtags || '',
          tags: full.video.tags || '',
          category: full.video.category || '',
          visibility: full.video.visibility || 'private',
        })
      }
    } catch (err) {
      notify('Não foi possível abrir o projeto', formatError(err), 'warn')
    }
  }

  const done = project?.status === 'done' && project?.resultVideoUrl
  const sceneList = project?.scenes || []
  /* posição no fluxo, derivada do estado real do projeto */
  const stageIndex = (() => {
    if (!project) return -1
    if (project.status === 'generating') return project.script ? 4 : 1
    if (project.status === 'done') return project.video ? 5 : 4
    if (project.status === 'failed' || project.status === 'cancelled') return project.script ? 3 : 0
    if (project.status === 'analyzing') return 0
    return project.script ? 2 : 0
  })()
  const filteredAssets = assets

  if (loading) {
    return (
      <>
        <PageHeader eyebrow="Edição de vídeos" title="Edição com IA" subtitle="Carregando canais e biblioteca…" />
        <div className="editor-layout"><div className="sys-card"><Skeleton rows={9} /></div><div className="sys-card"><Skeleton rows={6} /></div></div>
      </>
    )
  }

  if (error) return <ErrorState message={error} onRetry={() => window.location.reload()} />

  return (
    <>
      <PageHeader
        eyebrow="Edição de vídeos"
        title="Edição de vídeos com IA"
        subtitle="Analise o estilo do canal, monte o roteiro, escolha cenas da biblioteca e gere o vídeo."
        actions={(
          <>
            <Link href="/videos/postar" className="btn"><I.upload /> Postar vídeo</Link>
            <button className="btn" onClick={() => { resetProject(); notify('Novo projeto', 'Formulário limpo.') }}><I.plus /> Novo projeto</button>
          </>
        )}
      />

      {channels.length === 0 && (
        <EmptyState
          icon={I.channel}
          title="Nenhum canal cadastrado"
          description="A edição com IA usa o estilo e o contexto do canal. Cadastre um canal para começar."
          action={<Link href="/canais" className="btn btn-primary"><I.plus /> Cadastrar canal</Link>}
        />
      )}

      {channels.length > 0 && (
        <div className="editor-layout">
          <div>
            <section className="sys-card">
              <header className="sys-card-head"><h2><I.bot /> 1. Canal e briefing</h2>{channel && <PlatformBadge platform={channel.platform} />}</header>
              <SelectField
                label="Canal"
                required
                value={channelId}
                onChange={event => { setChannelId(event.target.value); setStyle(null) }}
                options={channels.map(item => ({ id: item.id, label: item.name }))}
                hint={channel ? `Nicho: ${channel.niche || 'não definido'} · ${channel.connectionStatus === 'connected' ? 'conectado' : 'desconectado'}` : undefined}
              />
              <div className="video-form-grid">
                <TextField className="is-full" label="Tema do vídeo" value={theme} onChange={event => setTheme(event.target.value)} placeholder="Ex.: mistérios não resolvidos da história" />
                <TextField className="is-full" as="textarea" rows={3} label="Prompt para a IA" value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Descreva o ângulo, o público e o resultado esperado." hint="O prompt é enviado ao servidor; nenhuma chave de API vai ao navegador." />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                <button type="button" className="btn" onClick={analyze} disabled={analyzing || generating || !channelId}>
                  {analyzing ? <span className="spin" /> : <I.sparkles />} Analisar estilo do canal
                </button>
                {project && <span className="dim" style={{ alignSelf: 'center' }}>Projeto: {project.title} · {relativeTime(project.updatedAt)}</span>}
              </div>
            </section>

            {style && (
              <SectionCard title="Estilo identificado" icon={I.sparkles} className="mt-16" actions={<span className={`badge ${style.source === 'ai-live' ? 'lime' : 'amber'}`}>{style.source === 'ai-live' ? 'IA real' : 'demonstração'}</span>}>
                <p className="dim" style={{ lineHeight: 1.6, marginBottom: 10 }}>{style.summary}</p>
                <div className="chat-context-list">
                  <div><span>Tom</span><b>{style.tone || '—'}</b></div>
                  <div><span>Formato</span><b>{style.format || '—'}</b></div>
                  <div><span>Ritmo</span><b>{style.pacing || '—'}</b></div>
                  <div><span>Narração</span><b>{style.narration || '—'}</b></div>
                  <div><span>Legendas</span><b>{style.subtitles || '—'}</b></div>
                  <div><span>Música</span><b>{style.music || '—'}</b></div>
                  <div><span>Estrutura</span><b>{style.scriptStructure || '—'}</b></div>
                  <div><span>Frequência</span><b>{style.postingFrequency || '—'}</b></div>
                </div>
                {style.themes?.length > 0 && (
                  <div className="video-preview-tags" style={{ marginTop: 10 }}>
                    {style.themes.map(item => <span key={item}>{item}</span>)}
                  </div>
                )}
                {style.disclaimer && <InfoNote tone="warn" icon={I.alert} className="mt-12">{style.disclaimer}</InfoNote>}
              </SectionCard>
            )}

            <SectionCard title="2. Configurações do vídeo" icon={I.settings} className="mt-16">
              <div className="video-form-grid">
                <SelectField label="Proporção" value={settings.aspectRatio} onChange={event => setSetting('aspectRatio', event.target.value)} options={ASPECT_RATIOS} />
                <TextField type="number" min="10" max="180" label="Duração (segundos)" value={settings.duration} onChange={event => setSetting('duration', Number(event.target.value))} />
                <TextField type="number" min="1" max="12" label="Cenas" value={settings.scenes} onChange={event => setSetting('scenes', Number(event.target.value))} />
                <SelectField label="Tom da narração" value={settings.tone} onChange={event => setSetting('tone', event.target.value)} options={NARRATION_TONES} />
                <SelectField label="Tipo de narração" value={settings.narrationType} onChange={event => setSetting('narrationType', event.target.value)} options={NARRATION_TYPES} />
                <SelectField label="Trilha sonora" value={settings.music} onChange={event => setSetting('music', event.target.value)} options={MUSIC_OPTIONS} />
                <SelectField label="Estilo das legendas" value={settings.subtitles} onChange={event => setSetting('subtitles', event.target.value)} options={SUBTITLE_STYLES} />
                <TextField label="Palavras-chave" value={settings.keywords} onChange={event => setSetting('keywords', event.target.value)} placeholder="separadas por vírgula" />
                <TextField className="is-full" label="Chamada para ação" value={settings.cta} onChange={event => setSetting('cta', event.target.value)} />
              </div>
            </SectionCard>

            <SectionCard title="3. Biblioteca de vídeos" icon={I.film} className="mt-16" actions={<span className="dim">{selectedAssets.length} selecionado(s)</span>}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input className="input is-search" value={libraryQuery} onChange={event => setLibraryQuery(event.target.value)} placeholder="Buscar cenas por título, tag ou categoria…" aria-label="Buscar na biblioteca" />
                {libraryBusy && <span className="spin" style={{ alignSelf: 'center' }} />}
              </div>
              {filteredAssets.length === 0 && <p className="dim">Nenhum vídeo encontrado na biblioteca.</p>}
              <div className="library-grid">
                {filteredAssets.map(asset => {
                  const index = selectedAssets.findIndex(item => item.id === asset.id)
                  const selected = index >= 0
                  return (
                    <button
                      type="button"
                      key={asset.id}
                      className={`library-item ${selected ? 'is-selected' : ''}`}
                      onClick={() => toggleAsset(asset)}
                      aria-pressed={selected}
                    >
                      <span className="library-thumb">
                        {asset.thumbnailUrl ? <img src={asset.thumbnailUrl} alt="" /> : <I.film />}
                        {selected && <span className="library-order">{index + 1}</span>}
                      </span>
                      <span className="library-info">
                        <b>{asset.title}</b>
                        <span>{asset.category || 'Sem categoria'} · {formatDuration(asset.durationMs)}</span>
                        <span className="library-tags">
                          {String(asset.tags || '').split(',').filter(Boolean).slice(0, 3).map(tag => <i key={tag}>{tag.trim()}</i>)}
                          {asset.source === 'demo' && <i className="is-demo">demo</i>}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {selectedAssets.length > 0 && (
                <>
                  <div className="sys-card-head" style={{ marginTop: 14 }}><h3>Ordem das cenas</h3><button type="button" className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => setSelectedAssets([])}>Limpar</button></div>
                  <div className="scene-order-list">
                    {selectedAssets.map((asset, index) => (
                      <div className="scene-order-item" key={asset.id}>
                        <span className="scene-order-num">{index + 1}</span>
                        <div className="scene-order-info">
                          <b>{asset.title}</b>
                          <span>{formatDuration(asset.durationMs)} · {formatBytes(asset.sizeBytes)}</span>
                        </div>
                        <button type="button" className="icon-btn" aria-label="Mover para cima" disabled={index === 0} onClick={() => moveAsset(index, -1)}><I.chevronUp /></button>
                        <button type="button" className="icon-btn" aria-label="Mover para baixo" disabled={index === selectedAssets.length - 1} onClick={() => moveAsset(index, 1)}><I.chevronDown /></button>
                        <button type="button" className="icon-btn" aria-label="Remover cena" onClick={() => toggleAsset(asset)}><I.x /></button>
                      </div>
                    ))}
                  </div>
                  <p className="sys-hint">A ordem escolhida é enviada ao servidor e priorizada na montagem das cenas.</p>
                </>
              )}
            </SectionCard>

            <SectionCard title="4. Gerar vídeo" icon={I.play} className="mt-16">
              {genError && <InfoNote tone="warn" icon={I.alert} className="mb-16">{genError}</InfoNote>}
              {(generating || (progress > 0 && !done)) && (
                <div className="editor-progress">
                  <div className="editor-progress-head">
                    <span>{statusText || stageLabel(project?.status) || 'Processando'}</span>
                    <b>{Math.round(progress)}%</b>
                  </div>
                  <div className="progress"><i style={{ width: `${progress}%` }} /></div>
                  <div className="editor-stages">
                    {EDIT_STAGES.filter(stage => stage.id !== 'done').map(stage => (
                      <span key={stage.id} className={progress >= stage.progress ? 'is-done' : ''}>
                        {progress >= stage.progress ? <I.check /> : <i />} {stage.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={generate} disabled={generating || analyzing}>
                  {generating ? <span className="spin" /> : <I.sparkles />} {project?.status === 'cancelled' || project?.status === 'failed' ? 'Retomar geração' : 'Gerar vídeo com IA'}
                </button>
                {generating && <button type="button" className="btn" onClick={cancelGeneration}><I.x /> Cancelar geração</button>}
                {project && !generating && <button type="button" className="btn btn-ghost" onClick={() => setConfirm({ action: 'delete' })}><I.trash /> Excluir projeto</button>}
              </div>
              <p className="sys-hint" style={{ marginTop: 8 }}>
                Sem chave de IA no servidor, o roteiro é gerado em modo demonstração e identificado. A renderização real depende de VIDEO_RENDER_API_KEY.
              </p>
            </SectionCard>
          </div>

          <div>
            <section className="sys-card">
              <header className="sys-card-head">
                <h2><I.film /> Projeto atual</h2>
                <div className="sys-card-actions">
                  {project && (
                    <span className="ops-ed-meta">
                      <span className="ops-ed-stage">{STAGES[stageIndex]}</span>
                      <span className="ops-ed-status">{STAGE_LABEL[project.status] || 'Em andamento'}</span>
                    </span>
                  )}
                  {project && <StatusBadge status={project.status === 'done' ? 'published' : project.status === 'generating' ? 'publishing' : project.status === 'failed' ? 'failed' : project.status === 'cancelled' ? 'cancelled' : 'draft'} />}
                </div>
              </header>
              <ol className="ops-ed-steps" aria-label="Etapas do projeto">
                {STAGES.map((stage, index) => (
                  <li key={stage} className={index < stageIndex ? 'is-done' : index === stageIndex ? 'is-now' : ''}>
                    <span className="ops-ed-step-n" aria-hidden="true">{index < stageIndex ? <I.check /> : String(index + 1).padStart(2, '0')}</span>
                    <span>{stage}</span>
                  </li>
                ))}
              </ol>
              {done ? (
                <>
                  <video className="editor-result-video" src={project.resultVideoUrl} controls preload="metadata" />
                  {project.simulated && (
                    <InfoNote tone="warn" icon={I.alert} className="mt-12">
                      Prévia demonstrativa: a renderização real não está conectada. O vídeo exibido é uma amostra pública da biblioteca.
                    </InfoNote>
                  )}
                  <h3 style={{ marginTop: 12, fontSize: 15 }}>{project.settings?.generatedTitle || project.title}</h3>
                  <p className="dim" style={{ lineHeight: 1.6, marginTop: 6 }}>{project.description || 'Sem descrição gerada.'}</p>
                  <div className="video-preview-tags" style={{ marginTop: 10 }}>
                    {String(project.settings?.hashtags || '').split(' ').filter(Boolean).slice(0, 5).map(tag => <span key={tag}>{tag}</span>)}
                  </div>
                  {project.narration && (
                    <details className="mt-12">
                      <summary className="dim" style={{ cursor: 'pointer' }}>Narração gerada</summary>
                      <p className="dim" style={{ lineHeight: 1.6, marginTop: 6, whiteSpace: 'pre-wrap' }}>{project.narration}</p>
                    </details>
                  )}
                  {project.settings?.audioSuggestions && (
                    <div className="chat-context-list" style={{ marginTop: 12 }}>
                      <div><span>Música sugerida</span><b>{project.settings.audioSuggestions.music || '—'}</b></div>
                      <div><span>Volume da trilha</span><b>{Math.round((Number(project.settings.audioSuggestions.volume) || 0) * 100)}%</b></div>
                      <div><span>Voz</span><b>{project.settings.audioSuggestions.voice || '—'}</b></div>
                    </div>
                  )}
                  <div className="result-actions" style={{ marginTop: 14, justifyContent: 'flex-start' }}>
                    {project.video
                      ? <>
                          <Link className="btn btn-primary" href={`/videos/agendar?videoId=${project.video.id}`}><I.calendar /> Agendar</Link>
                          <button className="btn" onClick={() => publishNow(project.video)}><I.send /> Publicar agora</button>
                        </>
                      : <button className="btn btn-primary" onClick={openSave}><I.save /> Salvar na biblioteca</button>}
                    <a className="btn" href={project.resultVideoUrl} download target="_blank" rel="noreferrer"><I.download /> Baixar</a>
                  </div>
                  {project.video && (
                    <div className="mt-12"><Link href="/videos/postar" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center' }}><I.upload /> Revisar e publicar em Postar vídeos</Link></div>
                  )}
                </>
              ) : (
                <div className="editor-empty-result">
                  <span className="sys-empty-icon"><I.film /></span>
                  <strong>Nenhum vídeo gerado ainda</strong>
                  <p>Configure o briefing e clique em “Gerar vídeo com IA”. O progresso aparece aqui em tempo real.</p>
                </div>
              )}

              {sceneList.length > 0 && (
                <div className="mt-16">
                  <div className="sys-card-head"><h3>Roteiro por cena</h3><span className="dim">{sceneList.length} cenas</span></div>
                  <div className="editor-script-list">
                    {sceneList.map((scene, index) => (
                      <div className="editor-script-item" key={scene.id || index}>
                        <b>{index + 1}. {scene.title}</b>
                        {scene.description && <span>{scene.description}</span>}
                        {scene.narration && <em>{scene.narration}</em>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {project?.script && (
                <details className="mt-12">
                  <summary className="dim" style={{ cursor: 'pointer' }}>Ver roteiro completo</summary>
                  <pre className="editor-script-pre">{project.script}</pre>
                </details>
              )}
            </section>

            <section className="sys-card mt-16">
              <header className="sys-card-head"><h2><I.list /> Projetos salvos</h2><span className="dim">{projects.length}</span></header>
              {projects.length === 0 && <p className="dim">Nenhum projeto salvo ainda.</p>}
              <div className="editor-project-list">
                {projects.map(item => (
                  <button
                    type="button"
                    key={item.id}
                    className="editor-project-item"
                    style={project?.id === item.id ? { borderColor: 'rgba(255,255,255,.3)', background: 'rgba(255,255,255,.06)' } : undefined}
                    onClick={() => openProject(item.id)}
                  >
                    <I.film />
                    <span className="info">
                      <b>{item.title}</b>
                      <span>{item.channel?.name || 'Sem canal'} · {item.status} · {relativeTime(item.updatedAt)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <InfoNote tone="info" icon={I.lock} className="mt-16">
              Chaves de IA e renderização ficam apenas nas variáveis de ambiente do servidor. A biblioteca demonstrativa é marcada com “demo”.
            </InfoNote>
          </div>
        </div>
      )}

      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Salvar vídeo na biblioteca"
        subtitle="Revise os metadados antes de salvar como rascunho."
        footer={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setSaveOpen(false)} disabled={saving}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={saveDraft} disabled={saving}>{saving ? <span className="spin" /> : <I.save />} Salvar rascunho</button>
          </>
        )}
      >
        <div className="video-form-grid">
          <TextField className="is-full" label="Título" required value={saveForm.title} onChange={event => setSaveForm(current => ({ ...current, title: event.target.value }))} />
          <TextField className="is-full" as="textarea" rows={3} label="Descrição" value={saveForm.description} onChange={event => setSaveForm(current => ({ ...current, description: event.target.value }))} />
          <TextField label="Hashtags" value={saveForm.hashtags} onChange={event => setSaveForm(current => ({ ...current, hashtags: event.target.value }))} />
          <TextField label="Tags" value={saveForm.tags} onChange={event => setSaveForm(current => ({ ...current, tags: event.target.value }))} />
          <SelectField label="Categoria" value={saveForm.category} onChange={event => setSaveForm(current => ({ ...current, category: event.target.value }))} placeholder="Sem categoria" options={VIDEO_CATEGORIES} />
          <SelectField label="Visibilidade" value={saveForm.visibility} onChange={event => setSaveForm(current => ({ ...current, visibility: event.target.value }))} options={VISIBILITIES.map(item => ({ id: item.id, label: item.label }))} />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={
          confirm?.action === 'delete' ? 'Excluir projeto?'
            : confirm?.action === 'confirmPublish' ? 'Publicar em modo demonstração?'
              : confirm?.action === 'published' ? 'Publicação concluída'
                : 'Vídeo salvo'
        }
        message={
          confirm?.action === 'delete' ? 'O projeto, o roteiro e as cenas serão removidos. O vídeo salvo na biblioteca, se existir, é mantido.'
            : confirm?.action === 'confirmPublish' ? 'O canal não está conectado com credenciais válidas. A publicação será simulada e identificada; nada será enviado à plataforma real.'
              : confirm?.message || 'Escolha o próximo passo para o vídeo gerado.'
        }
        confirmLabel={confirm?.action === 'delete' ? 'Excluir' : confirm?.action === 'confirmPublish' ? 'Publicar simulado' : 'Agendar vídeo'}
        cancelLabel={confirm?.action === 'saved' || confirm?.action === 'published' ? 'Fechar' : 'Cancelar'}
        danger={confirm?.action === 'delete'}
        busy={confirmBusy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.action === 'delete') return deleteProject()
          if (confirm?.action === 'confirmPublish') return publishNow(confirm.video, true)
          if (confirm?.action === 'saved' || confirm?.action === 'published') {
            const videoId = confirm.video?.id
            setConfirm(null)
            if (videoId) window.location.href = `/videos/agendar?videoId=${videoId}`
            return
          }
          setConfirm(null)
        }}
      />
    </>
  )
}
