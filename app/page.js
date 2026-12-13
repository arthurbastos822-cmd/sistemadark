'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { ConfirmDialog } from '@/components/system'
import { I } from '@/components/Icons'

function useCollection(url) {
  const [state, setState] = useState({ status: 'loading', data: [], pagination: null })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading', data: [], pagination: null })
    fetch(url, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Query failed')
        return response.json()
      })
      .then(data => {
        const paginated = !Array.isArray(data) && Array.isArray(data?.items)
        const items = paginated ? data.items : Array.isArray(data) ? data : []
        setState({ status: 'ready', data: items, pagination: paginated ? data.pagination || null : null })
      })
      .catch(error => {
        if (error.name !== 'AbortError') setState({ status: 'error', data: [], pagination: null })
      })

    return () => controller.abort()
  }, [url, reloadKey])

  return { ...state, reload: () => setReloadKey(value => value + 1) }
}

function relativeDate(value) {
  if (!value) return 'Nunca'
  const diff = Date.now() - new Date(value).getTime()
  if (Number.isNaN(diff)) return '—'
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return 'Agora mesmo'
  if (minutes < 60) return 'há ' + minutes + ' min'
  const hours = Math.round(minutes / 60)
  if (hours < 24) return 'há ' + hours + ' h'
  const days = Math.round(hours / 24)
  if (days < 30) return 'há ' + days + (days === 1 ? ' dia' : ' dias')
  return new Date(value).toLocaleDateString('pt-BR', { month: 'short', day: 'numeric' })
}

function fullDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pt-BR', { month: 'short', day: '2-digit', year: 'numeric' })
}

/* Some older rows were saved as double-encoded UTF-8. Repair the display only. */
function displayTitle(value) {
  if (!value || !/[ÃÂ]/.test(value)) return value
  try {
    const bytes = Uint8Array.from(value, character => character.charCodeAt(0) & 0xff)
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return value
  }
}

const STATUS_LABEL = { published: 'Publicado', draft: 'Rascunho', scheduled: 'Agendado', private: 'Privado' }

function isProjectActive(project) {
  const status = String(project?.status || '').toLowerCase()
  const progress = Number(project?.progress || 0)
  return !['done', 'published', 'cancelled', 'failed'].includes(status) && progress < 100
}

function projectStatusLabel(project) {
  const status = String(project?.status || '').toLowerCase()
  if (status === 'generating') return 'Gerando'
  if (status === 'draft') return 'Rascunho'
  return 'Em andamento'
}

