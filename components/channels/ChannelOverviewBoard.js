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
          'Sincronização concluída',
          failures.length
            ? `${failures.length} canal(is) sem métricas: ${failures[0].metricsNote}`
            : 'Métricas atualizadas com as integrações disponíveis.',
          failures.length ? 'warn' : 'ok',
        )
      }
    } catch (err) {
      setError(formatError(err))
      if (sync) notify('Falha ao sincronizar', formatError(err), 'warn')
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

  return (
    <>
      <PageHeader
        eyebrow="Canais"
        title="Visão geral dos canais"
        subtitle="Status, agentes, publicações e métricas normalizadas de todas as plataformas em um só lugar."
        actions={(
          <>
            <select className="input" value={period} onChange={event => setPeriod(event.target.value)} aria-label="Período">
              {PERIODS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <button className="btn" onClick={() => load({ sync: true })} disabled={syncing}>
              {syncing ? <span className="spin" /> : <I.refresh />} Sincronizar métricas
            </button>
            <Link href="/canais" className="btn btn-primary"><I.plus /> Gerenciar canais</Link>
          </>
        )}
      />

      <div className="analysis-kpis">
        <StatCard icon={I.channel} label="Canais" value={formatNumber(summary.channels ?? 0)} hint={`${summary.connected ?? 0} conectados`} />
        <StatCard icon={I.eye} label="Visualizações" value={summary.views === null || summary.views === undefined ? 'Indisponível' : compactNumber(summary.views)} hint={summary.metricsAvailable ? 'Última métrica sincronizada' : 'Sem dados reais ainda'} tone={summary.metricsAvailable ? 'default' : 'warn'} />
        <StatCard icon={I.users} label="Seguidores" value={summary.followers === null || summary.followers === undefined ? 'Indisponível' : compactNumber(summary.followers)} hint={summary.growth ? `${summary.growth > 0 ? '+' : ''}${formatNumber(summary.growth)} no período` : 'Variação indisponível'} />
        <StatCard icon={I.film} label="Publicações" value={formatNumber(summary.publishedVideos ?? 0)} hint={`${summary.scheduledVideos ?? 0} agendadas`} />
      </div>

      <InfoNote tone={summary.metricsAvailable ? 'info' : 'warn'} icon={I.shield} className="mb-16">
        {data?.note || 'Carregando informações das integrações…'}
      </InfoNote>

      <FilterBar>
        <input className="input is-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar canal por nome, @handle ou nicho…" aria-label="Buscar canais" />
        <select className="input" value={platform} onChange={event => setPlatform(event.target.value)} aria-label="Filtrar por plataforma">
          <option value="">Todas as plataformas</option>
          {PLATFORMS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <select className="input" value={status} onChange={event => setStatus(event.target.value)} aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          {CHANNEL_STATUSES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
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
          description={search || platform || status ? 'Ajuste os filtros para ver outros canais.' : 'Cadastre um canal para acompanhar conexão, agentes, publicações e métricas.'}
          action={<Link href="/canais" className="btn btn-primary"><I.plus /> Cadastrar canal</Link>}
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

              <div className="channel-summary-metrics">
                <div><b>{channel.views === null ? '—' : compactNumber(channel.views)}</b><span>Views</span></div>
                <div><b>{channel.followers === null ? '—' : compactNumber(channel.followers)}</b><span>Seguidores</span></div>
                <div><b>{channel.publishedVideos}</b><span>Publicados</span></div>
                <div><b>{channel.scheduledVideos}</b><span>Agendados</span></div>
              </div>

              <div className="channel-summary-meta">
                <div><span>Nicho</span><b>{channel.niche || '—'}</b></div>
                <div><span>Agente principal</span><b>{channel.primaryAgent?.name || 'Nenhum'}</b></div>
                <div><span>Última publicação</span><b>{channel.lastPublication?.publishedAt ? relativeTime(channel.lastPublication.publishedAt) : channel.lastPublication?.scheduledAt ? `agendada ${relativeTime(channel.lastPublication.scheduledAt)}` : '—'}</b></div>
              </div>

              {channel.agents.length > 0 && (
                <div className="channel-agents-mini">
                  {channel.agents.slice(0, 4).map(agent => (
                    <span key={agent.id} className={`channel-agent-chip ${agent.isPrimary ? 'is-primary' : ''}`}>
                      <I.bot /> {agent.name}
                    </span>
                  ))}
                  {channel.agents.length > 4 && <span className="channel-agent-chip">+{channel.agents.length - 4}</span>}
                </div>
              )}

              {channel.style?.summary && (
                <p className="dim" style={{ lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {channel.style.summary}
                </p>
              )}

              {!channel.metricsAvailable && (
                <div className="availability-item is-off" style={{ fontSize: 10.5 }}>
                  <I.alert /> {channel.metricsNote}
                </div>
              )}

              <div className="channel-summary-actions">
                <Link href={`/canais?canal=${channel.id}`} className="btn"><I.eye /> Abrir canal</Link>
                <Link href={`/agentes?channelId=${channel.id}`} className="btn"><I.bot /> Agentes</Link>
                <Link href={`/videos/agendar?channelId=${channel.id}`} className="icon-btn" aria-label="Agendar vídeo"><I.calendar /></Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {!loading && !error && (
        <div className="analysis-grid" style={{ marginTop: 16 }}>
          <section className="sys-card">
            <header className="sys-card-head"><h2><I.activity /> Atividade das integrações</h2><span className="dim">Últimos eventos</span></header>
            {(data?.activities || []).length === 0 && <p className="dim">Nenhum evento registrado ainda. As chamadas às APIs são registradas aqui.</p>}
            <div className="analysis-list">
              {(data?.activities || []).map(activity => (
                <div className="analysis-row" key={activity.id}>
                  <div>
                    <b>{activity.provider} · {activity.action}</b>
                    <span>{activity.message || 'Sem detalhes'}</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <StatusBadge status={activity.status === 'ok' ? 'published' : activity.status === 'error' ? 'failed' : 'draft'} />
                    <span style={{ display: 'block', marginTop: 3 }}>{relativeTime(activity.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="sys-card">
            <header className="sys-card-head"><h2><I.wifi /> Plataformas</h2></header>
            <div className="integration-grid">
              {(data?.platforms || []).map(item => (
                <div className="integration-card" key={item.id}>
                  <span className="ic">{item.metricsAvailable ? <I.wifi /> : <I.wifiOff />}</span>
                  <div className="info">
                    <b>{item.label}</b>
                    <span>{item.metricsAvailable ? 'Leitura de métricas disponível.' : item.metricsReason}</span>
                    <span className={`badge ${item.metricsAvailable ? 'lime' : 'amber'}`} style={{ marginTop: 6 }}>{item.metricsAvailable ? 'Disponível' : 'Indisponível'}</span>
                  </div>
                </div>
              ))}
            </div>
            <InfoNote icon={I.lock} className="mt-12">
              Credenciais ficam apenas no servidor. Nenhum token é enviado ao navegador.
            </InfoNote>
          </section>
        </div>
      )}
    </>
  )
}
