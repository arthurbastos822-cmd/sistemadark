"use client"
import { useEffect, useMemo, useState } from "react"
import { Shell } from "@/components/Shell"
import { ToastHost, Chart, useToast } from "@/components/UI"
import { I } from "@/components/Icons"
import { fmt } from "@/lib/data"

function relativeDate(dateStr) {
  if (!dateStr) return null
  const d = new Date(dateStr)
  const now = new Date()
  const diffMs = now - d
  const days = Math.floor(diffMs / 86400000)
  if (days === 0) return "hoje"
  if (days === 1) return "ontem"
  if (days < 7) return `há ${days} dias`
  return d.toLocaleDateString("pt-BR")
}

function formatPercent(v) {
  if (v == null || Number.isNaN(v)) return null
  return `${Math.round(v * 10) / 10}%`
}

export default function Analytics() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [channels, setChannels] = useState([])
  const [loadingChannels, setLoadingChannels] = useState(true)
  const [analytics, setAnalytics] = useState(null)
  const [loadingAnalytics, setLoadingAnalytics] = useState(false)
  const [error, setError] = useState(null)
  const [selectedChannelId, setSelectedChannelId] = useState("")
  const [period, setPeriod] = useState("30d")

  // Fetch channels for filter dropdown
  useEffect(() => {
    let aborted = false
    setLoadingChannels(true)
    fetch("/api/channels?status=active")
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`) ; return r.json() })
      .then(data => { if (!aborted) { setChannels(Array.isArray(data) ? data : []) } })
      .catch(err => { if (!aborted && err.message !== "AbortError") setError(err.message) })
      .finally(() => { if (!aborted) setLoadingChannels(false) })
    return () => { aborted = true }
  }, [])

  // Fetch analytics data
  useEffect(() => {
    const controller = new AbortController()
    setLoadingAnalytics(true)
    setError(null)
    const params = new URLSearchParams({ period })
    if (selectedChannelId) params.set("channelId", selectedChannelId)
    fetch(`/api/analytics?${params.toString()}`, { signal: controller.signal })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then(data => { setAnalytics(data) })
      .catch(err => { if (err.name !== 'AbortError') setError(err.message) })
      .finally(() => { setLoadingAnalytics(false) })
    return () => controller.abort()
  }, [period, selectedChannelId])

  const periodLabel = useMemo(() => {
    const map = { "7d": "Últimos 7 dias", "30d": "Últimos 30 dias", "90d": "Últimos 90 dias" }
    return map[period] || period
  }, [period])

  const seriesViews = useMemo(() => {
    if (!analytics?.series) return []
    return analytics.series.map(s => s.views || 0)
  }, [analytics])

  const seriesFollowers = useMemo(() => {
    if (!analytics?.series) return []
    return analytics.series.map(s => s.followers || 0)
  }, [analytics])

  const totalViews = analytics?.totals?.views ?? null
  const followersGrowth = analytics?.totals?.followersGrowth ?? null
  const retention = analytics?.totals?.retention ?? null
  const watchTimeMinutes = analytics?.availability?.watchTime ? analytics?.totals?.watchTimeMinutes ?? null : null
  const engagementRate = analytics?.totals?.engagementRate ?? null

  const kpiData = [
    { label: "Visualizações (período)", value: totalViews != null ? fmt(totalViews) : "—", delta: "" },
    { label: "Crescimento de inscritos", value: followersGrowth != null ? fmt(followersGrowth) : "—", delta: "" },
    { label: "Retenção média", value: retention != null ? formatPercent(retention) : "—", delta: "" },
    { label: "Tempo de exibição", value: watchTimeMinutes != null ? `${Math.round(watchTimeMinutes / 60)} h` : "—", delta: "" },
  ]

  const bestVideos = useMemo(() => analytics?.performance?.best ?? [], [analytics])

  const comparisonRows = useMemo(() => analytics?.comparison ?? [], [analytics])

  const emptyState = !loadingChannels && channels.length === 0
  const noAnalyticsData = !loadingAnalytics && !analytics?.available

  const handleRetry = () => {
    // Re-trigger both effects by toggling state
    setLoadingAnalytics(true)
    setError(null)
    const params = new URLSearchParams({ period })
    if (selectedChannelId) params.set("channelId", selectedChannelId)
    fetch(`/api/analytics?${params.toString()}`)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`) ; return r.json() })
      .then(data => setAnalytics(data))
      .catch(e => setError(e.message))
      .finally(() => setLoadingAnalytics(false))
  }

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="page-head">
        <div>
          <h1>Métricas</h1>
          <p className="sub">Métricas reais dos canais conectados.</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select className="input" value={period} onChange={e => setPeriod(e.target.value)} aria-label="Período">
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="90d">Últimos 90 dias</option>
          </select>
          <select
            className="input"
            style={{ width: 220 }}
            value={selectedChannelId}
            onChange={e => setSelectedChannelId(e.target.value)}
            disabled={loadingChannels || channels.length === 0}
            aria-label="Filtrar por canal"
          >
            <option value="">Todos os canais</option>
            {channels.map(ch => (
              <option key={ch.id} value={ch.id}>{ch.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="sys-error" style={{ marginBottom: 16 }} role="alert">
          <span className="sys-error-icon"><I.alert /></span>
          <div>
            <strong>Não foi possível carregar as métricas</strong>
            <p>A consulta ao servidor falhou ({error}). Os dados exibidos não foram alterados.</p>
            <button className="btn" onClick={handleRetry}><I.refresh /> Tentar de novo</button>
          </div>
        </div>
      )}

      {/* Loading state */}
      {loadingAnalytics && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="skeleton" style={{ height: 24, width: "40%", marginBottom: 12 }} />
          <div className="kpi-row">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="skeleton stat-card" style={{ height: 64, flex: 1 }} />
            ))}
          </div>
          <div className="skeleton" style={{ height: 200, marginTop: 16, borderRadius: 8 }} />
        </div>
      )}

      {/* Empty state — no channels at all */}
      {!loadingChannels && channels.length === 0 && !loadingAnalytics && (
        <div className="sys-empty" role="status" style={{ marginBottom: 16 }}>
          <span className="sys-empty-icon" aria-hidden="true"><I.channel /></span>
          <strong>Nenhum canal conectado</strong>
          <p>Conecte um canal do YouTube para receber visualizações, inscritos e retenção reais. Sem conexão, as métricas permanecem vazias.</p>
          <a className="btn btn-primary" href="/canais">Conectar canal</a>
        </div>
      )}

      {/* No analytics data yet */}
      {!loadingChannels && channels.length > 0 && noAnalyticsData && !loadingAnalytics && (
        <div className="sys-note is-info" style={{ marginBottom: 16 }}>
          <I.shield />
          <div>
            <b>Ainda não há métricas para este período</b>
            <p>{analytics?.note || "Nenhuma métrica foi coletada para o período selecionado ainda. Isso é normal quando os canais foram conectados há pouco tempo."}</p>
            <a className="btn btn-sm" href="/canais" style={{ marginTop: 8 }}>Revisar canais conectados</a>
          </div>
        </div>
      )}

      {/* KPIs — only when we have real data */}
      {!loadingAnalytics && analytics?.available && (
        <>
          <div className="kpi-row" style={{ marginBottom: 16 }}>
            {kpiData.map((kpi, i) => (
              <div key={i} className="card stat">
                <span className="dim">{kpi.label}</span>
                <div className="num">{kpi.value}</div>
                <span className="delta">{kpi.delta}</span>
              </div>
            ))}
          </div>

          {/* Charts */}
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", marginTop: 16, marginBottom: 16 }}>
            <div className="card">
              <div className="card-title">
                <h3>Visualizações</h3>
                <span className="badge lime">por dia</span>
              </div>
              <Chart data={seriesViews} />
            </div>
            <div className="card">
              <div className="card-title">
                <h3>Crescimento de inscritos</h3>
                <span className="badge">por dia</span>
              </div>
              <Chart data={seriesFollowers} />
            </div>
          </div>

          {/* Performance table — top videos */}
          <div className="card" style={{ padding: 0, overflow: "hidden", marginBottom: 16 }}>
            <div style={{ padding: "20px 20px 0" }} className="card-title">
              <h3>Vídeos com melhor desempenho</h3>
              <span className="badge">{periodLabel}</span>
            </div>
            {bestVideos.length > 0 ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Vídeo</th>
                      <th>Canal</th>
                      <th>Visualizações</th>
                      <th>Curtidas</th>
                      <th>Comentários</th>
                      <th>Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bestVideos.map((v, i) => (
                      <tr key={v.id || i}>
                        <td><b style={{ fontWeight: 600 }}>{v.title || "—"}</b></td>
                        <td className="muted">{v.channel || "—"}</td>
                        <td>{fmt(v.views)}</td>
                        <td>{fmt(v.likes ?? 0)}</td>
                        <td>{fmt(v.comments ?? 0)}</td>
                        <td className="muted">{v.publishedAt ? relativeDate(v.publishedAt) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">
                <b>Nenhum vídeo com métricas registradas</b>
                <span>Conecte seu canal e sincronize os dados.</span>
              </div>
            )}
          </div>

          {/* Channel comparison */}
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", marginBottom: 16 }}>
            <div className="card">
              <div className="card-title"><h3>Comparação de canais</h3></div>
              {comparisonRows.length > 0 ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Canal</th>
                        <th>Plataforma</th>
                        <th>Visualizações</th>
                        <th>Inscritos</th>
                        <th>Cresc.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonRows.map(row => (
                        <tr key={row.id}>
                          <td><b>{row.name || "—"}</b></td>
                          <td className="muted">{row.platformLabel || row.platform}</td>
                          <td>{row.views != null ? fmt(row.views) : "—"}</td>
                          <td>{row.followers != null ? fmt(row.followers) : "—"}</td>
                          <td className={row.growth >= 0 ? "lime" : "red"}>
                            {row.growth != null ? `${row.growth >= 0 ? "+" : ""}${fmt(row.growth)}` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="dim">Nenhuma comparação disponível para este período.</p>
              )}
            </div>

            {/* Trend + availability */}
            <div className="card">
              <div className="card-title"><h3>Status dos dados</h3></div>
              {analytics?.availability && Object.entries(analytics.availability).map(([key, hasData]) => {
                const availabilityLabels = { views: 'Visualizações', watchTime: 'Tempo de exibição', retention: 'Retenção', likes: 'Curtidas', comments: 'Comentários', shares: 'Compartilhamentos', engagement: 'Engajamento', followers: 'Seguidores', bestTimes: 'Melhores horários', videoPerformance: 'Desempenho por vídeo', note: 'Nota' }
                return (
                  <div key={key} className="hrow">
                    <span>{availabilityLabels[key] || key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}</span>
                    <span className={`badge ${hasData ? "lime" : "gray"}`}>{hasData ? "Disponível" : "Indisponível"}</span>
                  </div>
                )
              })}
              <p className="dim" style={{ marginTop: 12 }}>{analytics.note}</p>
            </div>
          </div>
        </>
      )}
    </Shell>
  )
}
