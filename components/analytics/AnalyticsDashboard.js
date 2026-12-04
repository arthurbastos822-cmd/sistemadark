'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  PageHeader, StatCard, SectionCard, StatusBadge, EmptyState, ErrorState,
  Skeleton, InfoNote, FilterBar, PlatformBadge,
} from '@/components/system'
import { LineChart, BarChart } from '@/components/charts'
import { PERIODS, PLATFORMS } from '@/lib/constants'
import { apiGet, formatError } from '@/lib/client'
import { compactNumber, formatNumber, formatPercent, relativeTime } from '@/lib/format'

function Unavailable({ children }) {
  return <div className="availability-item is-off"><I.alert /> {children}</div>
}

export function AnalyticsDashboard({ notify = () => {} }) {
  const [period, setPeriod] = useState('30d')
  const [channelId, setChannelId] = useState('')
  const [videoId, setVideoId] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [metric, setMetric] = useState('views')

  const load = async ({ sync = false } = {}) => {
    if (sync) setSyncing(true)
    else setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ period })
      if (channelId) params.set('channelId', channelId)
      if (videoId) params.set('videoId', videoId)
      if (sync) params.set('sync', '1')
      const result = await apiGet(`/api/analytics?${params.toString()}`)
      setData(result)
      if (sync) notify('Sincronização concluída', result.note, result.available ? 'ok' : 'warn')
    } catch (err) {
      setError(formatError(err))
      if (sync) notify('Falha ao sincronizar', formatError(err), 'warn')
    } finally {
      setLoading(false)
      setSyncing(false)
    }
  }

  useEffect(() => { load() }, [period, channelId, videoId])

  const totals = data?.totals || {}
  const availability = data?.availability || {}
  const series = data?.series || []
  const comparison = data?.comparison || []
  const best = data?.performance?.best || []
  const worst = data?.performance?.worst || []
  const suggestions = data?.suggestions?.items || []

  const channels = data?.channels || []
  const videos = useMemo(() => (
    channelId ? (data?.videos || []).filter(video => video.channelId === channelId) : (data?.videos || [])
  ), [data, channelId])

  const metricOptions = [
    { id: 'views', label: 'Visualizações' },
    { id: 'likes', label: 'Curtidas' },
    { id: 'comments', label: 'Comentários' },
    { id: 'followers', label: 'Seguidores' },
  ]

  const chartColor = metric === 'likes' ? '#4ade80' : metric === 'comments' ? '#93c5fd' : metric === 'followers' ? '#fbbf24' : '#e8e8ea'

  return (
    <>
      <PageHeader
        eyebrow="Análises"
        title="Análises de desempenho"
        subtitle="Métricas normalizadas entre plataformas, melhores e piores vídeos, tendências e sugestões da IA."
        actions={(
          <>
            <select className="input" value={period} onChange={event => setPeriod(event.target.value)} aria-label="Período">
              {PERIODS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <button className="btn" onClick={() => load({ sync: true })} disabled={syncing}>
              {syncing ? <span className="spin" /> : <I.refresh />} Sincronizar
            </button>
          </>
        )}
      />

      <FilterBar>
        <select className="input" value={channelId} onChange={event => { setChannelId(event.target.value); setVideoId('') }} aria-label="Filtrar por canal">
          <option value="">Todos os canais</option>
          {channels.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
        </select>
        <select className="input" value={videoId} onChange={event => setVideoId(event.target.value)} aria-label="Filtrar por vídeo">
          <option value="">Todos os vídeos</option>
          {videos.map(video => <option key={video.id} value={video.id}>{video.title}</option>)}
        </select>
        <span className="sys-filter-spacer" />
        <span className="dim">Atualizado {data?.generatedAt ? relativeTime(data.generatedAt) : '—'}</span>
      </FilterBar>

      {loading && (
        <>
          <div className="analysis-kpis">{[0, 1, 2, 3].map(index => <div className="sys-card" key={index}><Skeleton rows={2} /></div>)}</div>
          <div className="sys-card mt-16"><Skeleton rows={8} /></div>
        </>
      )}

      {!loading && error && <ErrorState message={error} onRetry={() => load()} />}

      {!loading && !error && data && (data.channels?.length || 0) > 0 && (
        <>
          <InfoNote tone={data.available ? 'info' : 'warn'} icon={I.shield} className="mb-16">
            {data.note}
          </InfoNote>

          <div className="analysis-kpis">
            <StatCard
              icon={I.eye}
              label="Visualizações totais"
              value={availability.views ? compactNumber(totals.views) : 'Indisponível'}
              hint={availability.views ? 'Somatório das métricas sincronizadas' : 'Nenhuma métrica real recebida'}
              tone={availability.views ? 'default' : 'warn'}
            />
            <StatCard
              icon={I.trend}
              label="Views no período"
              value={totals.periodViews === null || totals.periodViews === undefined ? 'Indisponível' : compactNumber(totals.periodViews)}
              hint={data.trend ? `${data.trend.direction === 'up' ? 'Alta' : 'Queda'} de ${formatPercent(Math.abs(data.trend.change || 0))}` : 'Tendência indisponível'}
              tone={data.trend?.direction === 'down' ? 'warn' : 'default'}
            />
            <StatCard
              icon={I.heart}
              label="Engajamento"
              value={availability.engagement ? formatPercent(totals.engagementRate, 2) : 'Indisponível'}
              hint={availability.engagement ? `${formatNumber(totals.likes)} curtidas · ${formatNumber(totals.comments)} comentários` : 'Requer curtidas e views'}
              tone={availability.engagement ? 'good' : 'warn'}
            />
            <StatCard
              icon={I.users}
              label="Seguidores"
              value={availability.followers ? compactNumber(totals.followers) : 'Indisponível'}
              hint={totals.followersGrowth === null || totals.followersGrowth === undefined ? 'Variação indisponível' : `${totals.followersGrowth > 0 ? '+' : ''}${formatNumber(totals.followersGrowth)} no período`}
              tone={availability.followers ? 'default' : 'warn'}
            />
          </div>

          <div className="analysis-grid mt-16">
            <section className="sys-card">
              <header className="sys-card-head">
                <h2><I.chart /> Evolução no período</h2>
                <div style={{ display: 'flex', gap: 7, alignItems: 'center', flexWrap: 'wrap' }}>
                  {data.trend && (
                    <span className={`badge ${data.trend.direction === 'up' ? 'lime' : 'amber'}`}>
                      {data.trend.direction === 'up' ? '↑' : '↓'} {formatPercent(Math.abs(data.trend.change || 0))}
                    </span>
                  )}
                  <select className="input" style={{ width: 'auto', padding: '6px 9px', fontSize: 11.5 }} value={metric} onChange={event => setMetric(event.target.value)} aria-label="Métrica do gráfico">
                    {metricOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </div>
              </header>
              {series.length > 0
                ? <LineChart data={series} xKey="date" yKey={metric} color={chartColor} label={metricOptions.find(item => item.id === metric)?.label} />
                : <Unavailable>Sem série temporal real. Sincronize com uma plataforma conectada para gerar o histórico.</Unavailable>}
            </section>

            <section className="sys-card">
              <header className="sys-card-head"><h2><I.channel /> Comparativo de canais</h2></header>
              {comparison.length === 0 && <p className="dim">Nenhum canal cadastrado.</p>}
              <div className="analysis-list">
                {comparison.map(channel => (
                  <div className="analysis-row" key={channel.id}>
                    <div>
                      <b>{channel.name}</b>
                      <span><PlatformBadge platform={channel.platform} label={channel.platformLabel} /></span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <b>{channel.views === null ? 'Sem dados' : compactNumber(channel.views)}</b>
                      <span>
                        {channel.followers === null ? 'seguidores indisponíveis' : `${compactNumber(channel.followers)} seguidores`}
                        {channel.engagementRate !== null ? ` · ${formatPercent(channel.engagementRate)} eng.` : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              {comparison.every(channel => channel.views === null) && (
                <Unavailable>Nenhum canal possui métricas reais no período selecionado.</Unavailable>
              )}
            </section>
          </div>

          <div className="analysis-grid mt-16">
            <section className="sys-card">
              <header className="sys-card-head"><h2><I.trend /> Melhores vídeos</h2><span className="dim">Por visualizações</span></header>
              {best.length === 0 && <Unavailable>Métricas por vídeo indisponíveis. Nada foi estimado.</Unavailable>}
              <div className="analysis-list">
                {best.map((video, index) => (
                  <div className="analysis-row" key={video.id}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <span className="rank-pill">{index + 1}</span>
                      <div><b>{video.title}</b><span>{video.channel}{video.publishedAt ? ` · ${relativeTime(video.publishedAt)}` : ''}</span></div>
                    </div>
                    <div style={{ textAlign: 'right' }}><b>{compactNumber(video.views)}</b><span>{formatNumber(video.likes)} curtidas</span></div>
                  </div>
                ))}
              </div>
            </section>

            <section className="sys-card">
              <header className="sys-card-head"><h2><I.alert /> Menor desempenho</h2><span className="dim">Oportunidades</span></header>
              {worst.length === 0 && <Unavailable>Métricas por vídeo indisponíveis.</Unavailable>}
              <div className="analysis-list">
                {worst.map(video => (
                  <div className="analysis-row" key={video.id}>
                    <div><b>{video.title}</b><span>{video.channel}</span></div>
                    <div style={{ textAlign: 'right' }}><b>{compactNumber(video.views)}</b><span>views</span></div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="analysis-grid mt-16">
            <section className="sys-card">
              <header className="sys-card-head"><h2><I.clock /> Melhores horários</h2></header>
              {data.bestTimes?.length
                ? <BarChart data={data.bestTimes.slice(0, 7).map(item => ({ label: `${item.weekday.slice(0, 3)} ${item.hour}`, value: item.averageViews }))} label="Média de views" />
                : <Unavailable>Horários ideais indisponíveis: faltam vídeos publicados com métricas reais.</Unavailable>}
            </section>

            <section className="sys-card">
              <header className="sys-card-head"><h2><I.sparkles /> Sugestões da IA</h2></header>
              {suggestions.length === 0 && <p className="dim">Nenhuma sugestão no momento.</p>}
              <div className="analysis-list">
                {suggestions.map((suggestion, index) => (
                  <div className="analysis-row" key={index}>
                    <div style={{ display: 'flex', gap: 9 }}>
                      <I.sparkles />
                      <div><b>Sugestão {index + 1}</b><span>{suggestion}</span></div>
                    </div>
                  </div>
                ))}
              </div>
              <InfoNote icon={I.bot} className="mt-12">
                {data?.suggestions?.disclaimer || 'Sugestões geradas no servidor a partir das métricas disponíveis.'}
              </InfoNote>
            </section>
          </div>

          <SectionCard title="Detalhamento por plataforma" icon={I.wifi} className="mt-16">
            <div className="integration-grid">
              {PLATFORMS.map(platform => {
                const rows = comparison.filter(channel => channel.platform === platform.id)
                const views = rows.reduce((total, channel) => total + (Number(channel.views) || 0), 0)
                const known = rows.some(channel => channel.views !== null)
                return (
                  <div className="integration-card" key={platform.id}>
                    <span className="ic"><PlatformBadge platform={platform.id} /></span>
                    <div className="info">
                      <b>{platform.label}</b>
                      <span>{rows.length} canal(is) · {known ? `${compactNumber(views)} views` : 'métricas indisponíveis'}</span>
                      {!known && <span className="badge amber" style={{ marginTop: 6 }}>Sem dados reais</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          </SectionCard>

          <div className="result-actions mt-16" style={{ justifyContent: 'center' }}>
            <Link href="/videos/postar" className="btn"><I.upload /> Postar vídeo</Link>
            <Link href="/edicao-video" className="btn"><I.film /> Editar com IA</Link>
          </div>
        </>
      )}

      {!loading && !error && data && !data.channels?.length && (
        <EmptyState
          icon={I.chart}
          title="Nenhum dado para analisar"
          description="Cadastre um canal e conecte uma plataforma para receber métricas reais."
          action={<Link href="/canais" className="btn btn-primary"><I.plus /> Cadastrar canal</Link>}
        />
      )}
    </>
  )
}