export default function Dashboard() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const [today, setToday] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [selected, setSelected] = useState([])
  const [deleteIds, setDeleteIds] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const channels = useCollection('/api/channels')
  const ideas = useCollection('/api/ideas?limit=100')
  const agents = useCollection('/api/agents?limit=100')
  const videos = useCollection('/api/videos?limit=100')
  const publications = useCollection('/api/publications?limit=100')
  const projects = useCollection('/api/video-projects?limit=100')

  useEffect(() => { setToday(new Date()) }, [])

  const failed = [channels, ideas, agents, videos, publications, projects].some(collection => collection.status === 'error')
  const loading = videos.status === 'loading' || channels.status === 'loading'

  const activeAgents = useMemo(() => agents.data.filter(agent => agent.status === 'active'), [agents.data])
  const publishedVideos = useMemo(() => videos.data.filter(video => video.status === 'published'), [videos.data])
  const draftVideos = useMemo(() => videos.data.filter(video => video.status === 'draft'), [videos.data])
  const scheduledPubs = useMemo(() => publications.data.filter(pub => pub.status === 'scheduled'), [publications.data])
  const openIdeas = useMemo(() => ideas.data.filter(idea => idea.status !== 'publicado'), [ideas.data])

  const stats = useMemo(() => ([
    { key: 'videos', label: 'Vídeos', value: videos.data.length, hint: 'Na biblioteca', icon: I.film, href: '/edicao-video' },
    { key: 'published', label: 'Publicados', value: publishedVideos.length, hint: 'No ar nos canais', icon: I.upload, href: '/videos/postar', featured: true },
    { key: 'scheduled', label: 'Agendados', value: scheduledPubs.length, hint: 'Próximas publicações', icon: I.calendar, href: '/videos/agendar' },
    { key: 'agents', label: 'Agentes', value: activeAgents.length, hint: 'Ativos agora', icon: I.bot, href: '/agentes' },
    { key: 'channels', label: 'Canais', value: channels.data.length, hint: 'Conectados', icon: I.channel, href: '/canais' },
    { key: 'ideas', label: 'Ideias', value: openIdeas.length, hint: 'Capturadas', icon: I.idea, href: '/ideias' },
  ]), [videos.data.length, publishedVideos.length, scheduledPubs.length, activeAgents.length, channels.data.length, openIdeas.length])

  const chartData = useMemo(() => ([
    { label: 'Agentes', long: 'Agentes', total: agents.data.length, active: activeAgents.length },
    { label: 'Vídeos', long: 'Vídeos', total: videos.data.length, active: draftVideos.length },
    { label: 'Publ.', long: 'Publicações', total: publications.data.length, active: scheduledPubs.length },
    { label: 'Projetos', long: 'Projetos de vídeo', total: projects.data.length, active: projects.data.filter(isProjectActive).length },
    { label: 'Canais', long: 'Canais', total: channels.data.length, active: channels.data.filter(channel => channel.connectionStatus === 'connected').length },
    { label: 'Ideias', long: 'Ideias', total: ideas.data.length, active: openIdeas.length },
  ]), [agents.data.length, activeAgents.length, videos.data.length, draftVideos.length, publications.data.length, scheduledPubs.length, projects.data, channels.data, ideas.data.length, openIdeas.length])

  const yMax = useMemo(() => {
    const peak = Math.max(8, ...chartData.map(item => item.total))
    return Math.ceil(peak / 2) * 2
  }, [chartData])

  const chartEmpty = chartData.every(item => item.total === 0)
  const barHeight = value => (value <= 0 ? 2 : Math.max((value / yMax) * 100, 6))

  const attention = useMemo(() => {
    const items = []
    draftVideos.slice(0, 2).forEach(video => {
      items.push({
        id: 'video-' + video.id,
        title: displayTitle(video.title),
        meta: 'Vídeo · atualizado ' + relativeDate(video.updatedAt),
        badge: 'Rascunho',
        tone: 'warn',
        href: '/edicao-video',
        thumb: video.thumbnailUrl,
        icon: I.film,
      })
    })
    projects.data.filter(isProjectActive).slice(0, 2).forEach(project => {
      items.push({
        id: 'project-' + project.id,
        title: displayTitle(project.title),
        meta: 'Projeto · ' + (project.progress || 0) + '% concluído',
        badge: projectStatusLabel(project),
        tone: 'live',
        href: '/edicao-video',
        icon: I.layers,
      })
    })
    channels.data.filter(channel => channel.lastSyncStatus === 'pending').forEach(channel => {
      items.push({
        id: 'channel-' + channel.id,
        title: channel.name,
        meta: 'Canal · sincronizado ' + relativeDate(channel.lastSyncAt),
        badge: 'Sincronizando',
        tone: 'live',
        href: '/canais',
        thumb: channel.avatarUrl,
        icon: I.channel,
      })
    })
    return items.slice(0, 4)
  }, [draftVideos, projects.data, channels.data])

  const filteredVideos = useMemo(
    () => videos.data.filter(video => statusFilter === 'all' || video.status === statusFilter),
    [videos.data, statusFilter]
  )

  const channelName = id => channels.data.find(channel => channel.id === id)?.name || 'Sem canal'

  const allSelected = filteredVideos.length > 0 && filteredVideos.every(video => selected.includes(video.id))
  const toggleAll = () => {
    setSelected(current => allSelected
      ? current.filter(id => !filteredVideos.some(video => video.id === id))
      : [...new Set([...current, ...filteredVideos.map(video => video.id)])])
  }
  const toggleOne = id => {
    setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  }

  const confirmDelete = async () => {
    const ids = deleteIds || []
    if (!ids.length) return
    setDeleting(true)
    let failed = 0
    for (const id of ids) {
      try {
        const response = await fetch(`/api/videos/${id}`, { method: 'DELETE' })
        if (!response.ok) failed += 1
      } catch {
        failed += 1
      }
    }
    setDeleting(false)
    setDeleteIds(null)
    setSelected([])
    videos.reload()
    publications.reload()
    projects.reload()
    if (failed) {
      notify('Não foi possível excluir tudo', `${failed} de ${ids.length} itens permaneceram na biblioteca. Tente de novo.`, 'warn')
    } else {
      notify(ids.length === 1 ? 'Conteúdo excluído' : 'Conteúdos excluídos', ids.length === 1 ? 'O item saiu da biblioteca.' : `${ids.length} itens saíram da biblioteca.`)
    }
  }

  const exportRows = selected.length
    ? filteredVideos.filter(video => selected.includes(video.id))
    : filteredVideos

  const exportCsv = () => {
    if (!exportRows.length) {
      notify('Nada para exportar', 'O filtro atual não tem linhas.', 'warn')
      return
    }
    const rows = [
      ['Título', 'Canal', 'Tipo', 'Status', 'Criado'],
      ...exportRows.map(video => [
        displayTitle(video.title) || '',
        channelName(video.channelId),
        video.contentType === 'short' ? 'Short' : 'Vídeo',
        STATUS_LABEL[video.status] || video.status || '',
        fullDate(video.createdAt),
      ]),
    ]
    const csv = rows.map(row => row.map(cell => '"' + String(cell ?? '').replaceAll('"', '""') + '"').join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'staghorn-content.csv'
    link.click()
    URL.revokeObjectURL(url)
    notify('Exportação pronta', exportRows.length + (exportRows.length === 1 ? ' linha baixada' : ' linhas baixadas') + ' em CSV.')
  }

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="db">

        <header className="db-head">
          <div>
            <h1 className="db-title">Resumo rápido</h1>
            <p className="db-sub">
              Seu workspace em um relance
              {today ? <span className="db-dot-sep" aria-hidden="true">·</span> : null}
              {today ? today.toLocaleDateString('pt-BR', { weekday: 'short', month: 'short', day: 'numeric' }) : null}
            </p>
          </div>
          <div className="db-head-actions">
            <Link href="/videos/agendar" className="db-btn db-btn-ghost"><I.calendar /> Calendário</Link>
            <Link href="/ideias" className="db-btn db-btn-primary"><I.plus /> Nova ideia</Link>
          </div>
        </header>

        {failed && (
          <div className="db-banner" role="alert">
            <span><I.alert /> Alguns dados do workspace não puderam ser carregados.</span>
            <button type="button" onClick={() => { channels.reload(); ideas.reload(); agents.reload(); videos.reload(); publications.reload(); projects.reload() }}>Tentar de novo</button>
          </div>
        )}

        <section className="db-stats" aria-label="Resumo rápido">
          {stats.map(stat => {
            const Icon = stat.icon
            return (
              <Link key={stat.key} href={stat.href} className={`db-stat${stat.featured ? ' is-featured' : ''}`}>
                {stat.featured && <span className="db-stat-arrow" aria-hidden="true"><I.arrow /></span>}
                <span className="db-stat-icon" aria-hidden="true"><Icon /></span>
                <span className={`db-stat-value${loading ? ' is-loading' : ''}`} aria-hidden={loading || undefined}>{loading ? '' : stat.value}</span>
                <span className="db-stat-label">{stat.label}</span>
                <span className="db-stat-hint">{stat.hint}</span>
              </Link>
            )
          })}
        </section>

        <div className="db-mid">
          <section className="db-panel db-chart-panel" aria-labelledby="db-chart-title">
            <div className="db-panel-head">
              <div>
                <h2 id="db-chart-title">Estatísticas do workspace</h2>
                <p>Total de itens comparado ao que está ativo agora.</p>
              </div>
              <div className="db-legend" aria-hidden="true">
                <span><i className="db-legend-dot is-total" /> Total</span>
                <span><i className="db-legend-dot is-active" /> Ativos</span>
              </div>
            </div>

            <div className="db-chart">
              <div className="db-yaxis" aria-hidden="true">
                {[yMax, Math.round(yMax * 0.75), Math.round(yMax * 0.5), Math.round(yMax * 0.25), 0].map((tick, index) => (
                  <span key={index}>{tick}</span>
                ))}
              </div>
              <div className="db-plot">
                <div className="db-gridlines" aria-hidden="true">
                  <span /><span /><span /><span /><span />
                </div>
                <div className="db-bars" role="img" aria-label="Gráfico de barras com o total e os itens ativos entre agentes, vídeos, publicações, projetos, canais e ideias.">
                  {chartData.map(item => (
                    <div
                      key={item.label}
                      className="db-bar-group"
                      style={{ '--h': Math.max(barHeight(item.total), barHeight(item.active)) + '%' }}
                      tabIndex={0}
                      aria-label={`${item.long}: ${item.total} total, ${item.active} ${item.active === 1 ? 'ativo' : 'ativos'}`}
                    >
                      <span className="db-tip">{item.long} — {item.total} total · {item.active} {item.active === 1 ? 'ativo' : 'ativos'}</span>
                      <span className="db-bar is-total" style={{ height: barHeight(item.total) + '%' }} />
                      <span className="db-bar is-active" style={{ height: barHeight(item.active) + '%' }} />
                    </div>
                  ))}
                </div>
                <div className="db-xaxis" aria-hidden="true">
                  {chartData.map(item => <span key={item.label}>{item.label}</span>)}
                </div>
              </div>
            </div>

            {chartEmpty && <p className="db-chart-note">Nada foi criado ainda. O gráfico se preenche conforme o workspace começa a andar.</p>}
          </section>

          <aside className="db-panel db-attn" aria-labelledby="db-attn-title">
            <div className="db-panel-head">
              <div>
                <h2 id="db-attn-title">Precisa de atenção</h2>
                <p>Itens esperando por você.</p>
              </div>
              {attention.length > 0 && <span className="db-count">{attention.length}</span>}
            </div>

            {attention.length > 0 ? (
              <>
                <ul className="db-attn-list">
                  {attention.map(item => {
                    const Icon = item.icon
                    return (
                      <li key={item.id}>
                        <Link href={item.href} className="db-attn-item">
                          <span className="db-attn-ic" aria-hidden="true">
                            {item.thumb ? <img src={item.thumb} alt="" /> : <Icon />}
                          </span>
                          <span className="db-attn-main">
                            <b>{item.title}</b>
                            <small>{item.meta}</small>
                          </span>
                          <span className={`db-pill${item.tone === 'warn' ? ' is-warn' : ''}`}>{item.badge}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
                <Link href="/edicao-video" className="db-panel-foot">Revisar todo o trabalho <I.arrow /></Link>
              </>
            ) : (
              <div className="db-clear">
                <span className="db-clear-ic" aria-hidden="true"><I.checkCircle /></span>
                <b>Tudo em ordem</b>
                <p>Nenhum rascunho, sincronização ou projeto esperando por você agora.</p>
                <Link href="/ideias" className="db-panel-foot">Planejar a próxima ideia <I.arrow /></Link>
              </div>
            )}
          </aside>
        </div>

        <section className="db-panel db-table-panel" aria-labelledby="db-table-title">
          <div className="db-table-head">
            <div>
              <h2 id="db-table-title">Gerenciar conteúdo</h2>
              <p>{videos.data.length} {videos.data.length === 1 ? 'item' : 'itens'} na biblioteca{selected.length ? ` · ${selected.length} selecionado${selected.length === 1 ? '' : 's'}` : ''}</p>
            </div>
            <div className="db-table-actions">
              <span className="db-select">
                <select value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setSelected([]) }} aria-label="Filtrar conteúdo por status">
                  <option value="all">Todos os status</option>
                  <option value="published">Publicado</option>
                  <option value="draft">Rascunho</option>
                </select>
                <I.chevronDown />
              </span>
              <button type="button" className="db-btn db-btn-primary db-export" onClick={exportCsv}>
                Exportar <I.download />
              </button>
              {selected.length > 0 && (
                <button type="button" className="db-btn db-btn-danger" onClick={() => setDeleteIds([...selected])}>
                  <I.trash /> Excluir {selected.length}
                </button>
              )}
            </div>
          </div>

          <div className="db-table-wrap">
            <table className="db-table">
              <thead>
                <tr>
                  <th className="db-check">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Selecionar todo o conteúdo visível" />
                  </th>
                  <th>Conteúdo</th>
                  <th>Canal</th>
                  <th>Tipo</th>
                  <th>Status</th>
                  <th>Criado</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {videos.status === 'loading' && [0, 1, 2].map(row => (
                  <tr key={row} className="db-skel-row" aria-hidden="true">
                    <td><span className="db-skel is-check" /></td>
                    <td><span className="db-skel is-title" /></td>
                    <td><span className="db-skel is-short" /></td>
                    <td><span className="db-skel is-tiny" /></td>
                    <td><span className="db-skel is-pill" /></td>
                    <td><span className="db-skel is-short" /></td>
                    <td />
                  </tr>
                ))}
                {videos.status !== 'loading' && filteredVideos.map(video => {
                  const checked = selected.includes(video.id)
                  return (
                    <tr key={video.id} className={checked ? 'is-selected' : ''}>
                      <td className="db-check">
                        <input type="checkbox" checked={checked} onChange={() => toggleOne(video.id)} aria-label={'Selecionar ' + (displayTitle(video.title) || 'conteúdo')} />
                      </td>
                      <td>
                        <div className="db-content-cell">
                          <span className="db-thumb" aria-hidden="true">
                            {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" /> : <I.film />}
                          </span>
                          <span className="db-content-main">
                            <b title={displayTitle(video.title)}>{displayTitle(video.title) || 'Vídeo sem título'}</b>
                            <small>{video.source === 'ai' ? 'Gerado por IA' : 'Upload'}{video.durationMs ? ' · ' + Math.round(video.durationMs / 1000) + 's' : ''}</small>
                          </span>
                        </div>
                      </td>
                      <td className="db-muted">{channelName(video.channelId)}</td>
                      <td className="db-muted">{video.contentType === 'short' ? 'Short' : 'Vídeo'}</td>
                      <td>
                        <span className={`db-pill${video.status === 'published' ? ' is-published' : ''}`}>
                          {STATUS_LABEL[video.status] || video.status || 'Desconhecido'}
                        </span>
                      </td>
                      <td className="db-date">{fullDate(video.createdAt)}</td>
                      <td className="db-actions-cell">
                        <details
                          className="db-row-menu"
                          onToggle={event => {
                            const details = event.currentTarget
                            if (!details.open) return
                            const panel = details.querySelector('.db-row-menu-panel')
                            const rect = details.getBoundingClientRect()
                            const panelHeight = panel?.offsetHeight || 190
                            details.classList.toggle('is-up', rect.bottom + panelHeight + 16 > window.innerHeight)
                          }}
                        >
                          <summary aria-label={'Ações para ' + (displayTitle(video.title) || 'conteúdo')}><I.more /></summary>
                          <div className="db-row-menu-panel">
                            <Link href="/edicao-video">Editar vídeo</Link>
                            <Link href="/videos/agendar">Agendar</Link>
                            <Link href="/videos/postar">Publicar</Link>
                            <button
                              type="button"
                              className="db-row-danger"
                              onClick={event => {
                                event.currentTarget.closest('details')?.removeAttribute('open')
                                setDeleteIds([video.id])
                              }}
                            >
                              <I.trash /> Excluir vídeo
                            </button>
                          </div>
                        </details>
                      </td>
                    </tr>
                  )
                })}
                {videos.status !== 'loading' && filteredVideos.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <div className="db-empty">
                        <span className="db-empty-ic" aria-hidden="true"><I.film /></span>
                        <b>{videos.data.length === 0 ? 'Nenhum conteúdo ainda' : 'Nenhum conteúdo neste filtro'}</b>
                        <p>{videos.data.length === 0 ? 'Crie uma ideia e leve-a pela produção para vê-la aqui.' : 'Tente outro status para ver o restante da biblioteca.'}</p>
                        <Link href={videos.data.length === 0 ? '/ideias' : '/edicao-video'} className="db-btn db-btn-ghost">
                          {videos.data.length === 0 ? 'Criar ideia' : 'Abrir editor'} <I.arrow />
                        </Link>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="db-table-foot">
            <span>Mostrando {filteredVideos.length} de {videos.data.length} itens</span>
            <Link href="/edicao-video">Ver todos os vídeos <I.arrow /></Link>
          </div>
        </section>

      </div>

      <ConfirmDialog
        open={Boolean(deleteIds?.length)}
        title={deleteIds?.length > 1 ? `Excluir ${deleteIds.length} conteúdos?` : 'Excluir conteúdo?'}
        message="Os itens saem da biblioteca e as publicações vinculadas a eles também são removidas do Staghorn. O vídeo que já está no YouTube não é apagado por aqui."
        confirmLabel={deleteIds?.length > 1 ? 'Excluir conteúdos' : 'Excluir conteúdo'}
        cancelLabel="Manter"
        danger
        busy={deleting}
        onCancel={() => setDeleteIds(null)}
        onConfirm={confirmDelete}
      />
    </Shell>
  )
}
