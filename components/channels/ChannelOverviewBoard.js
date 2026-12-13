'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  PageHeader, StatCard, StatusBadge, ConnectionIndicator, Avatar, PlatformBadge,
  EmptyState, ErrorState, GridSkeleton, InfoNote, FilterBar,
} from '@/components/system'
import { PLATFORMS, PERIODS, CHANNEL_STATUSES } from '@/lib/constants'
import { apiGet, formatError } from '@/lib/client'
import { compactNumber, formatNumber, relativeTime } from '@/lib/format'

function mainMetric(channel) {
  if (channel.views !== null && channel.views !== undefined) {
    return <><b>{compactNumber(channel.views)}</b><span>Visualizações</span></>
  }
  if (channel.publishedVideos !== null && channel.publishedVideos !== undefined) {
    return <><b>{formatNumber(channel.publishedVideos)}</b><span>Published</span></>
  }
  return <><b>{formatNumber(channel.scheduledVideos ?? 0)}</b><span>Scheduled</span></>
}

export function ChannelOverviewBoard({ notify = () => {} }) {
  const [period, setPeriod] = useState('30d')
  const [platform, setPlatform] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)

  const load = async ({ sync = false } = {}) => {
    if (sync) setSyncing(true)
    else setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ period })
      if (platform) params.set('platform', platform)
      if (status) params.set('status', status)
      if (sync) params.set('sync', '1')
      const result = await apiGet(`/api/channels/overview?${params.toString()}`)
      setData(result)
      if (sync) {
        const failures = (result.channels || []).filter(channel => channel.metricsAvailable === false && channel.metricsNote)
        notify(
          'Sincronização complete',
          failures.length
            ? `${failures.length} canal(is) sem metrics: ${failures[0].metricsNote}`
            : 'Analytics updated with available integrations.',
          failures.length ? 'warn' : 'ok',
        )
      }
    } catch (err) {
      setError(formatError(err))
      if (sync) notify('Sync failed', formatError(err), 'warn')
    } finally {
      setLoading(false)
      setSyncing(false)
    }
  }

  useEffect(() => { load() }, [period, platform, status])

  const channels = useMemo(() => {
    const list = data?.channels || []
    const needle = search.trim().toLowerCase()
    if (!needle) return list
    return list.filter(channel => [channel.name, channel.handle, channel.niche, channel.platformLabel].filter(Boolean).join(' ').toLowerCase().includes(needle))
  }, [data, search])

  const summary = data?.summary || {}
  const hasMetrics = summary.metricsAvailable

  return (
    <>
      <PageHeader
        title="Visão geral dos canais"
        subtitle="Status, métricas e publicações dos canais conectados."
        actions={(
          <>
            <select className="input" value={period} onChange={event => setPeriod(event.target.value)} aria-label="Período">
              {PERIODS.map(item => <option key={item.id} value={item.id}>{item.label}</option>) }
            </select>
            <button className="btn" onClick={() => load({ sync: true })} disabled={syncing} aria-label={syncing ? 'Sincronizando…' : 'Sincronizar métricas da plataforma'}>
              {syncing ? <span className="spin" /> : <I.refresh />}
            </button>
            <Link href="/canais" className="btn btn-ghost" aria-label="Gerenciar canais"><I.plus size={14} /> Canais</Link>
          </>
        )}
      />

      <div className="analysis-kpis ch-ov-kpis">
        <StatCard icon={I.channel} label="Canais" value={formatNumber(summary.channels ?? 0)} hint={`${summary.connected ?? 0} conectados`} />
        <StatCard icon={I.eye} label="Visualizações" value={summary.views === null || summary.views === undefined ? '—' : compactNumber(summary.views)} hint={hasMetrics ? 'Última métrica sincronizada' : 'Ainda sem dados reais'} tone={hasMetrics ? 'default' : 'warn'} />
        <StatCard icon={I.film} label="Publicações" value={formatNumber(summary.publishedVideos ?? 0)} hint={`${summary.scheduledVideos ?? 0} agendadas`} />
      </div>

      <FilterBar>
        <input className="input is-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por nome do canal, @handle ou nicho…" aria-label="Buscar canais" />
        <select className="input" value={platform} onChange={event => setPlatform(event.target.value)} aria-label="Filtrar por plataforma">
          <option value="">Todas as plataformas</option>
          {PLATFORMS.map(item => <option key={item.id} value={item.id}>{item.label}</option>) }
        </select>
        <select className="input" value={status} onChange={event => setStatus(event.target.value)} aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          {CHANNEL_STATUSES.map(item => <option key={item.id} value={item.id}>{item.label}</option>) }
        </select>
        <span className="sys-filter-spacer" />
        <button className="icon-btn" onClick={() => load()} aria-label="Recarregar visão geral"><I.refresh /></button>
      </FilterBar>

      {loading && <GridSkeleton count={4} />}
      {!loading && error && <ErrorState message={error} onRetry={() => load()} />}
      {!loading && !error && channels.length === 0 && (
        <EmptyState
          icon={I.channel}
          title="Nenhum canal encontrado"
          description={search || platform || status ? 'Ajuste os filtros para ver outros canais.' : 'Adicione um canal para acompanhar conexões, agentes, publicações e métricas.'}
          action={<Link href="/canais" className="btn btn-primary"><I.plus /> Adicionar canal</Link>}
        />
      )}

      {!loading && !error && channels.length > 0 && (
        <div className="channel-overview-grid">
          {channels.map(channel => (
            <article className="channel-summary-card" key={channel.id}>
              <div className="channel-summary-head">
                <Avatar name={channel.name} src={channel.avatarUrl} size="md" />
                <div className="channel-summary-id">
                  <h3>{channel.name}</h3>
                  <p>
                    <PlatformBadge platform={channel.platform} label={channel.platformLabel} />
                    {channel.handle && <span>{channel.handle}</span>}
                    <StatusBadge status={channel.status} />
                  </p>
                </div>
                <ConnectionIndicator connected={channel.connectionStatus === 'connected'} compact label={channel.connectionStatus === 'connected' ? 'Conectado' : 'Desconectado'} />
              </div>

              <div className="ch-ov-main-metric">
                {mainMetric(channel)}
              </div>

              <details className="ch-card-more">
                <summary className="ch-card-more-summary">
                  <span>Ver detalhes</span> <I.chevronDown size={12} />
                </summary>
                <div className="ch-card-more-body">
                  <div className="channel-summary-metrics">
                    <div><b>{channel.views === null ? '—' : compactNumber(channel.views)}</b><span>Visualizações</span></div>
                    <div><b>{channel.followers === null ? '—' : compactNumber(channel.followers)}</b><span>Seguidores</span></div>
                    <div><b>{channel.publishedVideos}</b><span>Publicados</span></div>
                    <div><b>{channel.scheduledVideos}</b><span>Agendados</span></div>
                  </div>

                  <div className="channel-summary-meta">
                    <div><span>Nicho</span><b>{channel.niche || '—'}</b></div>
                    <div><span>Última publicação</span><b>{channel.lastPublication?.publishedAt ? relativeTime(channel.lastPublication.publishedAt) : channel.lastPublication?.scheduledAt ? `agendada ${relativeTime(channel.lastPublication.scheduledAt)}` : '—'}</b></div>
                  </div>

                  {!channel.metricsAvailable && (
                    <div className="availability-item is-off">
                      <I.alert /> {channel.metricsNote}
                    </div>
                  )}

                  <div className="channel-summary-actions">
                    <Link href={`/canais?canal=${channel.id}`} className="btn"><I.eye /> Abrir canal</Link>
                  </div>
                </div>
              </details>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
