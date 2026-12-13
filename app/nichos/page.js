'use client'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { useEffect, useState } from 'react'

function fmtCount(v) {
  if (v === null || v === undefined || v === '') return '—'
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  if (n >= 1e9) return n.toFixed(0)
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + ' M'
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + ' mil'
  return String(Math.round(n))
}

function fmtDuration(sec) {
  if (sec === null || sec === undefined || sec === '') return '—'
  const n = Number(sec)
  if (!Number.isFinite(n) || n < 0) return '—'
  const h = Math.floor(n / 3600)
  const m = Math.floor((n % 3600) / 60)
  const s = Math.floor(n % 60)
  const ss = String(s).padStart(2, '0')
  if (h) return h + ':' + String(m).padStart(2, '0') + ':' + ss
  return m + ':' + ss
}

function fmtDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (!isFinite(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function timeAgo(iso) {
  if (!iso) return '—'
  const ts = new Date(iso).getTime()
  if (!isFinite(ts)) return '—'
  const sec = Math.floor((Date.now() - ts) / 1000)
  if (sec < 60) return '' + Math.max(sec, 0) + ' s'
  const min = Math.floor(sec / 60)
  if (min < 60) return '' + min + ' min'
  const hr = Math.floor(min / 60)
  if (hr < 24) return '' + hr + (hr === 1 ? ' hour' : ' hours')
  const day = Math.floor(hr / 24)
  if (day < 7) return '' + day + (day === 1 ? ' dia' : ' days')
  if (day < 30) {
    const sem = Math.floor(day / 7)
    return '' + sem + (sem === 1 ? ' semana' : ' semanas')
  }
  if (day < 365) {
    const mon = Math.floor(day / 30)
    return '' + mon + (mon === 1 ? ' mês' : ' meses')
  }
  const ano = Math.floor(day / 365)
  return '' + ano + (ano === 1 ? ' ano' : ' anos')
}

const DAY_MS = 86400000
const FAV_KEY = 'crouton:favoritos'

const CATS = [
  { key: 'explodindo', label: 'Explodindo Agora', emoji: '🔥' },
  { key: 'subindo', label: 'Rising Fast', emoji: '📈' },
  { key: 'atracao', label: 'High Traction', emoji: '🚀' },
  { key: 'potencial', label: 'Potencial Forte', emoji: '🌱' },
  { key: 'recente', label: 'Recent Traction', emoji: '📊' },
  { key: 'outliers', label: 'Outliers', emoji: '⚡' },
  { key: 'novos', label: 'New videos', emoji: '✨' },
]

/* Metrics calculáveis: média histórica views/dia (views ÷ idade em days).
   This is not current growth speed — the API provides no time-series history. */
function idadeDias(v) {
  if (!v.pubTs) return null
  const d = (Date.now() - v.pubTs) / DAY_MS
  return d < 0 ? 0 : d
}
function mediaDia(v) {
  const d = idadeDias(v)
  if (d === null || d <= 0) return v.viewNum / Math.max(d || 0, 0.05)
  return v.viewNum / d
}
function engaj(v) {
  if (!v.likeNum && !v.commentNum) return 0
  if (!v.viewNum) return 0
  return (v.likeNum + v.commentNum) / v.viewNum
}
function mediana(arr) {
  const a = [...arr].filter(Number.isFinite).sort((x, y) => x - y)
  if (!a.length) return null
  const m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}

function catPredicate(key, v, ctx) {
  const d = idadeDias(v)
  const md = mediaDia(v)
  const views = v.viewNum
  const { medViews, medMedia, medEngaj } = ctx
  switch (key) {
    case 'explodindo':
      return d !== null && d <= 7 && medViews !== null && views >= 3 * medViews && md >= (medMedia ? 3 * medMedia : 0)
    case 'subindo':
      return d !== null && d <= 30 && medMedia !== null && md >= 2 * medMedia
    case 'atracao':
      return medViews !== null && views >= 2 * medViews && (medEngaj === null || engaj(v) >= medEngaj)
    case 'potencial':
      return medViews !== null && views >= 1.5 * medViews && medMedia !== null && md >= 1.5 * medMedia
    case 'recente':
      return d !== null && d <= 30 && medViews !== null && views >= medViews
    case 'outliers':
      return medViews !== null && views >= 5 * medViews
    case 'novos':
      return d !== null && d <= 7
    default:
      return false
  }
}

const EMPTY_ADV = { minViews: '', maxViews: '', minLikes: '', minDur: '', maxDur: '', pub: '', canal: '' }

export default function Niches() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [query, setQuery] = useState('')
  const [idioma, setLanguage] = useState('pt-BR')
  const [regiao, setRegiao] = useState('BR')
  const [loading, setLoading] = useState(false)
  const [live, setLive] = useState(null)
  const [erro, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [selectedChannel, setSelectedChannel] = useState(null)

  const [catKey, setCatKey] = useState('')
  const [ordenacao, setOrdenacao] = useState('popular')
  const [periodo, setPeriodo] = useState('qualquer')
  const [formato, setFormato] = useState('todos')
  const [adv, setAdv] = useState(EMPTY_ADV)
  const [advOpen, setAdvOpen] = useState(false)
  const [buscaLocal, setBuscaLocal] = useState('')
  const [favIds, setFavIds] = useState([])
  const [favOnly, setFavOnly] = useState(false)
  const [favStore, setFavStore] = useState({})

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FAV_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setFavIds(parsed.map((f) => f.id).filter(Boolean))
          const store = {}
          for (const f of parsed) if (f && f.id) store[f.id] = f
          setFavStore(store)
        }
      }
    } catch {}
  }, [])

  // Estados de solicitacao de analise de canal
  const [channelAnalysis, setChannelAnalysis] = useState(null)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const channels = live?.results?.channels || []
  const videosRaw = live?.results?.videos || []
  const totalChannels = live?.totals?.channels ?? channels.length
  const totalVideos = live?.totals?.videos ?? videosRaw.length

  const filtrar = (v) => ({
    ...v,
    viewNum: Number(v.viewCount || 0),
    likeNum: Number(v.likeCount || 0),
    commentNum: Number(v.commentCount || 0),
    pubTs: v.publishedAt ? new Date(v.publishedAt).getTime() : 0,
  })

  const base = videosRaw.map(filtrar).filter((x) => x.id)

  const ctx = {
    medViews: mediana(base.map((v) => v.viewNum)),
    medMedia: mediana(base.map(mediaDia)),
    medEngaj: mediana(base.map(engaj)),
  }

  const advCount = Object.entries(adv).filter(([k, val]) => {
    if (k === 'canal' || k === 'pub') return Boolean(String(val).trim())
    return val !== '' && Number.isFinite(Number(val))
  }).length

  const filtrados = () => {
    let v = [...base]
    if (favOnly) v = v.filter((x) => favIds.includes(x.id))
    if (catKey) v = v.filter((x) => catPredicate(catKey, x, ctx))
    if (periodo !== 'qualquer') {
      const days = periodo === '7d' ? 7 : periodo === '30d' ? 30 : 90
      v = v.filter((x) => x.pubTs && (Date.now() - x.pubTs) <= days * DAY_MS)
    }
    if (formato === 'long') v = v.filter((x) => x.durationSeconds != null && x.durationSeconds > 900)
    else if (formato === 'curto') v = v.filter((x) => x.durationSeconds != null && x.durationSeconds <= 900)
    else if (formato === 'shorts') v = v.filter((x) => x.durationSeconds != null && x.durationSeconds <= 60)

    if (advCount > 0) {
      const num = (val) => (val === '' ? null : Number(val))
      const minViews = num(adv.minViews), maxViews = num(adv.maxViews), minLikes = num(adv.minLikes)
      const minDur = num(adv.minDur), maxDur = num(adv.maxDur)
      const pubTs = adv.pub ? new Date(adv.pub).getTime() : null
      const canal = String(adv.canal || '').trim().toLowerCase()
      v = v.filter((x) => {
        if (minViews !== null && x.viewNum < minViews) return false
        if (maxViews !== null && x.viewNum > maxViews) return false
        if (minLikes !== null && x.likeNum < minLikes) return false
        if (minDur !== null && (x.durationSeconds == null || x.durationSeconds < minDur)) return false
        if (maxDur !== null && (x.durationSeconds == null || x.durationSeconds > maxDur)) return false
        if (Number.isFinite(pubTs) && x.pubTs < pubTs) return false
        if (canal && !(x.channelName || '').toLowerCase().includes(canal)) return false
        return true
      })
    }

    if (buscaLocal.trim()) {
      const q = buscaLocal.trim().toLowerCase()
      v = v.filter((x) =>
        (x.title || '').toLowerCase().includes(q) ||
        (x.channelName || '').toLowerCase().includes(q)
      )
    }

    if (ordenacao === 'recent') v.sort((a, b) => b.pubTs - a.pubTs)
    else if (ordenacao === 'liked') v.sort((a, b) => b.likeNum - a.likeNum)
    else v.sort((a, b) => b.viewNum - a.viewNum)
    return v
  }

  const buscar = async (e) => {
    e?.preventDefault()
    if (!query.trim()) { notify('Attention', 'Enter a term to search YouTube.', 'warn'); return }
    setLoading(true); setError(''); setLive(null)
    try {
      const res = await fetch('/api/nichos?query=' + encodeURIComponent(query.trim()) + '&language=' + idioma + '&region=' + regiao)
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }))
        throw new Error(err.error || 'Falha na busca')
      }
      const data = await res.json()
      setLive(data)
      notify('Results loaded', `${data.totals?.channels || 0} channels · ${data.totals?.videos || 0} videos found`)
    } catch (err) {
      setError(err.message)
      notify('Error', err.message, 'warn')
    } finally { setLoading(false) }
  }

  const analyzeChannel = async (channelId, channelName) => {
    setSelectedChannel({ id: channelId, name: channelName })
    setLoadingAnalysis(true)
    try {
      const res = await fetch('/api/nichos/channel?id=' + encodeURIComponent(channelId))
      if (!res.ok) throw new Error('Unable to analyze the channel.')
      const items = await res.json()
      setChannelAnalysis(items)
    } catch (err) {
      notify('Error', err.message, 'warn')
    } finally { setLoadingAnalysis(false) }
  }

  const carregarMais = async () => {
    if (!live || loadingMore) return
    const channelsToken = live.channelsToken || live.pageToken || null
    const videosToken = live.videosToken || live.nextPageToken || null
    if (!channelsToken && !videosToken) return
    setLoadingMore(true)
    try {
      const res = await fetch('/api/nichos?query=' + encodeURIComponent(query.trim()) + '&language=' + idioma + '&region=' + regiao + '&channelsToken=' + (channelsToken || '') + '&videosToken=' + (videosToken || ''))
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }))
        throw new Error(err.error || 'Unable to load more')
      }
      const data = await res.json()
      setLive(prev => {
        if (!prev) return data
        const seenV = new Set((prev.results?.videos || []).map(v => v.id))
        const newV = (data.results?.videos || []).filter(v => !seenV.has(v.id))
        const seenC = new Set((prev.results?.channels || []).map(c => c.id))
        const newC = (data.results?.channels || []).filter(c => !seenC.has(c.id))
        const mergedVideos = [...(prev.results?.videos || []), ...newV]
        const mergedChannels = [...(prev.results?.channels || []), ...newC]
        return {
          ...prev,
          results: { channels: mergedChannels, videos: mergedVideos, search: { channels: mergedChannels, videos: mergedVideos } },
          totals: { channels: mergedChannels.length, videos: mergedVideos.length },
          channelsToken: data.channelsToken || null,
          videosToken: data.videosToken || null,
          nextPageToken: data.nextPageToken || null,
          pageToken: data.pageToken || null,
        }
      })
    } catch (err) {
      notify('Error', err.message, 'warn')
    } finally { setLoadingMore(false) }
  }

  const toggleFav = (v) => {
    const id = v.id
    try {
      const raw = localStorage.getItem(FAV_KEY)
      const list = raw ? JSON.parse(raw) : []
      const idx = list.findIndex((f) => f.id === id)
      if (idx >= 0) list.splice(idx, 1)
      else list.push({ ...v, savedAt: Date.now() })
      localStorage.setItem(FAV_KEY, JSON.stringify(list))
      setFavIds(list.map((f) => f.id).filter(Boolean))
      const store = {}
      for (const f of list) if (f && f.id) store[f.id] = f
      setFavStore(store)
      notify(idx >= 0 ? 'Removido dos favoritos' : 'Salvo nos favoritos', v.title || id)
    } catch {
      notify('Error', 'Unable to save favorite.', 'warn')
    }
  }

  const favoritosVisiveis = favIds.map((id) => favStore[id]).filter((v) => v && v.id)
  const lista = filtrados()
  const hasActiveFilters = catKey || ordenacao !== 'popular' || periodo !== 'qualquer' || formato !== 'todos' || advCount > 0 || buscaLocal || favOnly

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="page-head" style={{ flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h1>Buscador de Nichos</h1>
          <p className="sub">Exploração de vídeos do YouTube e oportunidades de conteúdo</p>
        </div>
      </div>

      <form onSubmit={buscar} className="card" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }} aria-label="Niche search">
        <div style={{ flex: '1 1 260px' }}>
          <label htmlFor="niches-query" style={{ fontSize: 12, color: 'var(--txt2)' }}>Palavra-chave (YouTube Data API v3)</label>
          <input id="niches-query" className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ex.: true crime, terror, investigação" />
        </div>
        <div style={{ flex: '0 1 150px' }}>
          <label htmlFor="niches-idioma" style={{ fontSize: 12, color: 'var(--txt2)' }}>Idioma</label>
          <select id="niches-idioma" className="input" value={idioma} onChange={(e) => setLanguage(e.target.value)}>
            {['pt-BR', 'en-US', 'es', 'fr', 'de'].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        <div style={{ flex: '0 1 120px' }}>
          <label htmlFor="niches-regiao" style={{ fontSize: 12, color: 'var(--txt2)' }}>Região</label>
          <select id="niches-regiao" className="input" value={regiao} onChange={(e) => setRegiao(e.target.value)}>
            {['BR', 'US', 'PT', 'ES', 'FR', 'DE', 'MX'].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <button className="btn btn-primary" disabled={loading} style={{ alignSelf: 'stretch', minWidth: 120 }}>
          {loading ? 'Buscando…' : <><I.search /> Buscar</>}
        </button>
      </form>

      {erro && <div className="card" role="alert" style={{ borderColor: '#7f1d1d', background: '#1f1013', color: '#fca5a5', marginBottom: 16 }}>{erro}</div>}

      {loading && <div className="card" role="status" style={{ textAlign: 'center', color: 'var(--txt2)', marginBottom: 16 }}><span className="spin" /> Loading videos reais do YouTube…</div>}

      {live && (
        <div style={{ marginBottom: 20 }}>
          <div className="refine-section">
            <div className="dim" style={{ fontSize: 10, color: 'var(--txt3)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8, textAlign: 'center' }}>Descoberta inteligente</div>
            <div className="cat-bar" role="tablist" aria-label="Categorys inteligentes">
              {CATS.map((c) => {
                const count = base.filter((v) => catPredicate(c.key, v, ctx)).length
                return (
                  <button
                    key={c.key}
                    role="tab"
                    aria-selected={catKey === c.key}
                    tabIndex={catKey === c.key ? 0 : -1}
                    className={`cat-chip ${catKey === c.key ? 'on' : ''}`}
                    onClick={() => setCatKey(catKey === c.key ? '' : c.key)}
                    type="button"
                  >
                    <span className="cat-emoji">{c.emoji}</span> {c.label}
                    <span className="cat-count">{count}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="refine-section">
            <div className="refine-title">Refinement</div>
            <div className="refine-row">
              <div className="refine-item">
                              <label htmlFor="niches-buscar-local" style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Busca</label>
                              <input id="niches-buscar-local" className="input" style={{ maxWidth: 260 }} value={buscaLocal} onChange={(e) => setBuscaLocal(e.target.value)} placeholder="Título ou canal…" aria-label="Buscar localmente por título ou canal" />
              </div>
              <div className="refine-item">
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Favorites</label>
                <button className="pill btn-ghost" type="button" onClick={() => setFavOnly(!favOnly)}>♥ {favIds.length}</button>
              </div>
              <div className="refine-item">
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Advanced filters</label>
                <button className={`pill ${advOpen ? 'on' : ''}`} type="button" onClick={() => setAdvOpen(!advOpen)}>Advanced{advCount ? ` (${advCount})` : ''}</button>
              </div>
            </div>
            <div className="refine-row">
              <div className="refine-item" style={{ flex: '1 1 160px' }}>
                              <label htmlFor="niches-ordenar" style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Ordenar</label>
                              <select id="niches-ordenar" className="input refine-select" value={ordenacao} onChange={(e) => setOrdenacao(e.target.value)}>
                                <option value="popular">Most viewed</option>
                                <option value="recent">Most recent</option>
                                <option value="liked">Most liked</option>
                              </select>
                            </div>
                            <div className="refine-item" style={{ flex: '1 1 160px' }}>
                              <label htmlFor="niches-periodo" style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Period</label>
                              <select id="niches-periodo" className="input refine-select" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                                <option value="any">Any</option>
                                <option value="7d">Last 7 days</option>
                                <option value="30d">Last 30 days</option>
                                <option value="90d">Last 90 days</option>
                              </select>
                            </div>
                            <div className="refine-item" style={{ flex: '1 1 160px' }}>
                              <label htmlFor="niches-formato" style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Format</label>
                              <select id="niches-formato" className="input refine-select" value={formato} onChange={(e) => setFormato(e.target.value)}>
                                <option value="all">All</option>
                                <option value="long">Long (&gt;15 min)</option>
                                <option value="short">Short</option>
                                <option value="shorts">Shorts (&le; 60s)</option>
                              </select>
                            </div>
            </div>
          </div>

          <div className="summary-line">
            <span>Loaded <b>{base.length}</b> · After filtering <b>{lista.length}</b> · Favorites <b>{favIds.length}</b></span>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {(live.videosToken || live.channelsToken || live.nextPageToken || live.pageToken) && <button className="btn" type="button" disabled={loadingMore} onClick={carregarMais}>{loadingMore ? 'Loading…' : 'Load more videos'}</button>}
              <span className="summary-hint">Limpar filtros</span>
            </span>
          </div>

          <p className="summary-note">Filters apply only to videos loaded from the API — they do not represent all YouTube videos. Categories are heuristics based on historical averages (views ÷ age); current growth speed cannot be inferred.</p>

          {advOpen && (
            <div className="card adv-panel">
              <div className="adv-grid">
                              <div className="field">
                                <label htmlFor="adv-min-views">Min. views</label>
                                <input id="adv-min-views" className="input" type="number" min="0" value={adv.minViews} onChange={(e) => setAdv({ ...adv, minViews: e.target.value })} placeholder="Ex.: 100000" />
                              </div>
                              <div className="field">
                                <label htmlFor="adv-max-views">Max. views</label>
                                <input id="adv-max-views" className="input" type="number" min="0" value={adv.maxViews} onChange={(e) => setAdv({ ...adv, maxViews: e.target.value })} placeholder="Ex.: 1000000" />
                              </div>
                              <div className="field">
                                <label htmlFor="adv-min-likes">Min. likes</label>
                                <input id="adv-min-likes" className="input" type="number" min="0" value={adv.minLikes} onChange={(e) => setAdv({ ...adv, minLikes: e.target.value })} placeholder="Ex.: 1000" />
                              </div>
                              <div className="field">
                                <label htmlFor="adv-min-dur">Minimum duration (s)</label>
                                <input id="adv-min-dur" className="input" type="number" min="0" value={adv.minDur} onChange={(e) => setAdv({ ...adv, minDur: e.target.value })} placeholder="Ex.: 60" />
                              </div>
                              <div className="field">
                                <label htmlFor="adv-max-dur">Maximum duration (s)</label>
                                <input id="adv-max-dur" className="input" type="number" min="0" value={adv.maxDur} onChange={(e) => setAdv({ ...adv, maxDur: e.target.value })} placeholder="Ex.: 900" />
                              </div>
                              <div className="field">
                                <label htmlFor="adv-pub">Published desde</label>
                                <input id="adv-pub" className="input" type="date" value={adv.pub} onChange={(e) => setAdv({ ...adv, pub: e.target.value })} />
                              </div>
                              <div className="field">
                                <label htmlFor="adv-canal">Channel name</label>
                                <input id="adv-canal" className="input" type="text" value={adv.canal} onChange={(e) => setAdv({ ...adv, canal: e.target.value })} placeholder="Ex.: Channel…" />
                              </div>
                            </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                <button className="btn" type="button" onClick={() => setAdvOpen(false)}>Aplicar</button>
                {advCount > 0 && <span className="badge">{advCount} ativo</span>}
              </div>
            </div>
          )}

          <section>
            <h3 style={{ fontSize: 14, marginBottom: 8 }}>Vídeos ({lista.length})</h3>
            <div className="grid video-grid">
              {lista.map((v) => {
                const watchUrl = v.watchUrl || ('https://www.youtube.com/watch?v=' + v.id)
                const isShortCandidate = v.isShortCandidate || (v.durationSeconds != null && v.durationSeconds <= 60)
                const isLong = v.durationSeconds != null && v.durationSeconds > 900
                const isFav = favIds.includes(v.id)
                return (
                  <article className="video-card" key={v.id}>
                    <a href={watchUrl} target="_blank" rel="noopener noreferrer" aria-label={'Watch ' + (v.title || 'video')} className="video-media-link">
                      <span className="video-media">
                        {v.thumbnail ? (
                          <img className="thumb-video" src={v.thumbnail} alt={v.title || 'Video thumbnail'} loading="lazy" />
                        ) : (
                          <span className="thumb-video thumb-fallback">No thumbnail</span>
                        )}
                        <span className="video-duration">{fmtDuration(v.durationSeconds)}</span>
                      </span>
                    </a>
                    <button
                      type="button"
                      className={`fav-btn ${isFav ? 'on' : ''}`}
                      aria-label={isFav ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                      aria-pressed={isFav}
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFav(v) }}
                    >
                      <svg viewBox="0 0 24 24" fill={isFav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
                        <path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 5.8a5 5 0 1 1 7.5 6.8z" />
                      </svg>
                    </button>
                    <div className="video-body">
                      <a href={watchUrl} target="_blank" rel="noopener noreferrer" className="video-title" title={v.title}>
                        {v.title || 'No title'}
                      </a>
                      <div className="video-author">
                        {v.channelAvatar && (
                          <a href={v.channelUrl || '#'} target="_blank" rel="noopener noreferrer" aria-label={'Channel ' + (v.channelName || '')} onClick={(e) => e.stopPropagation()}>
                            <img className="channel-avatar" src={v.channelAvatar} alt={v.channelName || 'Channel avatar'} loading="lazy" />
                          </a>
                        )}
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {v.channelUrl ? (
                            <a href={v.channelUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                              {v.channelName || 'No channel'}
                            </a>
                          ) : (
                            <span className="muted small">No channel — unavailable</span>
                          )}
                          {isShortCandidate && <span className="badge">Short candidato</span>}
                          {isLong && <span className="badge">Longo</span>}
                          {v.darkScore >= 70 && <span className="badge" style={{ color: '#fff', borderColor: '#555', background: '#222' }}>High dark relevance</span>}
                        </span>
                      </div>
                      <div className="video-meta">
                        <span>{fmtCount(v.viewCount)} views</span>
                        <span className="meta-dot">·</span>
                        <span title={fmtDate(v.publishedAt)}>{timeAgo(v.publishedAt)}</span>
                      </div>
                      <div className="dim small video-stats">
                        {(v.likeCount != null && v.likeCount !== '') && (
                          <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Likes</span><span>{fmtCount(v.likeCount)}</span></span>
                        )}
                        {(v.commentCount != null && v.commentCount !== '') && (
                          <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Comments</span><span>{fmtCount(v.commentCount)}</span></span>
                        )}
                        <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Published em</span><span title={v.publishedAt}>{fmtDate(v.publishedAt)}</span></span>
                      </div>
                      <button className="btn" type="button" style={{ width: '100%', justifyContent: 'center', marginTop: 8, fontSize: 12 }} onClick={(e) => { e.preventDefault(); analyzeChannel(v.channelId, v.channelName) }}>Analyze channel</button>
                    </div>
                  </article>
                )
              })}
              {!lista.length && base.length > 0 && (
                <div className="card" style={{ textAlign: 'center', color: 'var(--txt2)', fontSize: 12, gridColumn: '1/-1' }}>
                  No video matches the selected filters. Filters apply only to loaded results.
                </div>
              )}
            </div>
          </section>

          {channels.length > 0 && (
            <section style={{ marginTop: 20 }}>
              <h3 style={{ fontSize: 14, marginBottom: 8 }}>Canais</h3>
              <div className="grid channel-grid">
                {channels.map((c) => (
                  <article className="channel-card" key={c.id}>
                    {c.thumbnail ? <img className="thumb-video" src={c.thumbnail} alt={c.title} loading="lazy" /> : null}
                    <a href={c.youtubeUrl} target="_blank" rel="noopener noreferrer">
                      <b style={{ display: 'block', marginBottom: 6, fontSize: 14 }}>{c.title || '—'}</b>
                    </a>
                    <div className="dim small" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                      <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Subscribers</span><span>{c.hiddenSubscriberCount ? 'Oculto' : (c.subscriberCount ? fmtCount(c.subscriberCount) : '—')}</span></span>
                      <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Visualizações</span><span>{c.viewCount ? fmtCount(c.viewCount) : '—'}</span></span>
                      <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Videos</span><span>{c.videoCount ? fmtCount(c.videoCount) : '—'}</span></span>
                      <span style={{ minHeight: 24 }}>{(c.description || '').slice(0, 120)}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <a className="muted small" style={{ fontSize: 11 }} target="_blank" rel="noopener noreferrer" href={c.youtubeUrl}><I.external /> Open channel</a>
                      <button className="btn" type="button" style={{ fontSize: 11, padding: '6px 10px' }} onClick={() => analyzeChannel(c.id, c.title)}>Analyze channel</button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {(selectedChannel || loadingAnalysis) && (
            <section className="card" style={{ marginTop: 20 }}>
              <h3 style={{ fontSize: 14, marginBottom: 12 }}>Análise do canal{selectedChannel ? `: ${selectedChannel.name}` : ''}</h3>
              {loadingAnalysis ? <div className="dim"><span className="spin" /> Loading analysis…</div> : channelAnalysis ? (
                <div>
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 14 }}>
                    <div className="mini-card">Subscribers<b>{channelAnalysis.subscriberCount ? fmtCount(channelAnalysis.subscriberCount) : '—'}</b></div>
                    <div className="mini-card">Views totais<b>{channelAnalysis.viewCount ? fmtCount(channelAnalysis.viewCount) : '—'}</b></div>
                    <div className="mini-card">Published videos<b>{channelAnalysis.videoCount ? fmtCount(channelAnalysis.videoCount) : '—'}</b></div>
                    <div className="mini-card">Average per video (sample)<b>{channelAnalysis.recentAverageViews ? fmtCount(channelAnalysis.recentAverageViews) : '—'}</b></div>
                    <div className="mini-card">Recent frequency<b>{channelAnalysis.recentFrequencyDays ? channelAnalysis.recentFrequencyDays + ' days' : '—'}</b></div>
                    <div className="mini-card">Channel age<b>{channelAnalysis.ageDays ? channelAnalysis.ageDays + ' days' : '—'}</b></div>
                    <div className="mini-card">Performance relativo<b>{channelAnalysis.relPerformance ? Math.round(channelAnalysis.relPerformance * 100) + '%' : '—'}</b></div>
                  </div>
                  <h4 style={{ fontSize: 12, marginBottom: 8 }}>Last videos analisados</h4>
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
                    {(channelAnalysis.recentThumbnails || []).map((t, idx) => (
                      <a key={idx} href={t.watchUrl} target="_blank" rel="noopener noreferrer" title={t.title}>
                        <img className="thumb-video" src={t.thumbnail} alt={t.title} loading="lazy" style={{ marginBottom: 6 }} />
                        <div className="dim small" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
                        <div className="dim small">{fmtCount(t.viewCount)} views · {fmtDuration(t.durationSeconds)}</div>
                      </a>
                    ))}
                  </div>
                </div>
              ) : <div className="dim">Nenhuma análise disponível.</div>}
              <button className="btn" type="button" style={{ marginTop: 12 }} onClick={() => { setSelectedChannel(null); setChannelAnalysis(null) }}>Fechar</button>
            </section>
          )}

          {favOnly && favoritosVisiveis.length > 0 && (
            <section style={{ marginTop: 20 }}>
              <h3 style={{ fontSize: 14, marginBottom: 8 }}>Favoritos salvos ({favoritosVisiveis.length})</h3>
              <div className="grid video-grid">
                {favoritosVisiveis.map((v) => {
                  const v2 = filtrar(v)
                  const watchUrl = v2.watchUrl || ('https://www.youtube.com/watch?v=' + v2.id)
                  return (
                    <article className="video-card" key={v2.id}>
                      <a href={watchUrl} target="_blank" rel="noopener noreferrer" aria-label={'Watch ' + (v2.title || 'video')} className="video-media-link">
                        <span className="video-media">
                          {v2.thumbnail ? <img className="thumb-video" src={v2.thumbnail} alt={v2.title || 'Video thumbnail'} loading="lazy" /> : <span className="thumb-video thumb-fallback">No thumbnail</span>}
                          <span className="video-duration">{fmtDuration(v2.durationSeconds)}</span>
                        </span>
                      </a>
                      <button type="button" className="fav-btn on" aria-label="Remover dos favoritos" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFav(v2) }}>
                        <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="18" height="18"><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 5.8a5 5 0 1 1 7.5 6.8z" /></svg>
                      </button>
                      <div className="video-body">
                        <a href={watchUrl} target="_blank" rel="noopener noreferrer" className="video-title" title={v2.title}>{v2.title || 'No title'}</a>
                        <div className="video-author">
                          {v2.channelAvatar && <a href={v2.channelUrl || '#'} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}><img className="channel-avatar" src={v2.channelAvatar} alt="" loading="lazy" /></a>}
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {v2.channelUrl ? <a href={v2.channelUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{v2.channelName || 'No channel'}</a> : <span className="muted small">{v2.channelName || 'No channel'}</span>}
                            {(v2.isShortCandidate || (v2.durationSeconds != null && v2.durationSeconds <= 60)) && <span className="badge">Short candidato</span>}
                            {v2.durationSeconds != null && v2.durationSeconds > 900 && <span className="badge">Longo</span>}
                          </span>
                        </div>
                        <div className="video-meta"><span>{fmtCount(v2.viewCount)} views</span><span className="meta-dot">·</span><span title={fmtDate(v2.publishedAt)}>{timeAgo(v2.publishedAt)}</span></div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {!live && !erro && !loading && (
        <div className="sys-empty" role="status">
          <span className="sys-empty-icon" aria-hidden="true"><I.search /></span>
          <strong>Comece por um nicho</strong>
          <p>Digite uma palavra-chave no campo acima para ver vídeos reais do YouTube, comparar canais e transformar os resultados em pauta.</p>
          {favIds.length > 0 && (
            <button className="btn" type="button" onClick={() => setFavOnly(!favOnly)}>
              <I.heart /> {favOnly ? 'Mostrar todos os favoritos' : `Ver favoritos (${favIds.length})`}
            </button>
          )}
        </div>
      )}
    </Shell>
  )
}
