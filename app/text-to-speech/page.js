'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { PillSelect } from '@/components/IdeaForm'

// =========================================================
// Favoritos persistidos via localStorage (cross-reload)
// =========================================================
const FAV_KEY = 'tts-favorites-voicestudio'
const LANGUAGE_LABELS = { English:'English', Portuguese:'Portuguese (BR)', 'Chinese (Mandarin)':'Mandarin', Japanese:'Japanese', Cantonese:'Cantonese', Korean:'Korean', Spanish:'Spanish', French:'French', Indonesian:'Indonesian', German:'German', Russian:'Russian', Italian:'Italian', Dutch:'Dutch', Vietnamese:'Vietnamese', Arabic:'Arabic', Turkish:'Turkish', Ukrainian:'Ukrainian', Thai:'Thai', Polish:'Polish', Romanian:'Romanian', Greek:'Greek', greek:'Greek', czech:'Czech', finnish:'Finnish', hindi:'Hindi' }
const STATUS_LABEL = { draft:'Rascunho', generating:'Gerando', done:'Pronto', failed:'Falhou' }
function classifyGender(raw) {
  const text = [raw?.gender, raw?.sex, ...(Array.isArray(raw?.description) ? raw.description : [raw?.description])].filter(Boolean).join(' ').toLowerCase()
  const female = /(?:^|[^\p{L}])(?:female|woman|women|girl|lady|feminine|feminina|feminino|mulher|menina)(?=$|[^\p{L}])/u.test(text)
  const male = /(?:^|[^\p{L}])(?:male|man|men|boy|masculine|masculino|masculina|homem|menino)(?=$|[^\p{L}])/u.test(text)
  return female === male ? 'Não identificado' : female ? 'Feminino' : 'Masculino'
}
function normalizeVoice(raw) {
  const id = String(raw?.voice_id || '')
  const verified = Array.isArray(raw?.verified_languages) ? raw.verified_languages.filter(v => typeof v?.language === 'string' && v.language) : []
  const languageKeys = [...new Set(verified.map(v => v.language))]
  if (!languageKeys.length && typeof raw?.labels?.language === 'string' && raw.labels.language) languageKeys.push(raw.labels.language)
  const formatLanguage = key => { try { return LANGUAGE_LABELS[key] || new Intl.DisplayNames(['pt-BR'], { type:'language' }).of(key) || key } catch { return LANGUAGE_LABELS[key] || key } }
  const descriptions = verified.map(v => [formatLanguage(v.language), v.locale, v.accent].filter(Boolean).join(' · '))
  const language = descriptions.length ? `Idioma verificado: ${[...new Set(descriptions)].join(' / ')}` : languageKeys.length ? `Catálogo: ${formatLanguage(languageKeys[0])}${raw?.labels?.accent ? ` · ${raw.labels.accent}` : ''}` : 'Idioma não informado'
  const languageSummary = languageKeys.length > 1 ? 'Multilíngue' : languageKeys.length ? formatLanguage(languageKeys[0]) : 'Idioma não informado'
  const primaryLanguage = typeof raw?.labels?.language === 'string' && raw.labels.language ? formatLanguage(raw.labels.language) : ''
  const headerLanguage = [primaryLanguage, languageKeys.length > 1 ? 'Multilíngue' : ''].filter(Boolean).join(' · ') || (languageKeys.length === 1 ? formatLanguage(languageKeys[0]) : 'Idioma não informado')
  const description = String(raw?.description || '')
  const genderValue = String(raw?.labels?.gender || '').toLowerCase()
  const gender = genderValue === 'female' ? 'Feminino' : genderValue === 'male' ? 'Masculino' : classifyGender(raw)
  const httpsUrl = value => { try { return new URL(value).protocol === 'https:' ? value : '' } catch { return '' } }
  const badges = [raw?.voice_verification?.is_verified === true && 'Verificada', (raw?.category === 'professional' || raw?.sharing?.category === 'professional') && 'Profissional'].filter(Boolean)
  return { raw, id, label: String(raw?.name || id), description, languageKeys, language, languageSummary, headerLanguage, gender, badges, image: httpsUrl(raw?.sharing?.image_url), custom: raw?.category === 'cloned' || raw?.category === 'generated', preview: httpsUrl(raw?.preview_url) }
}
function loadFavs() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]') } catch { return [] }
}
function saveFavs(list) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(list)) } catch (e) {
    // Não quebrar render por erro de localStorage; avisar via toast
    // eslint-disable-next-line no-console
    console.warn('Erro ao salvar favoritos no localStorage:', e)
  }
}
// 0:00 / 12:04
function mmss(value) {
  if (!Number.isFinite(value) || value <= 0) return '0:00'
  const total = Math.round(value)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
// Agrupa o histórico por dia (Hoje / Ontem / dd mmm)
function dayLabel(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Sem data'
  const now = new Date()
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diff = Math.round((b - a) / 86400000)
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Ontem'
  if (diff > 1 && diff < 7) return `há ${diff} dias`
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  })
}

