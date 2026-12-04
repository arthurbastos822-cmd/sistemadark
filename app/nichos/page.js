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
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function timeAgo(iso) {
  if (!iso) return '—'
  const ts = new Date(iso).getTime()
  if (!isFinite(ts)) return '—'
  const sec = Math.floor((Date.now() - ts) / 1000)
  if (sec < 60) return 'há ' + Math.max(sec, 0) + ' s'
  const min = Math.floor(sec / 60)
  if (min < 60) return 'há ' + min + ' min'
  const hr = Math.floor(min / 60)
  if (hr < 24) return 'há ' + hr + (hr === 1 ? ' hora' : ' horas')
  const day = Math.floor(hr / 24)
  if (day < 7) return 'há ' + day + (day === 1 ? ' dia' : ' dias')
  if (day < 30) {
    const sem = Math.floor(day / 7)
    return 'há ' + sem + (sem === 1 ? ' semana' : ' semanas')
  }
  if (day < 365) {
    const mon = Math.floor(day / 30)
    return 'há ' + mon + (mon === 1 ? ' mês' : ' meses')
  }
  const ano = Math.floor(day / 365)
  return 'há ' + ano + (ano === 1 ? ' ano' : ' anos')
}

const DAY_MS = 86400000
const FAV_KEY = 'crouton:favoritos'

const CATS = [
  { key: 'explodindo', label: 'Explodindo Agora', emoji: '🔥' },
  { key: 'subindo', label: 'Subindo Rápido', emoji: '📈' },
  { key: 'atracao', label: 'Alta Tração', emoji: '🚀' },
  { key: 'potencial', label: 'Potencial Forte', emoji: '🌱' },
  { key: 'recente', label: 'Tração Recente', emoji: '📊' },
  { key: 'outliers', label: 'Outliers', emoji: '⚡' },
  { key: 'novos', label: 'Vídeos Novos', emoji: '✨' },
]

/* Métricas calculáveis: média histórica views/dia (views ÷ idade em dias).
   NÃO é velocidade atual de crescimento — sem histórico temporal da API. */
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

