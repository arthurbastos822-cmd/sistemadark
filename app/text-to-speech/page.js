'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { PillSelect } from '@/components/IdeaForm'

// =========================================================
// Favoritos persistidos via localStorage (cross-reload)
// =========================================================
const FAV_KEY = 'tts-favorites-elevenlabs'
const LANGUAGE_LABELS = { English:'Inglês', Portuguese:'Português (BR)', 'Chinese (Mandarin)':'Mandarim', Japanese:'Japonês', Cantonese:'Cantonês', Korean:'Coreano', Spanish:'Espanhol', French:'Francês', Indonesian:'Indonésio', German:'Alemão', Russian:'Russo', Italian:'Italiano', Dutch:'Holandês', Vietnamese:'Vietnamita', Arabic:'Árabe', Turkish:'Turco', Ukrainian:'Ucraniano', Thai:'Tailandês', Polish:'Polonês', Romanian:'Romeno', Greek:'Grego', greek:'Grego', czech:'Tcheco', finnish:'Finlandês', hindi:'Hindi' }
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
  const gender = genderValue === 'female' ? 'Feminino' : genderValue === 'male' ? 'Masculino' : 'Não informado'
  const httpsUrl = value => { try { return new URL(value).protocol === 'https:' ? value : '' } catch { return '' } }
  const badges = [raw?.voice_verification?.is_verified === true && 'Voz verificada', (raw?.category === 'professional' || raw?.sharing?.category === 'professional') && 'Profissional'].filter(Boolean)
  return { raw, id, label: String(raw?.name || id), description, languageKeys, language, languageSummary, headerLanguage, gender, badges, image: httpsUrl(raw?.sharing?.image_url), custom: raw?.category === 'cloned' || raw?.category === 'generated', preview: httpsUrl(raw?.preview_url) }
}
function loadFavs() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]') } catch { return [] }
}
function saveFavs(list) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(list)) } catch {}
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
  const [preview, setPreview] = useState({ id:null, playing:false, error:'' })
  const audioRef = useRef(null)
  const previewRequest = useRef(0)
  const previewId = useRef(null)
  useEffect(() => () => { previewRequest.current++; audioRef.current?.pause() }, [])
  const togglePreview = async (v) => {
    const audio = audioRef.current
    if (!audio || !v.preview) return
    const request = ++previewRequest.current
    if (previewId.current === v.id && !audio.paused) {
      audio.pause()
      setPreview({ id:v.id, playing:false, error:'' })
      return
    }
    if (previewId.current !== v.id) {
      audio.pause()
      previewId.current = v.id
      audio.src = v.preview
    }
    setPreview({ id:v.id, playing:false, error:'' })
    try {
      await audio.play()
      if (previewRequest.current === request) setPreview({ id:v.id, playing:true, error:'' })
    } catch {
      if (previewRequest.current === request) setPreview({ id:v.id, playing:false, error:'Não foi possível reproduzir a prévia.' })
    }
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
  const [model, setModel] = useState('eleven_multilingual_v2')
  const [narrations, setNarrations] = useState([])
  const [historyStatus, setHistoryStatus] = useState('loading')
  const [channels, setChannels] = useState([])
  const [ideas, setIdeas] = useState([])
  const [channelId, setChannelId] = useState('')
  const [ideaId, setIdeaId] = useState('')
  const [saving, setSaving] = useState(false)
  const [catalog, setCatalog] = useState({ configured:false, voices:[], loading:true })
  const [failedImages, setFailedImages] = useState([])

  const normalizedVoices = useMemo(() => catalog.voices.map(normalizeVoice), [catalog.voices])
  const languageOptions = useMemo(() => {
    const keys = [...new Set(normalizedVoices.flatMap(v => v.languageKeys).filter(Boolean))]
    return keys.sort((a, b) => (LANGUAGE_LABELS[a] || a).localeCompare(LANGUAGE_LABELS[b] || b, 'pt-BR'))
  }, [normalizedVoices])
  const filteredVoices = useMemo(() => normalizedVoices.filter(v => {
    const query = voiceQuery.trim().toLowerCase()
    const matchesQuery = !query || `${v.label} ${v.id} ${v.description}`.toLowerCase().includes(query)
    const matchesLanguage = lang === 'all' || v.languageKeys.includes(lang)
    const matchesMain = activeVoiceFilter === 'todos' || (activeVoiceFilter === 'favoritas' && favorites.includes(v.id)) || (activeVoiceFilter === 'minhas' && v.custom) || (activeVoiceFilter === 'feminino' && v.gender === 'Feminino') || (activeVoiceFilter === 'masculino' && v.gender === 'Masculino') || (activeVoiceFilter === 'nao-identificado' && v.gender === 'Não informado')
    return matchesQuery && matchesLanguage && matchesMain
  }), [normalizedVoices, voiceQuery, lang, activeVoiceFilter, favorites])
  const genderFilterAvailable = normalizedVoices.some(v => v.gender === 'Feminino' || v.gender === 'Masculino')
  const setMainFilter = (value) => setActiveVoiceFilter(value)
  useEffect(() => saveFavs(favorites), [favorites])
  const toggleFav = (id) => setFavorites(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])

  useEffect(() => {
    fetch('/api/narrations?voices=1').then(async r=>{ const d=await r.json(); if (!r.ok) throw new Error(d.error); setCatalog({ configured:!!d.configured, voices:d.voices||[], error:'' }) }).catch(e=>setCatalog({ configured:false, voices:[], error:e.message || 'Erro ao carregar vozes.' }))
    fetch('/api/narrations').then(async r=>{ if (!r.ok) throw new Error('Erro ao carregar histórico'); const d=await r.json(); if (!Array.isArray(d)) throw new Error('Resposta inválida'); setNarrations(d); setHistoryStatus('ready') }).catch(()=>setHistoryStatus('error'))
    fetch('/api/channels?status=ativo').then(r=>r.json()).then(d=>setChannels(Array.isArray(d)?d:[])).catch(()=>{})
    fetch('/api/ideas').then(r=>r.json()).then(d=>setIdeas(Array.isArray(d)?d:[])).catch(()=>{})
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


  const filterList = [{ label:'Todos', value:'todos' }, { label:'Masculino', value:'masculino' }, { label:'Feminino', value:'feminino' }, { label:'Favoritas', value:'favoritas' }]
  const secondaryFilter = ['minhas', 'nao-identificado'].includes(activeVoiceFilter) ? activeVoiceFilter : ''
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />

      <div className="tts-page-head">
        <span className="tts-head-icon"><I.wave style={{width:18,height:18}} /></span>
        <div>
          <h1>Text to Speech</h1>
          <p className="sub">Transforme texto em áudio com vozes de alta qualidade.</p>
        </div>
      </div>

      <div className="tts-mobile-tabs" role="tablist" aria-label="Painéis">
        {[{id:'library',label:'Biblioteca'},{id:'editor',label:'Editor'},{id:'settings',label:'Configurações'}].map(t=>(
          <button key={t.id} role="tab" aria-selected={mobileTab===t.id} className={`pill ${mobileTab===t.id?'on':''}`} onClick={()=>setMobileTab(t.id)}>{t.label}</button>
        ))}
      </div>

      <div className="tts-grid">
        {/* Left: Voice library */}
        <aside className={`tts-panel tts-library ${mobileTab==='library'?'tts-mobile-active':''}`}>
          <div className="tts-library-heading">
            <span className="tts-library-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 10v4M7 7v10M11 3v18M15 7v10M19 9v6M22 11v2" /></svg></span>
            <span className="tts-library-heading-text"><b className="tts-panel-title">Biblioteca de Vozes</b><span>Encontre a voz ideal</span></span>
            <span className="tts-voice-count">{filteredVoices.length} vozes</span>
          </div>
          <div className="tts-search">
            <I.search style={{width:14,height:14}} />
            <input value={voiceQuery} onChange={e=>setVoiceQuery(e.target.value)} placeholder="Pesquisar voz" aria-label="Pesquisar voz" />
          </div>
          <div className="tts-filters" role="tablist" aria-label="Filtros de voz">
            {filterList.map(f=>(
              <button key={f.value} role="tab" aria-selected={activeVoiceFilter===f.value} className={`pill ${activeVoiceFilter===f.value?'on':''}`} disabled={['feminino','masculino'].includes(f.value) && !genderFilterAvailable} onClick={()=>setMainFilter(f.value)}>{f.label}</button>
            ))}
          </div>
          <select className="tts-secondary-filter" aria-label="Outros filtros de voz" value={secondaryFilter} onChange={e=>setMainFilter(e.target.value || 'todos')}>
            <option value="">Outros filtros</option><option value="minhas">Minhas Vozes</option><option value="nao-identificado">Não informado</option>
          </select>
          <audio ref={audioRef} preload="none" onPlay={()=>setPreview(p=>p.id === previewId.current ? {...p, playing:true} : p)} onPause={()=>setPreview(p=>p.id === previewId.current ? {...p, playing:false} : p)} onEnded={()=>setPreview(p=>p.id === previewId.current ? {...p, playing:false} : p)} onError={()=>setPreview(p=>p.id === previewId.current ? {...p, playing:false, error:'Não foi possível reproduzir a prévia.'} : p)} />
          <PillSelect headerLabel="Idioma" items={[{v:'all',l:'Todos os idiomas'}, ...languageOptions.map(key=>({v:key,l:LANGUAGE_LABELS[key] || key}))]} selectedLabel={lang} onChange={setLang} ariaLabel="Idioma"/>
          <div className="tts-results-summary">{activeVoiceFilter === 'minhas' && !normalizedVoices.some(v=>v.custom) && <small>Catálogo não informa vozes personalizadas.</small>}{!genderFilterAvailable && <small>Gênero não informado pelo catálogo.</small>}</div>
          <div className="tts-voice-list" aria-live="polite">
            {catalog.loading ? <div className="tts-empty" role="status"><strong>Carregando vozes…</strong><span>Consultando biblioteca ElevenLabs.</span></div> : !catalog.configured && <div className="tts-empty" role="alert"><strong>Biblioteca indisponível</strong><span>{catalog.error || 'Configure ELEVENLABS_API_KEY no servidor para carregar vozes.'}</span></div>}
            { filteredVoices.map(v=>{
              const { id, label, description, language, gender } = v
              const initials = label.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
              const isFavorite = favorites.includes(id)
              return <div key={id} className={'tts-voice-card'+(savedVoice===id?' on':'')}>
                <div className="tts-card-row">
                  <button type="button" className="tts-voice-select" onClick={()=>{ setSelectedVoice(id); setVoice(id) }} aria-pressed={savedVoice===id} aria-label={`Selecionar voz ${label}`} title={label}>
                    <span className="tts-card-avatar" aria-hidden="true">{v.image && !failedImages.includes(id) ? <img src={v.image} alt="" onError={()=>setFailedImages(prev=>[...prev,id])} /> : initials}{savedVoice===id && <span className="tts-card-check">✓</span>}</span>
                    <span className="tts-card-info"><b>{label}</b><span className="tts-card-language">{gender} · {v.languageSummary}</span>{v.badges.map(badge=><span key={badge} className="tts-professional-badge">{badge}</span>)}</span>
                  </button>
                  <button type="button" className="tts-card-action tts-card-play" disabled={!v.preview} onClick={()=>togglePreview(v)} aria-label={`${preview.id===id && preview.playing ? 'Pausar' : 'Reproduzir'} prévia de ${label}`} title={v.preview ? 'Ouvir prévia oficial' : 'Prévia indisponível'}>{preview.id===id && preview.playing ? 'Ⅱ' : '▶'}</button>
                  <button type="button" className="tts-card-favorite" onClick={()=>toggleFav(id)} aria-pressed={isFavorite} aria-label={`${isFavorite ? 'Remover' : 'Adicionar'} ${label} ${isFavorite ? 'dos' : 'aos'} favoritos`}><svg viewBox="0 0 24 24" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z" /></svg></button>
                  <button type="button" className="tts-card-action" aria-expanded={expandedVoice===id} aria-label={`${expandedVoice===id ? 'Ocultar' : 'Mostrar'} detalhes de ${label}`} onClick={()=>setExpandedVoice(expandedVoice===id ? null : id)}>⌄</button>
                </div>
                {preview.id === id && preview.error && <small className="tts-preview-error" role="alert">{preview.error}</small>}
                <div className={'tts-card-expand'+(expandedVoice===id?' is-expanded':'')} aria-hidden={expandedVoice!==id}>
                  <div><div className="tts-preview"><strong>{label}</strong><p>{language}</p>{v.raw?.category && <p>Categoria: {v.raw.category}</p>}{description && <p>{description}</p>}</div></div>
                </div>
              </div>
            }) }
            { catalog.configured && filteredVoices.length === 0 && <div className="tts-empty"><strong>Nenhuma voz encontrada</strong><span>Tente remover filtros ou ajustar pesquisa.</span></div> }
            <style jsx>{`
              .tts-voice-list { gap: 6px; padding: 3px; }
              .tts-voice-card { position: relative; flex-shrink: 0; border: 1px solid #29292c; border-radius: 16px; background: linear-gradient(145deg, #19191b, #111113); box-shadow: 0 4px 14px #00000020; font-family: var(--jakarta), 'Plus Jakarta Sans', sans-serif; transition: border-color .2s ease, background .2s ease, box-shadow .2s ease; }
              .tts-voice-card:hover { border-color: #515155; background: linear-gradient(145deg, #202023, #171719); box-shadow: 0 6px 20px #00000035; }
              .tts-voice-card.on { border-color: #a1a1aa; background: linear-gradient(145deg, #252528, #1b1b1e); box-shadow: inset 3px 0 #e4e4e7, 0 4px 16px #00000030; }
              .tts-voice-select { display: flex; align-items: flex-start; gap: 10px; width: 100%; padding: 10px 48px 10px 10px; border: 0; border-radius: 15px; background: transparent; color: #f4f4f5; text-align: left; font: inherit; cursor: pointer; }
              .tts-card-avatar { position: relative; display: flex; align-items: center; justify-content: center; width: 42px; height: 42px; flex-shrink: 0; border-radius: 50%; border: 1px solid #515155; background: radial-gradient(circle at 30% 20%, #424247, #242427); box-shadow: inset 0 1px 0 #ffffff18, 0 3px 8px #00000030; color: #e4e4e7; font-size: 13px; font-weight: 600; letter-spacing: .04em; }
              .tts-card-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
              .tts-card-check { position: absolute; right: -3px; bottom: -2px; display: grid; place-items: center; width: 17px; height: 17px; border: 2px solid #252528; border-radius: 50%; background: #e4e4e7; color: #18181b; font-size: 10px; }
              .tts-card-info { display: flex; flex-direction: column; gap: 3px; min-width: 0; width: 100%; }
              .tts-card-info b { color: #f4f4f5; font-size: 13px; font-weight: 600; line-height: 1.4; letter-spacing: -.025em; overflow-wrap: anywhere; }
              .tts-card-language { color: #b4b4bd; font-size: 11px; font-weight: 500; line-height: 1.5; }
              .tts-card-expand { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .2s ease; }
              .tts-card-expand.is-expanded { grid-template-rows: 1fr; }
              .tts-card-expand > div { min-height: 0; overflow: hidden; }
              .tts-preview { margin: 0 10px 10px; padding: 10px; border-top: 1px solid #303034; color: #d4d4d8; font-size: 12px; }
              .tts-preview > span { display: flex; align-items: center; gap: 6px; font-weight: 600; }
              .tts-preview small { display: block; margin-top: 6px; color: #a1a1aa; font-size: 11px; }
              .tts-card-description { margin-top: 10px; color: #a1a1aa; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
              .tts-card-description summary { cursor: pointer; color: #d4d4d8; }
              .tts-card-description p { margin: 6px 0 0; }
              .tts-card-favorite { position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 34px; height: 34px; padding: 8px; border: 1px solid transparent; border-radius: 50%; background: transparent; color: #92929c; cursor: pointer; transition: color .2s ease, background .2s ease; }
              .tts-card-favorite svg { width: 17px; height: 17px; }
              .tts-card-favorite:hover { color: #fafafa; background: #ffffff0a; }
              .tts-card-favorite[aria-pressed='true'] { color: #e4e4e7; }
              .tts-voice-select:focus-visible, .tts-card-favorite:focus-visible { outline: 2px solid #e4e4e7; outline-offset: 2px; }
              .tts-results-summary { display: flex; flex-direction: column; gap: 3px; margin: 4px 3px 8px; color: #d4d4d8; font-size: 11px; font-weight: 600; }
              .tts-results-summary > span { display: inline-block; margin-right: 4px; }
              .tts-results-summary small { color: #71717a; font-size: 10px; font-weight: 400; }
              .tts-voice-card, .tts-voice-card:hover, .tts-voice-card.on { background: #111113; box-shadow: none; border-radius: 12px; }
              .tts-voice-card.on { border-color: #a1a1aa; background: #171719; }
              .tts-card-row { display: flex; align-items: center; min-height: 82px; padding: 4px; gap: 1px; }
              .tts-voice-select { align-items: center; flex: 1; min-width: 0; padding: 6px; gap: 8px; }
              .tts-card-avatar { width: 40px; height: 40px; background: #29292d; box-shadow: none; }
              .tts-card-info b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.2; }
              .tts-card-language { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
              .tts-card-info .tts-professional-badge { align-self: flex-start; font-size: 9px; }
              .tts-card-action, .tts-card-favorite { position: static; flex: none; display: grid; place-items: center; width: 27px; height: 32px; padding: 4px; border: 0; border-radius: 6px; background: transparent; color: #a1a1aa; cursor: pointer; font-size: 12px; }
              .tts-card-action:hover, .tts-card-favorite:hover { color: #fafafa; background: #ffffff0a; }
              .tts-card-action:disabled { opacity: .35; cursor: not-allowed; }
              .tts-card-favorite svg { width: 16px; height: 16px; }
              .tts-preview p { margin: 6px 0 0; overflow-wrap: anywhere; line-height: 1.5; }
              .tts-preview-error { display: block; margin: 0 10px 8px; color: #fca5a5; }
              .tts-voice-list { gap: 8px; padding: 2px 2px 2px 0; }
              .tts-voice-card, .tts-voice-card:hover { border: 1px solid #ffffff20; border-radius: 12px; background: rgba(8,8,8,.58); box-shadow: inset 0 1px #ffffff0c; }
              .tts-voice-card:hover { border-color: #ffffff45; background: rgba(255,255,255,.09); }
              .tts-voice-card.on { border-color: #a1a1aa; background: rgba(255,255,255,.13); }
              .tts-card-row { min-height: 72px; padding: 5px; gap: 1px; }
              .tts-voice-select { padding: 5px; gap: 8px; }
              .tts-card-avatar { width: 38px; height: 38px; border-color: #515159; background: #303034; }
              .tts-card-info { gap: 3px; }
              .tts-card-info b { font-size: 12px; }
              .tts-card-language { color: #9d9da6; font-size: 10px; }
              .tts-card-info .tts-professional-badge { color: #d4d4d8; background: #303034; border-color: #45454b; }
              .tts-card-action, .tts-card-favorite { width: 25px; height: 30px; }
              .tts-card-play { width: 30px; height: 30px; border: 1px solid #4b4b52; border-radius: 50%; background: #29292e; color: #f4f4f5; font-size: 11px; }
              .tts-card-action:focus-visible { outline: 2px solid #e4e4e7; outline-offset: 2px; }
              @media (prefers-reduced-motion: reduce) { .tts-voice-card, .tts-card-favorite, .tts-card-expand { transition: none; } }
            `}</style>
          </div>
        </aside>

        {/* Center: Editor */}
        <section className={`tts-panel tts-editor-panel ${mobileTab==='editor'?'tts-mobile-active':''}`}>
          <div className="tts-editor-bar">
            <div className="tts-selected-voice">
              <span className="tts-selected-avatar">
                <span className="tts-avatar" aria-hidden="true">{selectedInitials || <I.wave style={{width:14,height:14}} />}</span>
              </span>
              <div>
                <b>{selectedVoiceLabel || 'Nenhuma voz selecionada'}</b>
                <span>{savedVoice ? `${selectedVoiceInfo?.gender || 'Não identificado'} · ${selectedVoiceInfo?.headerLanguage || 'Idioma não informado'}` : 'Selecione uma voz na biblioteca para continuar'}</span>
              </div>
            </div>
            <div className="tts-editor-actions">
              <input id="tts-txt-input" type="file" accept=".txt" style={{position:'absolute',left:'-9999px',width:1,height:1,opacity:0}} onChange={async e => { const f=e.target.files?.[0]; if(!f) return; const txt=await f.text(); setTexto(txt); e.target.value=''; notify('TXT importado', f.name) }}/>
              <label htmlFor="tts-txt-input" className="btn" style={{cursor:'pointer'}}><I.upload style={{width:15,height:15}} /> Importar TXT</label>
              <button className="btn" disabled title="Suporte a DOCX disponível em versão futura."><I.upload style={{width:15,height:15}} /> Importar DOCX</button>
            </div>
          </div>
          <textarea className="input tts-textarea" rows="12" value={texto} onChange={e=>setTexto(e.target.value)} placeholder="Digite ou cole o texto da narração aqui..." aria-label="Texto da narração" />
          <div className="tts-counters">
            <span>{charCount} caracteres · {wordCount} palavras</span>
          </div>
          <label className="tts-field-label" htmlFor="tts-project-name">Nome do projeto</label>
          <input id="tts-project-name" className="input tts-audio-name" value={nomeAudio} onChange={e=>setNomeAudio(e.target.value)} placeholder="Nome do áudio" />
          <div className="tts-editor-selects">
            <div><span className="tts-field-label">Canal</span><PillSelect headerLabel="Canal" items={[{v:'',l:'Sem canal'},...channels.map(c=>({v:c.id,l:c.name}))]} selectedLabel={channelId} onChange={setChannelId} ariaLabel="Associar a canal"/></div>
            <div><span className="tts-field-label">Ideia</span><PillSelect headerLabel="Ideia" items={[{v:'',l:'Sem ideia'},...ideas.map(i=>({v:i.id,l:i.title}))]} selectedLabel={ideaId} onChange={setIdeaId} ariaLabel="Associar a ideia"/></div>
          </div>
          <div className="tts-editor-submit">
          <button type="button" className="btn btn-primary tts-generate" disabled={!canGenerate} onClick={async ()=>{
            if (!window.confirm('Gerar áudio pode consumir créditos ElevenLabs. Deseja continuar?')) return
            const r = await fetch('/api/narrations', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ title:nomeAudio, text:texto, voice:savedVoice, model, speed, volume, channelId:channelId||null, ideaId:ideaId||null, generate:true }) }).catch(()=>null)
            if(r && r.ok){ const saved=await r.json(); setNarrations(x=>[saved,...x]); notify('Áudio gerado','Narração salva com áudio.','success') } else { const d = r ? await r.json().catch(()=>({})) : {}; notify('Erro', d.error || 'Não foi possível gerar o áudio.', 'warn') }
          }}><I.wave style={{width:16,height:16}} /> Gerar Áudio</button>
          <button type="button" className="btn" disabled={saving || !nomeAudio.trim() || !texto.trim()} onClick={async ()=>{
            setSaving(true)
            const r = await fetch('/api/narrations', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ title:nomeAudio, text:texto, voice:savedVoice, model, speed, channelId:channelId||null, ideaId:ideaId||null }) }).catch(()=>null)
            if(r && r.ok){ const saved=await r.json(); setNarrations(x=>[saved,...x]); notify('Projeto salvo', saved.title) } else { const d = r ? await r.json().catch(()=>({})) : {}; notify('Erro', d.error || 'Não foi possível salvar.', 'warn') }
            setSaving(false)
          }}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 3h13l3 3v15H4z"/><path d="M7 3v6h9V3M8 21v-8h8v8"/></svg> Salvar projeto</button>
          </div>
          <style jsx>{`
            .tts-textarea { min-height: 240px; padding: 16px; border-radius: 12px; line-height: 1.7; }
            .tts-textarea:focus-visible, .tts-audio-name:focus-visible { border-color: #a1a1aa; outline: 2px solid #71717a; outline-offset: 2px; }
            .tts-counters { justify-content: flex-start; padding: 8px 2px 18px; }
            .tts-field-label { display: block; margin-bottom: 8px; color: #a1a1aa; font-size: 12px; font-weight: 600; }
            .tts-audio-name { width: 100%; margin: 0 0 18px; padding: 11px 12px; border-radius: 10px; }
            .tts-editor-selects, .tts-editor-submit { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
            .tts-editor-submit { border-top: 1px solid #252528; margin-top: 20px; padding-top: 20px; }
            .tts-editor-submit .btn { min-height: 44px; justify-content: center; }
            .tts-editor-submit .tts-generate { width: 100% !important; }
            @media (max-width: 640px) { .tts-editor-selects, .tts-editor-submit { grid-template-columns: 1fr; } }
          `}</style>
        </section>

        {/* Right: Settings / Results */}
        <aside className={`tts-panel tts-settings ${mobileTab==='settings'?'tts-mobile-active':''}`}>
          <div className="tts-settings-tabs" role="tablist" aria-label="Painel de configurações">
            <button role="tab" aria-selected={tab==='config'} className={`pill ${tab==='config'?'on':''}`} onClick={()=>setTab('config')}>Configurações</button>
            <button role="tab" aria-selected={tab==='results'} className={`pill ${tab==='results'?'on':''}`} onClick={()=>setTab('results')}>Resultados</button>
          </div>
          {tab==='config' ? (
            <div className="tts-settings-scroll">
              <p className="tts-settings-note"><strong>Opções não aplicadas à geração</strong><br />Velocidade, volume e legendas ainda não afetam o áudio gerado.</p>
              <div className="tts-field">
                <label htmlFor="tts-speed">Velocidade <small>· não aplicada à geração</small></label>
                <input id="tts-speed" type="range" min="0.5" max="2" step="0.05" value={speed} onChange={e=>setSpeed(parseFloat(e.target.value))} />
                <span className="tts-field-value">{speed.toFixed(2)}x</span>
              </div>
              <div className="tts-field">
                <label htmlFor="tts-volume">Volume <small>· não aplicado à geração</small></label>
                <input id="tts-volume" type="range" min="0" max="100" value={volume} onChange={e=>setVolume(parseInt(e.target.value))} />
                <span className="tts-field-value">{volume}%</span>
              </div>
              <div className="tts-field">
                <label htmlFor="tts-caption">Formato de legenda <small>· não gerada atualmente</small></label>
                <select id="tts-caption" className="input" value={captionFormat} onChange={e=>setCaptionFormat(e.target.value)}>
                  <option>SRT</option><option>VTT</option><option>ASS</option>
                </select>
              </div>
              <div className="tts-field">
                <label htmlFor="tts-segment">Duração de segmentos (s)</label>
                <input id="tts-segment" type="number" min="1" max="30" value={segmentDuration} onChange={e=>setSegmentDuration(parseInt(e.target.value) || 1)} className="input" />
              </div>
              <div className="tts-field">
                <label htmlFor="tts-words">Palavras por legenda</label>
                <input id="tts-words" type="number" min="1" max="30" value={wordsPerCaption} onChange={e=>setWordsPerCaption(parseInt(e.target.value) || 1)} className="input" />
              </div>
            </div>
          ) : (
            <div className="tts-results">
              {historyStatus === 'loading' ? <div className="tts-empty" role="status"><strong>Carregando histórico…</strong></div> : historyStatus === 'error' ? <div className="tts-empty" role="alert"><strong>Não foi possível carregar o histórico.</strong><span>Tente novamente mais tarde.</span></div> : narrations.length === 0 ? <div className="tts-empty"><strong>Sem resultados ainda</strong><span>Os áudios gerados aparecerão aqui.</span></div> : (
                <>{narrations.map(n=>(
                  <article key={n.id} className="tts-panel" style={{padding:10}}>
                    <b className="tts-panel-title">{n.title}</b>
                    <p className="small dim">{n.voice} · {n.model} · {n.status}</p>
                    {n.audioPath ? <audio controls style={{width:'100%',marginTop:8}} src={n.audioPath}/> : <p className="small dim">Sem áudio gerado.</p>}
                  </article>
                ))}</>
              )}
            </div>
          )}
          <div className="tts-field tts-active-model">
            <label>Modelo ElevenLabs · aplicado à geração</label>
            <PillSelect headerLabel="Modelo" items={[{v:'eleven_multilingual_v2',l:'eleven_multilingual_v2'}]} selectedLabel={model} onChange={setModel} ariaLabel="Modelo ElevenLabs"/>
          </div>
        </aside>
      </div>
    </Shell>
  )
}