export default function TextToSpeech() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [texto, setTexto] = useState('')
  const [nomeAudio, setNomeAudio] = useState('')
  const [voiceQuery, setVoiceQuery] = useState('')
  const [lang, setLang] = useState('all')
  const [voice, setVoice] = useState('')
  const [selectedVoice, setSelectedVoice] = useState('')
  const [expandedVoice, setExpandedVoice] = useState(null)
  const [preview, setPreview] = useState({ id:null, playing:false, loading:false, error:'' })
  const audioRef = useRef(null)
  const previewReq = useRef(0)
  const previewId = useRef(null)
  const previewUrlCache = useRef(new Map())
  // Player do histórico (elemento único, compartilhado entre os itens)
  const histAudioRef = useRef(null)
  const [histAudio, setHistAudio] = useState({ id:null, playing:false, current:0, duration:0 })
  const [deleting, setDeleting] = useState(null)
  useEffect(() => () => { previewReq.current++; audioRef.current?.pause(); histAudioRef.current?.pause() }, [])

  // Prévia: usa preview oficial quando existe; senão sintetiza e cacheia sob demanda.
  const togglePreview = async (v) => {
    const audio = audioRef.current
    if (!audio) return
    if (histAudioRef.current && !histAudioRef.current.paused) histAudioRef.current.pause()
    // Já é a voz atual → alterna play/pause sem refazer requisição.
    if (previewId.current === v.id && audio.src) {
      if (!audio.paused) { audio.pause(); return }
      try { await audio.play() } catch {}
      return
    }
    const request = ++previewReq.current
    let url = v.preview || previewUrlCache.current.get(v.id) || ''
    if (!url) {
      setPreview({ id:v.id, playing:false, loading:true, error:'' })
      try {
        const res = await fetch(`/api/narrations/preview?voice=${encodeURIComponent(v.id)}`, { cache:'no-store' })
        const data = await res.json().catch(()=>({}))
        if (!res.ok || !data.url) throw new Error(data.error || 'Preview unavailable for this voice.')
        url = data.url
        previewUrlCache.current.set(v.id, url)
      } catch (e) {
        if (previewReq.current === request) setPreview({ id:v.id, playing:false, loading:false, error: e.message || 'Unable to generate the preview.' })
        return
      }
    }
    if (previewReq.current !== request) return
    audio.pause()
    audio.src = url
    previewId.current = v.id
    setPreview({ id:v.id, playing:false, loading:false, error:'' })
    try { await audio.play() } catch {
      if (previewReq.current === request) setPreview({ id:v.id, playing:false, loading:false, error:'Unable to play the preview.' })
    }
  }

  const playHistory = async (n) => {
    const audio = histAudioRef.current
    if (!audio || !n.audioPath) return
    audioRef.current?.pause()
    if (histAudio.id === n.id) {
      if (!audio.paused) { audio.pause(); return }
      try { await audio.play() } catch {}
      return
    }
    audio.pause()
    audio.src = n.audioPath
    audio.currentTime = 0
    setHistAudio({ id:n.id, playing:false, current:0, duration:0 })
    try { await audio.play() } catch {}
  }

  const removeNarration = async (n) => {
    if (!window.confirm(`Delete "${n.title}"? This action cannot be undone.`)) return
    setDeleting(n.id)
    const res = await fetch(`/api/narrations/${n.id}`, { method:'DELETE' }).catch(()=>null)
    if (res && res.ok) {
      setNarrations(list => list.filter(item => item.id !== n.id))
      if (histAudio.id === n.id) { histAudioRef.current?.pause(); setHistAudio({ id:null, playing:false, current:0, duration:0 }) }
      notify('Deleted', n.title)
    } else {
      notify('Error', 'Unable to delete the item.', 'warn')
    }
    setDeleting(null)
  }

  const [speed, setSpeed] = useState(0.9)
  const [volume, setVolume] = useState(80)
  const [captionFormat, setCaptionFormat] = useState('SRT')
  const [segmentDuration, setSegmentDuration] = useState(5)
  const [wordsPerCaption, setWordsPerCaption] = useState(8)
  const [tab, setTab] = useState('config')
  const [mobileTab, setMobileTab] = useState('editor')
  const [voices, setVoices] = useState([])
  const [favorites, setFavorites] = useState(() => loadFavs())
  const [activeVoiceFilter, setActiveVoiceFilter] = useState('todos')
  const [model, setModel] = useState('tts-1')
  const [narrations, setNarrations] = useState([])
  const [historyStatus, setHistoryStatus] = useState('loading')
  const [channels, setChannels] = useState([])
  const [ideas, setIdeas] = useState([])
  const [channelId, setChannelId] = useState('')
  const [ideaId, setIdeaId] = useState('')
  const [saving, setSaving] = useState(false)
  const [catalog, setCatalog] = useState({ configured:false, voices:[], loading:true })
  const [failedImages, setFailedImages] = useState([])
  const mobileTabNavRef = useRef(null)
  const handleMobileTabNavKey = (e) => {
    if (!mobileTabNavRef.current) return
    const tabs = Array.from(mobileTabNavRef.current.querySelectorAll('[role="tab"]'))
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
    tabs[nextIdx]?.click()
  }

  const normalizedVoices = useMemo(() => catalog.voices.map(normalizeVoice), [catalog.voices])
  const languageOptions = useMemo(() => {
    const keys = [...new Set(normalizedVoices.flatMap(v => v.languageKeys).filter(Boolean))]
    return keys.sort((a, b) => (LANGUAGE_LABELS[a] || a).localeCompare(LANGUAGE_LABELS[b] || b, 'pt-BR'))
  }, [normalizedVoices])
  const filteredVoices = useMemo(() => normalizedVoices.filter(v => {
    const query = voiceQuery.trim().toLowerCase()
    const matchesQuery = !query || `${v.label} ${v.id} ${v.description}`.toLowerCase().includes(query)
    const matchesLanguage = lang === 'all' || v.languageKeys.includes(lang)
    const matchesMain = activeVoiceFilter === 'todos' || (activeVoiceFilter === 'favoritas' && favorites.includes(v.id)) || (activeVoiceFilter === 'minhas' && v.custom) || (activeVoiceFilter === 'feminino' && v.gender === 'Feminino') || (activeVoiceFilter === 'masculino' && v.gender === 'Masculino') || (activeVoiceFilter === 'nao-identificado' && v.gender === 'Não identificado')
    return matchesQuery && matchesLanguage && matchesMain
  }), [normalizedVoices, voiceQuery, lang, activeVoiceFilter, favorites])
  const genderFilterAvailable = normalizedVoices.some(v => v.gender === 'Feminino' || v.gender === 'Masculino')
  const setMainFilter = (value) => setActiveVoiceFilter(value)
  useEffect(() => saveFavs(favorites), [favorites])
  const toggleFav = (id) => setFavorites(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  useEffect(() => {
    fetch('/api/narrations?voices=1').then(async r=>{ const d=await r.json(); if (!r.ok) throw new Error(d.error); setCatalog({ configured:!!d.configured, voices:d.voices||[], error:'' }) }).catch(e=>setCatalog({ configured:false, voices:[], error:e.message || 'Unable to load voices.' }))
    fetch('/api/narrations?limit=100').then(async r=>{ if (!r.ok) throw new Error('Unable to load history'); const d=await r.json(); setNarrations(d?.items || []); setHistoryStatus('ready') }).catch(()=>setHistoryStatus('error'))
    fetch('/api/channels?status=ativo').then(r=>r.json()).then(d=>setChannels(Array.isArray(d)?d:[])).catch(()=>{})
    fetch('/api/ideas?limit=100').then(r=>r.json()).then(d=>setIdeas(d?.items || [])).catch(()=>{})
  }, [])

  const charCount = texto.length
  const wordCount = texto.trim() ? texto.trim().split(/\s+/).length : 0
  const canGenerate = texto.trim().length > 0 && !!voice && !!model
  const savedVoice = selectedVoice || voice
  const readableVoice = savedVoice.replace(/_/g, ' ')
  const selectedVoiceInfo = normalizedVoices.find(v => v.id === savedVoice)
  const selectedVoiceLabel = selectedVoiceInfo?.label || readableVoice
  const selectedInitials = selectedVoiceLabel.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  const modelLabel = model
  const voiceLabelFor = (id) => normalizedVoices.find(v => v.id === id)?.label || String(id || '').replace(/_/g, ' ')

  const groupedHistory = useMemo(() => {
    const groups = new Map()
    for (const item of narrations) {
      const key = dayLabel(item.createdAt)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(item)
    }
    return [...groups.entries()]
  }, [narrations])

  // Use I icons from the Icons component — all SVG definitions are in components/Icons.js
  const playIcon = <I.play style={{width:12,height:12}} aria-hidden="true" />
  const pauseIcon = <I.pause style={{width:12,height:12}} aria-hidden="true" />
  const downloadIcon = <I.download style={{width:14,height:14}} aria-hidden="true" />
  const trashIcon = <I.trash style={{width:14,height:14}} aria-hidden="true" />
  const heartIcon = <I.heart style={{width:14,height:14}} fill="currentColor" aria-hidden="true" />
  const searchIcon = <I.search style={{width:14,height:14}} aria-hidden="true" />
  const uploadIcon = <I.upload style={{width:14,height:14}} aria-hidden="true" />
  const waveIcon = <I.wave style={{width:16,height:16}} aria-hidden="true" />
  const bellIcon = <I.bell style={{width:14,height:14}} aria-hidden="true" />
  const gearIcon = <I.gear style={{width:14,height:14}} aria-hidden="true" />
  const plusIcon = <I.plus style={{width:14,height:14}} aria-hidden="true" />
  const menuIcon = <I.menu style={{width:14,height:14}} aria-hidden="true" />
  const starIcon = <I.heart style={{width:14,height:14}} aria-hidden="true" />
  const checkIcon = <I.check style={{width:14,height:14}} aria-hidden="true" />
  const clockIcon = <I.clock style={{width:14,height:14}} aria-hidden="true" />
  const xIcon = <I.x style={{width:14,height:14}} aria-hidden="true" />
  const usersIcon = <I.users style={{width:14,height:14}} aria-hidden="true" />
  const globeIcon = <I.niche style={{width:14,height:14}} aria-hidden="true" />
  const filmIcon = <I.film style={{width:14,height:14}} aria-hidden="true" />
  const bookmarkIcon = <I.bookmark style={{width:14,height:14}} aria-hidden="true" />
  const editIcon = <I.edit style={{width:14,height:14}} aria-hidden="true" />
  const deleteIcon = <I.trash style={{width:14,height:14}} aria-hidden="true" />
  const externalIcon = <I.external style={{width:14,height:14}} aria-hidden="true" />
  const lockIcon = <I.lock style={{width:14,height:14}} aria-hidden="true" />
  const keyIcon = <I.key style={{width:14,height:14}} aria-hidden="true" />
  const musicIcon = <I.music style={{width:14,height:14}} aria-hidden="true" />
  const soundIcon = <I.sound style={{width:14,height:14}} aria-hidden="true" />
  const fileTextIcon = <I.fileText style={{width:14,height:14}} aria-hidden="true" />
  const targetIcon = <I.target style={{width:14,height:14}} aria-hidden="true" />
  const layersIcon = <I.layers style={{width:14,height:14}} aria-hidden="true" />
  const activityIcon = <I.activity style={{width:14,height:14}} aria-hidden="true" />
  const databaseIcon = <I.database style={{width:14,height:14}} aria-hidden="true" />
  const shieldIcon = <I.shield style={{width:14,height:14}} aria-hidden="true" />
  const listIcon = <I.list style={{width:14,height:14}} aria-hidden="true" />
  const gridIcon = <I.grid style={{width:14,height:14}} aria-hidden="true" />
  const checkCircleIcon = <I.checkCircle style={{width:14,height:14}} aria-hidden="true" />
  const alertIcon = <I.alert style={{width:14,height:14}} aria-hidden="true" />
  const alertTriangleIcon = <I.alertTriangle style={{width:14,height:14}} aria-hidden="true" />
  const alertCircleIcon = <I.alertCircle style={{width:14,height:14}} aria-hidden="true" />
  const helpCircleIcon = <I.helpCircle style={{width:14,height:14}} aria-hidden="true" />
  const imageIcon = <I.image style={{width:14,height:14}} aria-hidden="true" />
  const imagePlusIcon = <I.imagePlus style={{width:14,height:14}} aria-hidden="true" />
  const refreshIcon = <I.refresh style={{width:14,height:14}} aria-hidden="true" />
  const loaderIcon = <I.loader style={{width:14,height:14}} aria-hidden="true" />
  const tagIcon = <I.tag style={{width:14,height:14}} aria-hidden="true" />
  const xCircleIcon = <I.xCircle style={{width:14,height:14}} aria-hidden="true" />
  const circleIcon = <I.circle style={{width:14,height:14}} aria-hidden="true" />
  const scissorsIcon = <I.scissors style={{width:14,height:14}} aria-hidden="true" />
  const share2Icon = <I.share2 style={{width:14,height:14}} aria-hidden="true" />
  const messageIcon = <I.message style={{width:14,height:14}} aria-hidden="true" />
  const messageSquareIcon = <I.messageSquare style={{width:14,height:14}} aria-hidden="true" />
  const botIcon = <I.bot style={{width:14,height:14}} aria-hidden="true" />
  const sendIcon = <I.send style={{width:14,height:14}} aria-hidden="true" />
  const copyIcon = <I.copy style={{width:14,height:14}} aria-hidden="true" />
  const linkIcon = <I.link style={{width:14,height:14}} aria-hidden="true" />
  const wifiIcon = <I.wifi style={{width:14,height:14}} aria-hidden="true" />
  const wifiOffIcon = <I.wifiOff style={{width:14,height:14}} aria-hidden="true" />
  const filterIcon = <I.filter style={{width:14,height:14}} aria-hidden="true" />
  const calendarIcon = <I.calendar style={{width:14,height:14}} aria-hidden="true" />
  const xCircle2Icon = <I.xCircle style={{width:14,height:14}} aria-hidden="true" />
  // Clean minimal icons list — avoid clutter

  const filterList = [{ label:'Todas', value:'todos' }, { label:'Favoritas', value:'favoritas' }, { label:'Masculinas', value:'masculino' }, { label:'Femininas', value:'feminino' }, { label:'Minhas vozes', value:'minhas' }]
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />

      <div className="ws-page tts-page">
        <header className="ws-head">
          <div className="ws-head-main">
            <span className="ws-kicker"><I.wave style={{width:13,height:13}} aria-hidden="true" /> Produção · Narração</span>
            <h1 className="ws-title">Texto em fala</h1>
            <p className="ws-sub">Transforme texto em áudio com vozes de alta qualidade.</p>
          </div>
          <div className="ws-actions">
            <span className="tts-head-meta"><b>{normalizedVoices.length}</b> vozes</span>
            <span className="tts-head-meta"><b>{narrations.length}</b> gerados</span>
          </div>
        </header>

        <div className="tts-mobile-tabs" ref={mobileTabNavRef} role="tablist" aria-label="Painéis" onKeyDown={handleMobileTabNavKey}>
          {[{id:'library',label:'Biblioteca'},{id:'editor',label:'Editor'},{id:'settings',label:'Configurações'}].map(t=>(
            <button key={t.id} id={`tts-tab-${t.id}`} role="tab" aria-selected={mobileTab===t.id} aria-controls={`tts-panel-${t.id}`} tabIndex={mobileTab===t.id ? 0 : -1} className={`pill ${mobileTab===t.id?'on':''}`} onClick={()=>setMobileTab(t.id)}>{t.label}</button>
          ))}
        </div>

        <div className="ws-body is-three tts-grid">
          {/* Left: voice library */}
          <aside id="tts-panel-library" role="tabpanel" aria-labelledby="tts-tab-library" className={`ws-surface tts-panel tts-library ${mobileTab==='library'?'tts-mobile-active':''}`}>
            <div className="tts-library-heading">
              <div className="tts-library-heading-text">
                <h2 className="ws-section-title">Vozes</h2>
                <span>Escolha quem narra</span>
              </div>
              <span className="tts-voice-count">{filteredVoices.length}</span>
            </div>

            <div className="tts-search">
              <I.search style={{width:14,height:14}} aria-hidden="true" />
              <input value={voiceQuery} onChange={e=>setVoiceQuery(e.target.value)} placeholder="Buscar vozes" aria-label="Buscar vozes" />
            </div>

            <div className="tts-filters" role="tablist" aria-label="Filtros de voz">
              {filterList.map(f=>(
                <button key={f.value} role="tab" aria-selected={activeVoiceFilter===f.value} tabIndex={activeVoiceFilter===f.value ? 0 : -1} className={`pill ${activeVoiceFilter===f.value?'on':''}`} disabled={['feminino','masculino'].includes(f.value) && !genderFilterAvailable} onClick={()=>setMainFilter(f.value)}>{f.label}</button>
              ))}
            </div>

            <audio ref={audioRef} preload="none" onPlay={()=>{ if (previewId.current) setPreview(p => p.id === previewId.current ? { ...p, playing:true, loading:false } : p) }} onPause={()=>setPreview(p => p.id === previewId.current ? { ...p, playing:false } : p)} onEnded={()=>setPreview(p => p.id === previewId.current ? { ...p, playing:false } : p)} onError={()=>setPreview(p => p.id === previewId.current ? { ...p, playing:false, loading:false, error:'Não foi possível reproduzir a prévia.' } : p)} />

            <PillSelect headerLabel="Idioma" items={[{v:'all',l:'Todos os idiomas'}, ...languageOptions.map(key=>({v:key,l:LANGUAGE_LABELS[key] || key}))]} selectedLabel={lang} onChange={setLang} ariaLabel="Idioma"/>

            <div className="tts-voice-list" aria-live="polite">
              {catalog.loading ? <div className="ws-empty"><strong>Carregando vozes…</strong><p>Iniciando o VoiceStudio local, se necessário.</p></div> : !catalog.configured && <div className="ws-empty"><strong>Biblioteca de vozes indisponível</strong><p>{catalog.error || 'O VoiceStudio inicia automaticamente — se o problema continuar, verifique a instalação do aplicativo.'}</p></div>}
              {filteredVoices.map(v=>{
                const { id, label } = v
                const initials = label.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
                const isFavorite = favorites.includes(id)
                const isOn = savedVoice === id
                const pv = preview.id === id ? preview : null
                return (
                  <div key={id} className={'vrow' + (isOn ? ' on' : '')}>
                    <button type="button" className="vmain" onClick={()=>{ setSelectedVoice(id); setVoice(id) }} aria-pressed={isOn} title={label}>
                      <span className="vavatar" aria-hidden="true">
                        {v.image && !failedImages.includes(id) ? <img src={v.image} alt="" onError={()=>setFailedImages(prev=>[...prev,id])} /> : initials}
                        {isOn && <span className="vcheck">✓</span>}
                      </span>
                      <span className="vtext"><b>{label}</b></span>
                    </button>
                    <button type="button" className={'vplay' + (pv && pv.playing ? ' is-playing' : '')} onClick={()=>togglePreview(v)} aria-label={`${pv && pv.playing ? 'Pause' : 'Play'} preview of ${label}`} title="Play preview">
                      {pv && pv.loading ? <span className="vspin" aria-hidden="true" /> : pv && pv.playing ? pauseIcon : playIcon}
                    </button>
                    <button type="button" className={'vfav' + (isFavorite ? ' on' : '')} onClick={()=>toggleFav(id)} aria-pressed={isFavorite} aria-label={`${isFavorite ? 'Remover' : 'Adicionar'} ${label} ${isFavorite ? 'dos' : 'aos'} favoritos`}>
                      {heartIcon}
                    </button>
                    <button type="button" className="vmore" aria-expanded={expandedVoice===id} aria-label={`${expandedVoice===id ? 'Ocultar' : 'Mostrar'} detalhes de ${label}`} onClick={()=>setExpandedVoice(expandedVoice===id ? null : id)}>
                      <I.chevronDown style={{width:13,height:13}} />
                    </button>
                    {pv && pv.error && <small className="verror" role="alert">{pv.error}</small>}
                    <div className={'vdetails' + (expandedVoice===id ? ' open' : '')} aria-hidden={expandedVoice!==id}>
                      <p>{label}</p>
                    </div>
                  </div>
                )
              })}
              {catalog.configured && filteredVoices.length === 0 && <div className="ws-empty"><strong>No voices found</strong><p>Try removing filters or adjusting your search.</p></div>}
            </div>
          </aside>

          {/* Center: the editor — the one surface that matters */}
          <section id="tts-panel-editor" role="tabpanel" aria-labelledby="tts-tab-editor" className={`ws-surface tts-panel tts-editor-panel ${mobileTab==='editor'?'tts-mobile-active':''}`}>
            <div className="tts-editor-bar">
              <div className="tts-selected-voice">
                <span className="tts-avatar" aria-hidden="true">{selectedInitials || <I.wave style={{width:14,height:14}} />}</span>
                <div className="tts-selected-text">
                  <b>{selectedVoiceLabel || 'Nenhuma voz selecionada'}</b>
                  <span>{savedVoice ? `${selectedVoiceInfo?.gender || 'Não identificado'} · ${selectedVoiceInfo?.headerLanguage || 'Idioma não informado'}` : 'Selecione uma voz na biblioteca para continuar'}</span>
                </div>
              </div>
              <div className="tts-editor-actions">
                <input id="tts-txt-input" type="file" accept=".txt" style={{position:'absolute',left:'-9999px',width:1,height:1,opacity:0}} onChange={async e => { const f=e.target.files?.[0]; if(!f) return; const txt=await f.text(); setTexto(txt); e.target.value=''; notify('TXT importado', f.name) }}/>
                <label htmlFor="tts-txt-input" className="btn btn-sm" style={{cursor:'pointer'}}><I.upload style={{width:15,height:15}} /> Importar TXT</label>
                <button className="btn btn-sm" disabled title="O suporte a DOCX estará disponível em uma versão futura."><I.upload style={{width:15,height:15}} /> Importar DOCX</button>
              </div>
            </div>

            <div className="tts-document">
              <textarea className="input tts-textarea" rows="12" value={texto} onChange={e=>setTexto(e.target.value)} placeholder="Digite ou cole o texto da narração aqui..." aria-label="Texto da narração" />
              <div className="tts-counters">
                <span>{charCount.toLocaleString('pt-BR')} caracteres</span>
                <span className="tts-counter-sep" aria-hidden="true">·</span>
                <span>{wordCount.toLocaleString('pt-BR')} palavras</span>
              </div>
            </div>

            <div className="tts-editor-fields">
              <div className="field">
                <label className="tts-field-label" htmlFor="tts-project-name">Nome do projeto</label>
                <input id="tts-project-name" className="input tts-audio-name" value={nomeAudio} onChange={e=>setNomeAudio(e.target.value)} placeholder="Nome do áudio" />
              </div>
              <div className="tts-editor-selects">
                <div>
                  <span className="tts-field-label">Canal</span>
                  <PillSelect headerLabel="Canal" items={[{v:'',l:'Sem canal'},...channels.map(c=>({v:c.id,l:c.name}))]} selectedLabel={channelId} onChange={setChannelId} ariaLabel="Vincular ao canal"/>
                </div>
                <div>
                  <span className="tts-field-label">Ideia</span>
                  <PillSelect headerLabel="Ideia" items={[{v:'',l:'Sem ideia'},...ideas.map(i=>({v:i.id,l:i.title}))]} selectedLabel={ideaId} onChange={setIdeaId} ariaLabel="Vincular à ideia"/>
                </div>
              </div>
            </div>

            <div className="tts-editor-submit">
              <button type="button" className="btn btn-primary tts-generate" disabled={!canGenerate} onClick={async ()=>{
                if (!window.confirm('Gerar áudio usa o VoiceStudio local (ele inicia automaticamente se estiver fechado). Continuar?')) return
                const r = await fetch('/api/narrations', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ title:nomeAudio, text:texto, voice:savedVoice, model, speed, volume, channelId:channelId||null, ideaId:ideaId||null, generate:true }) }).catch(()=>null)
                if(r && r.ok){ const saved=await r.json(); setNarrations(x=>[saved,...x]); notify('Áudio gerado','Narração salva com áudio.','success') } else { const d = r ? await r.json().catch(()=>({})) : {}; notify('Erro', d.error || 'Não foi possível gerar o áudio.', 'warn') }
              }}><I.wave style={{width:16,height:16}} /> Gerar áudio</button>
              <button type="button" className="btn" disabled={saving || !nomeAudio.trim() || !texto.trim()} onClick={async ()=>{
                setSaving(true)
                const r = await fetch('/api/narrations', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ title:nomeAudio, text:texto, voice:savedVoice, model, speed, channelId:channelId||null, ideaId:ideaId||null }) }).catch(()=>null)
                if(r && r.ok){ const saved=await r.json(); setNarrations(x=>[saved,...x]); notify('Projeto salvo', saved.title) } else { const d = r ? await r.json().catch(()=>({})) : {}; notify('Erro', d.error || 'Não foi possível salvar.', 'warn') }
                setSaving(false)
              }}><I.save style={{width:16,height:16}} /> Salvar projeto</button>
            </div>
          </section>

          {/* Right: inspector */}
          <aside id="tts-panel-settings" role="tabpanel" aria-labelledby="tts-tab-settings" className={`ws-surface tts-panel tts-settings ${mobileTab==='settings'?'tts-mobile-active':''}`}>
            <div className="tts-settings-tabs" role="tablist" aria-label="Painel de configurações">
              <button id="tts-tab-config" role="tab" aria-selected={tab==='config'} aria-controls="tts-panel-config" tabIndex={tab==='config' ? 0 : -1} className={`pill ${tab==='config'?'on':''}`} onClick={()=>setTab('config')}>Configurações</button>
              <button id="tts-tab-results" role="tab" aria-selected={tab==='results'} aria-controls="tts-panel-results" tabIndex={tab==='results' ? 0 : -1} className={`pill ${tab==='results'?'on':''}`} onClick={()=>setTab('results')}>Histórico</button>
            </div>

            <audio ref={histAudioRef} preload="none"
              onPlay={()=>setHistAudio(p=>({ ...p, playing:true }))}
              onPause={()=>setHistAudio(p=>({ ...p, playing:false }))}
              onEnded={()=>setHistAudio(p=>({ ...p, playing:false, current:0 }))}
              onTimeUpdate={e=>setHistAudio(p=>({ ...p, current:e.currentTarget.currentTime }))}
              onLoadedMetadata={e=>setHistAudio(p=>({ ...p, duration:e.currentTarget.duration || 0 }))} />

            {tab==='config' ? (
              <div id="tts-panel-config" role="tabpanel" aria-labelledby="tts-tab-config" className="tts-settings-scroll">
                <p className="tts-settings-note"><strong>Não aplicado à geração</strong> Velocidade, volume e legendas ainda não alteram o áudio gerado.</p>

                <div className="tts-field-group">
                  <span className="tts-group-title">Saída de voz</span>
                  <div className="tts-field">
                    <div className="tts-field-head">
                      <label htmlFor="tts-speed">Velocidade</label>
                      <span className="tts-field-value">{speed.toFixed(2)}x</span>
                    </div>
                    <input id="tts-speed" type="range" min="0.5" max="2" step="0.05" value={speed} onChange={e=>setSpeed(parseFloat(e.target.value))} />
                  </div>
                  <div className="tts-field">
                    <div className="tts-field-head">
                      <label htmlFor="tts-volume">Volume</label>
                      <span className="tts-field-value">{volume}%</span>
                    </div>
                    <input id="tts-volume" type="range" min="0" max="100" value={volume} onChange={e=>setVolume(parseInt(e.target.value))} />
                  </div>
                </div>

                <div className="tts-field-group">
                  <span className="tts-group-title">Legendas</span>
                  <div className="tts-field">
                    <label htmlFor="tts-caption">Formato</label>
                    <select id="tts-caption" className="input" value={captionFormat} onChange={e=>setCaptionFormat(e.target.value)}>
                      <option>SRT</option><option>VTT</option><option>ASS</option>
                    </select>
                  </div>
                  <div className="tts-field-row">
                    <div className="tts-field">
                      <label htmlFor="tts-segment">Segmento (s)</label>
                      <input id="tts-segment" type="number" min="1" max="30" value={segmentDuration} onChange={e=>setSegmentDuration(parseInt(e.target.value) || 1)} className="input" />
                    </div>
                    <div className="tts-field">
                      <label htmlFor="tts-words">Palavras / legenda</label>
                      <input id="tts-words" type="number" min="1" max="30" value={wordsPerCaption} onChange={e=>setWordsPerCaption(parseInt(e.target.value) || 1)} className="input" />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div id="tts-panel-results" role="tabpanel" aria-labelledby="tts-tab-results" className="tts-results">
                {historyStatus === 'loading' ? <div className="ws-empty"><strong>Carregando histórico…</strong></div> : historyStatus === 'error' ? <div className="ws-empty"><strong>Não foi possível carregar o histórico.</strong><p>Tente novamente mais tarde.</p></div> : narrations.length === 0 ? <div className="ws-empty"><strong>Nenhum resultado ainda</strong><p>Os áudios gerados aparecerão aqui.</p></div> : (
                  <div className="hg">
                    {groupedHistory.map(([label, items]) => (
                      <section key={label} className="hgroup">
                        <h3 className="hday">{label}</h3>
                        <ul className="hlist">
                          {items.map(n => {
                            const isCur = histAudio.id === n.id
                            const isPlaying = isCur && histAudio.playing
                            const dur = isCur && histAudio.duration ? histAudio.duration : 0
                            return (
                              <li key={n.id} className={'hitem' + (isCur ? ' on' : '')}>
                                <button type="button" className="hplay" disabled={!n.audioPath} onClick={()=>playHistory(n)} aria-label={`${isPlaying ? 'Pausar' : 'Reproduzir'} ${n.title}`} title={n.audioPath ? (isPlaying ? 'Pausar' : 'Reproduzir') : 'Nenhum áudio gerado'}>
                                  {!n.audioPath ? <span className="hnone">—</span> : isPlaying ? pauseIcon : playIcon}
                                </button>
                                <div className="hbody">
                                  <div className="htop">
                                    <b title={n.title}>{n.title}</b>
                                    <span className="hstatus" data-s={n.status}>{STATUS_LABEL[n.status] || n.status}</span>
                                  </div>
                                  <div className="hmeta">{voiceLabelFor(n.voice)}<span>·</span>{n.model}</div>
                                  {n.audioPath ? (
                                    <div className="hprog">
                                      <span className="htime">{mmss(isCur ? histAudio.current : 0)}</span>
                                      <input type="range" min="0" max={dur || 100} step="0.1" value={isCur ? Math.min(histAudio.current, dur || 0) : 0} disabled={!isCur} onChange={e=>{ if (histAudioRef.current && isCur) histAudioRef.current.currentTime = Number(e.target.value) }} aria-label={`Progresso de ${n.title}`} />
                                      <span className="htime">{dur ? mmss(dur) : '—'}</span>
                                    </div>
                                  ) : <div className="hmeta dim">Nenhum áudio gerado</div>}
                                </div>
                                <div className="hacts">
                                  {n.audioPath && <a className="hbtn" href={n.audioPath} download={`${String(n.title || 'audio').replace(/[^\w\-]+/g, '-')}.mp3`} aria-label={`Baixar ${n.title}`} title="Baixar">{downloadIcon}</a>}
                                  <button type="button" className="hbtn danger" disabled={deleting === n.id} onClick={()=>removeNarration(n)} aria-label={`Excluir ${n.title}`} title="Excluir">{deleting === n.id ? <span className="vspin" aria-hidden="true" /> : trashIcon}</button>
                                </div>
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="tts-active-model">
              <div className="tts-field-head">
                <label>Modelo</label>
                <span className="tts-applied-tag">aplicado</span>
              </div>
              <PillSelect headerLabel="Modelo" items={[{v:'tts-1',l:'tts-1'}]} selectedLabel={model} onChange={setModel} ariaLabel="Modelo VoiceStudio"/>
            </div>
          </aside>
        </div>
      </div>
    </Shell>
  )
}