export default function Nichos() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [query, setQuery] = useState('')
  const [idioma, setIdioma] = useState('pt-BR')
  const [regiao, setRegiao] = useState('BR')
  const [loading, setLoading] = useState(false)
  const [live, setLive] = useState(null)
  const [erro, setErro] = useState('')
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
    if (!query.trim()) { notify('Atenção', 'Digite um termo para pesquisar no YouTube.', 'warn'); return }
    setLoading(true); setErro(''); setLive(null)
    try {
      const res = await fetch('/api/nichos?query=' + encodeURIComponent(query.trim()) + '&language=' + idioma + '&region=' + regiao)
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }))
        throw new Error(err.error || 'Falha na pesquisa')
      }
      const data = await res.json()
      setLive(data)
      notify('Resultado obtido', `${data.totals?.channels || 0} canais · ${data.totals?.videos || 0} vídeos encontrados`)
    } catch (err) {
      setErro(err.message)
      notify('Erro', err.message, 'warn')
    } finally { setLoading(false) }
  }

  const analyzeChannel = async (channelId, channelName) => {
    setSelectedChannel({ id: channelId, name: channelName })
    setLoadingAnalysis(true)
    try {
      const res = await fetch('/api/nichos/channel?id=' + encodeURIComponent(channelId))
      if (!res.ok) throw new Error('Não foi possível analisar o canal.')
      const items = await res.json()
      setChannelAnalysis(items)
    } catch (err) {
      notify('Erro', err.message, 'warn')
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
        throw new Error(err.error || 'Falha ao carregar mais')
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
      notify('Erro', err.message, 'warn')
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
      notify('Erro', 'Não foi possível salvar o favorito.', 'warn')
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
          <h1>Niche Finder</h1>
          <p className="sub">Exploração de vídeos e oportunidades de conteúdo no YouTube</p>
        </div>
      </div>

      <form onSubmit={buscar} className="card" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 260px' }}>
          <label style={{ fontSize: 12, color: 'var(--txt2)' }}>Palavra-chave (YouTube Data API v3)</label>
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ex.: true crime, terror, investigação…" />
        </div>
        <div style={{ flex: '0 1 150px' }}>
          <label style={{ fontSize: 12, color: 'var(--txt2)' }}>Idioma</label>
          <select className="input" value={idioma} onChange={(e) => setIdioma(e.target.value)}>
            {['pt-BR', 'en-US', 'es', 'fr', 'de'].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        <div style={{ flex: '0 1 120px' }}>
          <label style={{ fontSize: 12, color: 'var(--txt2)' }}>Região</label>
          <select className="input" value={regiao} onChange={(e) => setRegiao(e.target.value)}>
            {['BR', 'US', 'PT', 'ES', 'FR', 'DE', 'MX'].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <button className="btn btn-primary" disabled={loading} style={{ alignSelf: 'stretch', minWidth: 120 }}>
          {loading ? 'Pesquisando…' : <><I.search /> Pesquisar</>}
        </button>
      </form>

      {erro && <div className="card" style={{ borderColor: '#7f1d1d', background: '#1f1013', color: '#fca5a5', marginBottom: 16 }}>{erro}</div>}

      {loading && <div className="card" style={{ textAlign: 'center', color: 'var(--txt2)', marginBottom: 16 }}><span className="spin" /> Carregando vídeos reais do YouTube…</div>}

      {live && (
        <div style={{ marginBottom: 20 }}>
          <div className="refine-section">
            <div className="dim" style={{ fontSize: 10, color: 'var(--txt3)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 8, textAlign: 'center' }}>Descoberta inteligente</div>
            <div className="cat-bar" role="tablist" aria-label="Categorias inteligentes">
              {CATS.map((c) => {
                const count = base.filter((v) => catPredicate(c.key, v, ctx)).length
                return (
                  <button
                    key={c.key}
                    role="tab"
                    aria-selected={catKey === c.key}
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
            <div className="refine-title">Refinamento</div>
            <div className="refine-row">
              <div className="refine-item">
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Buscar</label>
                <input className="input" style={{ maxWidth: 260 }} value={buscaLocal} onChange={(e) => setBuscaLocal(e.target.value)} placeholder="Título ou canal…" />
              </div>
              <div className="refine-item">
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Favoritos</label>
                <button className="pill btn-ghost" type="button" onClick={() => setFavOnly(!favOnly)}>♥ {favIds.length}</button>
              </div>
              <div className="refine-item">
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Filtros avançados</label>
                <button className={`pill ${advOpen ? 'on' : ''}`} type="button" onClick={() => setAdvOpen(!advOpen)}>Avançado{advCount ? ` (${advCount})` : ''}</button>
              </div>
            </div>
            <div className="refine-row">
              <div className="refine-item" style={{ flex: '1 1 160px' }}>
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Ordenar</label>
                <select className="input refine-select" value={ordenacao} onChange={(e) => setOrdenacao(e.target.value)}>
                  <option value="popular">Mais visualizados</option>
                  <option value="recent">Mais recentes</option>
                  <option value="liked">Mais curtidos</option>
                </select>
              </div>
              <div className="refine-item" style={{ flex: '1 1 160px' }}>
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Período</label>
                <select className="input refine-select" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                  <option value="qualquer">Qualquer</option>
                  <option value="7d">Últimos 7 dias</option>
                  <option value="30d">Últimos 30 dias</option>
                  <option value="90d">Últimos 90 dias</option>
                </select>
              </div>
              <div className="refine-item" style={{ flex: '1 1 160px' }}>
                <label style={{ fontSize: 10, color: 'var(--txt3)', letterSpacing: '.02em', display: 'block' }}>Formato</label>
                <select className="input refine-select" value={formato} onChange={(e) => setFormato(e.target.value)}>
                  <option value="todos">Todos</option>
                  <option value="long">Longos (mais de 15 min)</option>
                  <option value="curto">Curtos</option>
                  <option value="shorts">Shorts (candidatos ≤ 60s)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="summary-line">
            <span>Carregados <b>{base.length}</b> · Após filtro <b>{lista.length}</b> · Favoritos <b>{favIds.length}</b></span>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {(live.videosToken || live.channelsToken || live.nextPageToken || live.pageToken) && <button className="btn" type="button" disabled={loadingMore} onClick={carregarMais}>{loadingMore ? 'Carregando…' : 'Carregar mais vídeos'}</button>}
              <span className="summary-hint">Limpar filtros</span>
            </span>
          </div>

          <p className="summary-note">Filtros aplicados sobre os vídeos carregados da API — não representam todos os vídeos do YouTube. Categorias são heurísticas sobre médias históricas (visualizações ÷ idade); velocidade atual de crescimento não pode ser afirmada.</p>

          {advOpen && (
            <div className="card adv-panel">
              <div className="adv-grid">
                <div className="field">
                  <label>Mín. visualizações</label>
                  <input className="input" type="number" min="0" value={adv.minViews} onChange={(e) => setAdv({ ...adv, minViews: e.target.value })} placeholder="Ex.: 100000" />
                </div>
                <div className="field">
                  <label>Máx. visualizações</label>
                  <input className="input" type="number" min="0" value={adv.maxViews} onChange={(e) => setAdv({ ...adv, maxViews: e.target.value })} placeholder="Ex.: 1000000" />
                </div>
                <div className="field">
                  <label>Mín. curtidas</label>
                  <input className="input" type="number" min="0" value={adv.minLikes} onChange={(e) => setAdv({ ...adv, minLikes: e.target.value })} placeholder="Ex.: 1000" />
                </div>
                <div className="field">
                  <label>Duração mínima (s)</label>
                  <input className="input" type="number" min="0" value={adv.minDur} onChange={(e) => setAdv({ ...adv, minDur: e.target.value })} placeholder="Ex.: 60" />
                </div>
                <div className="field">
                  <label>Duração máxima (s)</label>
                  <input className="input" type="number" min="0" value={adv.maxDur} onChange={(e) => setAdv({ ...adv, maxDur: e.target.value })} placeholder="Ex.: 900" />
                </div>
                <div className="field">
                  <label>Publicado desde</label>
                  <input className="input" type="date" value={adv.pub} onChange={(e) => setAdv({ ...adv, pub: e.target.value })} />
                </div>
                <div className="field">
                  <label>Nome do canal</label>
                  <input className="input" type="text" value={adv.canal} onChange={(e) => setAdv({ ...adv, canal: e.target.value })} placeholder="Ex.: Canal…" />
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
                    <a href={watchUrl} target="_blank" rel="noopener noreferrer" aria-label={'Assistir ' + (v.title || 'vídeo')} className="video-media-link">
                      <span className="video-media">
                        {v.thumbnail ? (
                          <img className="thumb-video" src={v.thumbnail} alt={v.title || 'Thumbnail do vídeo'} loading="lazy" />
                        ) : (
                          <span className="thumb-video thumb-fallback">Sem thumbnail</span>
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
                        {v.title || 'Sem título'}
                      </a>
                      <div className="video-author">
                        {v.channelAvatar && (
                          <a href={v.channelUrl || '#'} target="_blank" rel="noopener noreferrer" aria-label={'Canal ' + (v.channelName || '')} onClick={(e) => e.stopPropagation()}>
                            <img className="channel-avatar" src={v.channelAvatar} alt={v.channelName || 'Avatar do canal'} loading="lazy" />
                          </a>
                        )}
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {v.channelUrl ? (
                            <a href={v.channelUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                              {v.channelName || 'Sem canal'}
                            </a>
                          ) : (
                            <span className="muted small">Sem canal — indisponível</span>
                          )}
                          {isShortCandidate && <span className="badge">Short candidato</span>}
                          {isLong && <span className="badge">Longo</span>}
                          {v.darkScore >= 70 && <span className="badge" style={{ color: '#fff', borderColor: '#555', background: '#222' }}>Alta relevância dark</span>}
                        </span>
                      </div>
                      <div className="video-meta">
                        <span>{fmtCount(v.viewCount)} visualizações</span>
                        <span className="meta-dot">·</span>
                        <span title={fmtDate(v.publishedAt)}>{timeAgo(v.publishedAt)}</span>
                      </div>
                      <div className="dim small video-stats">
                        {(v.likeCount != null && v.likeCount !== '') && (
                          <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Curtidas</span><span>{fmtCount(v.likeCount)}</span></span>
                        )}
                        {(v.commentCount != null && v.commentCount !== '') && (
                          <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Comentários</span><span>{fmtCount(v.commentCount)}</span></span>
                        )}
                        <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Publicado em</span><span title={v.publishedAt}>{fmtDate(v.publishedAt)}</span></span>
                      </div>
                      <button className="btn" type="button" style={{ width: '100%', justifyContent: 'center', marginTop: 8, fontSize: 12 }} onClick={(e) => { e.preventDefault(); analyzeChannel(v.channelId, v.channelName) }}>Analisar canal</button>
                    </div>
                  </article>
                )
              })}
              {!lista.length && base.length > 0 && (
                <div className="card" style={{ textAlign: 'center', color: 'var(--txt2)', fontSize: 12, gridColumn: '1/-1' }}>
                  Nenhum vídeo corresponde aos filtros aplicados. Filtros se aplicam apenas aos resultados carregados.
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
                      <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Inscritos</span><span>{c.hiddenSubscriberCount ? 'Oculto' : (c.subscriberCount ? fmtCount(c.subscriberCount) : '—')}</span></span>
                      <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Visualizações</span><span>{c.viewCount ? fmtCount(c.viewCount) : '—'}</span></span>
                      <span style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: 'var(--txt2)' }}>Vídeos</span><span>{c.videoCount ? fmtCount(c.videoCount) : '—'}</span></span>
                      <span style={{ minHeight: 24 }}>{(c.description || '').slice(0, 120)}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <a className="muted small" style={{ fontSize: 11 }} target="_blank" rel="noopener noreferrer" href={c.youtubeUrl}>→ Abrir canal</a>
                      <button className="btn" type="button" style={{ fontSize: 11, padding: '6px 10px' }} onClick={() => analyzeChannel(c.id, c.title)}>Analisar canal</button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {(selectedChannel || loadingAnalysis) && (
            <section className="card" style={{ marginTop: 20 }}>
              <h3 style={{ fontSize: 14, marginBottom: 12 }}>Análise do canal{selectedChannel ? `: ${selectedChannel.name}` : ''}</h3>
              {loadingAnalysis ? <div className="dim"><span className="spin" /> Carregando análise…</div> : channelAnalysis ? (
                <div>
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 14 }}>
                    <div className="mini-card">Inscritos<b>{channelAnalysis.subscriberCount ? fmtCount(channelAnalysis.subscriberCount) : '—'}</b></div>
                    <div className="mini-card">Visualizações totais<b>{channelAnalysis.viewCount ? fmtCount(channelAnalysis.viewCount) : '—'}</b></div>
                    <div className="mini-card">Vídeos publicados<b>{channelAnalysis.videoCount ? fmtCount(channelAnalysis.videoCount) : '—'}</b></div>
                    <div className="mini-card">Média por vídeo (amostra)<b>{channelAnalysis.recentAverageViews ? fmtCount(channelAnalysis.recentAverageViews) : '—'}</b></div>
                    <div className="mini-card">Frequência recente<b>{channelAnalysis.recentFrequencyDays ? channelAnalysis.recentFrequencyDays + ' dias' : '—'}</b></div>
                    <div className="mini-card">Idade do canal<b>{channelAnalysis.ageDays ? channelAnalysis.ageDays + ' dias' : '—'}</b></div>
                    <div className="mini-card">Desempenho relativo<b>{channelAnalysis.relPerformance ? Math.round(channelAnalysis.relPerformance * 100) + '%' : '—'}</b></div>
                  </div>
                  <h4 style={{ fontSize: 12, marginBottom: 8 }}>Últimos vídeos analisados</h4>
                  <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
                    {(channelAnalysis.recentThumbnails || []).map((t, idx) => (
                      <a key={idx} href={t.watchUrl} target="_blank" rel="noopener noreferrer" title={t.title}>
                        <img className="thumb-video" src={t.thumbnail} alt={t.title} loading="lazy" style={{ marginBottom: 6 }} />
                        <div className="dim small" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.title}</div>
                        <div className="dim small">{fmtCount(t.viewCount)} visualizações · {fmtDuration(t.durationSeconds)}</div>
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
                      <a href={watchUrl} target="_blank" rel="noopener noreferrer" aria-label={'Assistir ' + (v2.title || 'vídeo')} className="video-media-link">
                        <span className="video-media">
                          {v2.thumbnail ? <img className="thumb-video" src={v2.thumbnail} alt={v2.title || 'Thumbnail do vídeo'} loading="lazy" /> : <span className="thumb-video thumb-fallback">Sem thumbnail</span>}
                          <span className="video-duration">{fmtDuration(v2.durationSeconds)}</span>
                        </span>
                      </a>
                      <button type="button" className="fav-btn on" aria-label="Remover dos favoritos" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFav(v2) }}>
                        <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="18" height="18"><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 5.8a5 5 0 1 1 7.5 6.8z" /></svg>
                      </button>
                      <div className="video-body">
                        <a href={watchUrl} target="_blank" rel="noopener noreferrer" className="video-title" title={v2.title}>{v2.title || 'Sem título'}</a>
                        <div className="video-author">
                          {v2.channelAvatar && <a href={v2.channelUrl || '#'} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}><img className="channel-avatar" src={v2.channelAvatar} alt="" loading="lazy" /></a>}
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {v2.channelUrl ? <a href={v2.channelUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{v2.channelName || 'Sem canal'}</a> : <span className="muted small">{v2.channelName || 'Sem canal'}</span>}
                            {(v2.isShortCandidate || (v2.durationSeconds != null && v2.durationSeconds <= 60)) && <span className="badge">Short candidato</span>}
                            {v2.durationSeconds != null && v2.durationSeconds > 900 && <span className="badge">Longo</span>}
                          </span>
                        </div>
                        <div className="video-meta"><span>{fmtCount(v2.viewCount)} visualizações</span><span className="meta-dot">·</span><span title={fmtDate(v2.publishedAt)}>{timeAgo(v2.publishedAt)}</span></div>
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
        <div className="card" style={{ textAlign: 'center', color: 'var(--txt2)' }}>
          Pesquise por palavra-chave para ver vídeos reais do YouTube.
          {favIds.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <button className="pill" type="button" onClick={() => setFavOnly(!favOnly)}>♥ Favoritos ({favIds.length})</button>
            </div>
          )}
        </div>
      )}
    </Shell>
  )
}
