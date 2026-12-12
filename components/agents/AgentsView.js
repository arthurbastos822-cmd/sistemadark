'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  PageHeader, StatCard, StatusBadge, ConnectionIndicator, Avatar, EmptyState,
  ErrorState, GridSkeleton, InfoNote, ConfirmDialog, Segmented, FilterBar,
} from '@/components/system'
import { AgentForm } from './AgentForm'
import { AgentAvatar } from './AgentAvatar'
import { AvatarGallery } from './AvatarGallery'
import { AGENT_STATUSES } from '@/lib/constants'
import { apiGet, apiPost, apiPut, apiDelete, formatError, readQuery } from '@/lib/client'
import { relativeTime } from '@/lib/format'

const SORT_OPTIONS = [
  { id: 'createdAt', label: 'Mais recentes' },
  { id: 'name', label: 'Nome (A–Z)' },
  { id: 'lastActivityAt', label: 'Última atividade' },
]

export function AgentsView({ notify = () => {} }) {
  const [agents, setAgents] = useState([])
  const [channels, setChannels] = useState([])
  const [integrations, setIntegrations] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [channelId, setChannelId] = useState('')
  const [sort, setSort] = useState('createdAt')
  const [view, setView] = useState('grid')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busyId, setBusyId] = useState('')
  const [busy, setBusy] = useState(false)
  const [packageChannelId, setPackageChannelId] = useState('')
  const [installingPackage, setInstallingPackage] = useState(false)
  // Avatar gallery
  const [avatarGalleryAgent, setAvatarGalleryAgent] = useState(null)
  const [showAvatarGallery, setShowAvatarGallery] = useState(false)

  useEffect(() => {
    const query = readQuery()
    if (query.get('channelId')) setChannelId(query.get('channelId'))
    if (query.get('status')) setStatus(query.get('status'))
    if (query.get('edit')) {
      apiGet(`/api/agents/${query.get('edit')}`)
        .then(agent => { setEditing(agent); setModalOpen(true) })
        .catch(() => {})
    }
  }, [])

  useEffect(() => {
    let alive = true
    Promise.all([
      apiGet('/api/channels').catch(() => []),
      apiGet('/api/integrations').catch(() => null),
    ]).then(([channelList, integrationList]) => {
      if (!alive) return
      setChannels(Array.isArray(channelList) ? channelList : [])
      setIntegrations(integrationList)
    })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (status) params.set('status', status)
    if (channelId) params.set('channelId', channelId)
    params.set('sort', sort)
    params.set('order', sort === 'name' ? 'asc' : 'desc')
    params.set('limit', '100')
    apiGet(`/api/agents?${params.toString()}`)
      .then(data => { if (alive) { setAgents(Array.isArray(data) ? data : (data?.items || [])); setLoading(false) } })
      .catch(err => { if (alive) { setError(formatError(err)); setLoading(false) } })
    return () => { alive = false }
  }, [search, status, channelId, sort])

  const stats = useMemo(() => ({
    total: agents.length,
    active: agents.filter(agent => agent.status === 'active').length,
    connected: agents.filter(agent => agent.connected).length,
    linked: agents.filter(agent => agent.channelId).length,
  }), [agents])

  const reload = () => {
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (status) params.set('status', status)
    if (channelId) params.set('channelId', channelId)
    params.set('sort', sort)
    params.set('order', sort === 'name' ? 'asc' : 'desc')
    params.set('limit', '100')
    apiGet(`/api/agents?${params.toString()}`).then(data => setAgents(Array.isArray(data) ? data : (data?.items || [])))
  }

  const onSaved = saved => {
    setAgents(current => {
      const exists = current.some(agent => agent.id === saved.id)
      return exists ? current.map(agent => (agent.id === saved.id ? saved : agent)) : [saved, ...current]
    })
  }

  const toggleStatus = async agent => {
    const next = agent.status === 'active' ? 'inactive' : 'active'
    setBusyId(agent.id)
    try {
      const updated = await apiPut(`/api/agents/${agent.id}`, { status: next })
      setAgents(list => list.map(item => (item.id === agent.id ? { ...item, ...updated } : item)))
      notify(next === 'active' ? 'Agente retomado' : 'Agente pausado', `${agent.name} agora está ${next === 'active' ? 'ativo' : 'pausado'}.`, 'ok')
    } catch (err) {
      notify('Não foi possível alterar o status', formatError(err), 'warn')
    } finally {
      setBusyId('')
    }
  }

  const duplicate = async agent => {
    setBusyId(agent.id)
    try {
      const copy = await apiPost(`/api/agents/${agent.id}/duplicate`)
      setAgents(current => [copy, ...current])
      notify('Agente duplicado', copy.name)
    } catch (error) {
      notify('Não foi possível duplicar', formatError(error), 'warn')
    } finally {
      setBusyId('')
    }
  }

  const test = async agent => {
    setBusyId(agent.id)
    try {
      const result = await apiPost(`/api/agents/${agent.id}/test`)
      setAgents(current => current.map(item => (item.id === agent.id ? { ...item, connected: result.ok && result.mode === 'live' } : item)))
      notify(result.ok ? 'Teste concluído' : 'Teste falhou', result.message, result.ok && result.mode === 'live' ? 'ok' : 'warn')
    } catch (error) {
      notify('Teste falhou', formatError(error), 'warn')
    } finally {
      setBusyId('')
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await apiDelete(`/api/agents/${deleting.id}`)
      setAgents(current => current.filter(agent => agent.id !== deleting.id))
      notify('Agente excluído', deleting.name)
      setDeleting(null)
    } catch (error) {
      notify('Não foi possível excluir', formatError(error), 'warn')
    } finally {
      setBusy(false)
    }
  }

  const ai = integrations?.ai
  const channelOptions = channels.map(channel => ({ id: channel.id, label: channel.name }))

  const installStandardPackage = async () => {
    if (!packageChannelId) {
      notify('Selecione um canal', 'Escolha o canal que receberá o pacote padrão de agentes.', 'warn')
      return
    }
    setInstallingPackage(true)
    try {
      const result = await apiPost('/api/agents/packages', { channelId: packageChannelId, package: 'standard' })
      setChannelId(packageChannelId)
      setAgents(current => [...(result.created || []), ...current.filter(agent => agent.channelId !== packageChannelId)])
      notify('Pacote padrão instalado', `${result.created?.length || 0} agente(s) criado(s); ${result.skipped || 0} já existia(m).`, 'ok')
    } catch (error) {
      notify('Não foi possível instalar o pacote', formatError(error), 'warn')
    } finally {
      setInstallingPackage(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Agentes de IA"
        subtitle="Crie agentes com instruções persistentes, associe a canais e converse em histórico salvo."
        actions={(
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <select className="input" value={packageChannelId} onChange={event => setPackageChannelId(event.target.value)} aria-label="Canal do pacote padrão">
              <option value="">Pacote padrão…</option>
              {channelOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <button className="btn" onClick={installStandardPackage} disabled={installingPackage}>
              {installingPackage ? <span className="spin" /> : <I.layers />} Instalar pacote
            </button>
            <button className="btn btn-primary" onClick={() => { setEditing(null); setModalOpen(true) }}>
              <I.plus /> Novo agente
            </button>
          </div>
        )}
      />

      {ai && (
        <InfoNote tone={ai.mode === 'live' ? 'good' : 'warn'} icon={I.shield} className="mb-16">
          <strong>{ai.label}: </strong>{ai.message} Nenhuma chave é exposta no navegador; chamadas acontecem no servidor.
        </InfoNote>
      )}

      <div className="analysis-kpis">
        <StatCard icon={I.bot} label="Agentes" value={stats.total} hint="No filtro atual" />
        <StatCard icon={I.checkCircle} label="Ativos" value={stats.active} tone="good" hint="Prontos para uso" />
        <StatCard icon={I.wifi} label="Conectados à API" value={stats.connected} tone={stats.connected ? 'good' : 'warn'} hint={ai?.mode === 'live' ? 'Chave configurada' : 'Modo demonstração'} />
        <StatCard icon={I.channel} label="Vinculados a canais" value={stats.linked} hint="Com contexto de canal" />
      </div>

      <FilterBar>
        <input
          className="input is-search"
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Buscar por nome, função ou descrição…"
          aria-label="Buscar agentes"
        />
        <select className="input" value={status} onChange={event => setStatus(event.target.value)} aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          {AGENT_STATUSES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <select className="input" value={channelId} onChange={event => setChannelId(event.target.value)} aria-label="Filtrar por canal">
          <option value="">Todos os canais</option>
          <option value="none">Sem canal</option>
          {channelOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <select className="input" value={sort} onChange={event => setSort(event.target.value)} aria-label="Ordenar agentes">
          {SORT_OPTIONS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <span className="sys-filter-spacer" />
        <Segmented
          ariaLabel="Modo de visualização"
          value={view}
          onChange={setView}
          options={[{ id: 'grid', label: 'Grade' }, { id: 'list', label: 'Lista' }]}
        />
        <button type="button" className="icon-btn" onClick={reload} aria-label="Recarregar agentes"><I.refresh /></button>
      </FilterBar>

      {loading && <GridSkeleton count={6} />}
      {!loading && error && <ErrorState message={error} onRetry={reload} />}
      {!loading && !error && agents.length === 0 && (
        <EmptyState
          icon={I.bot}
          title="Nenhum agente encontrado"
          description={search || status || channelId ? 'Ajuste os filtros ou crie um novo agente para começar.' : 'Crie seu primeiro agente de IA, defina instruções persistentes e associe a um canal.'}
          action={<button className="btn btn-primary" onClick={() => { setEditing(null); setModalOpen(true) }}><I.plus /> Criar agente</button>}
        />
      )}

      {!loading && !error && agents.length > 0 && view === 'grid' && (
        <div className="sys-grid">
          {agents.map(agent => {
            const selectedAvatar = agent.avatars?.find(a => a.isSelected);
            return (
              <article className={`agent-card ${agent.isPrimary ? 'is-primary' : ''}`} key={agent.id}>
                <div className="agent-card-head">
                  <AgentAvatar
                    src={selectedAvatar?.imageUrl}
                    name={agent.name}
                    role={agent.role || 'Agente de IA'}
                    size="md"
                    showBadge={selectedAvatar?.isSelected}
                    badgeText="Ativo"
                    badgeVariant="selected"
                  />
                  <div className="agent-card-id">
                    <h3>{agent.name}</h3>
                    <div className="agent-role">{agent.role || 'Agente de IA'}{agent.channel ? ` · ${agent.channel.name}` : ' · sem canal'}</div>
                  </div>
                  <StatusBadge status={agent.status} />
                </div>

              <div className="agent-card-tags">
                <ConnectionIndicator connected={agent.connected} label={agent.connected ? 'API conectada' : 'Modo demonstração'} />
                {agent.channel && <span className="channel-agent-chip"><I.channel /> {agent.channel.name}</span>}
                {agent.isPrimary && <span className="channel-agent-chip is-primary"><I.target /> Principal</span>}
              </div>

              <p className="agent-card-desc">{agent.description || 'Sem descrição. Abra o agente para revisar as instruções permanentes.'}</p>

              <div className="agent-card-stats">
                <div><b>{agent._count?.conversations ?? 0}</b><span>{(agent._count?.conversations ?? 0) === 1 ? 'Conversa' : 'Conversas'}</span></div>
                <div><b>{agent.model === 'mock-local' ? 'Demo' : 'API'}</b><span>Modelo</span></div>
                <div><b>{agent.lastActivityAt ? relativeTime(agent.lastActivityAt) : 'Nunca'}</b><span>{agent.lastActivityAt ? 'Última execução' : 'Aguardando'}</span></div>
              </div>

              <div className="agent-card-actions">
                <Link href={`/agentes/${agent.id}`} className="btn btn-primary"><I.send /> Conversar</Link>
                <button className="btn" onClick={() => { setEditing(agent); setModalOpen(true) }}><I.edit /> Editar</button>
                <button className="icon-btn" title="Gerenciar avatares" aria-label="Gerenciar avatares" onClick={() => { setAvatarGalleryAgent(agent); setShowAvatarGallery(true); }}>
                  <I.image />
                </button>
                <button className="icon-btn" title="Testar conexão" aria-label="Testar conexão" disabled={busyId === agent.id} onClick={() => test(agent)}>
                  {busyId === agent.id ? <span className="spin" /> : <I.wifi />}
                </button>
                <button
                  className="icon-btn"
                  title={agent.status === 'active' ? 'Pausar agente' : 'Retomar agente'}
                  aria-label={agent.status === 'active' ? 'Pausar agente' : 'Retomar agente'}
                  disabled={busyId === agent.id}
                  onClick={() => toggleStatus(agent)}
                >{agent.status === 'active' ? <I.pause /> : <I.play />}</button>
                <button className="icon-btn" title="Duplicar agente" aria-label="Duplicar agente" disabled={busyId === agent.id} onClick={() => duplicate(agent)}><I.copy /></button>
                <button className="icon-btn" title="Excluir agente" aria-label="Excluir agente" onClick={() => setDeleting(agent)}><I.trash /></button>
              </div>
              <div className="agent-card-foot">
                <span>{agent.language || 'pt-BR'} · {agent.tone || 'tom livre'}</span>
                <span>{agent.responseFormat || 'texto livre'}</span>
              </div>
              </article>
            )
          })}
        </div>
      )}

      {!loading && !error && agents.length > 0 && view === 'list' && (
        <div className="sys-table-wrap table-wrap">
          <table>
            <thead>
              <tr>
                <th>Agente</th>
                <th>Canal</th>
                <th>Status</th>
                <th>Conexão</th>
                <th>Conversas</th>
                <th>Atividade</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {agents.map(agent => {
                const selectedAvatar = agent.avatars?.find(a => a.isSelected);
                return (
                  <tr key={agent.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <AgentAvatar
                          src={selectedAvatar?.imageUrl}
                          name={agent.name}
                          role={agent.role || 'Agente de IA'}
                          size="sm"
                        />
                        <div style={{ minWidth: 0 }}>
                          <b style={{ display: 'block' }}>{agent.name}</b>
                          <span className="dim">{agent.role || 'Agente de IA'}</span>
                        </div>
                      </div>
                    </td>
                  <td>{agent.channel?.name || <span className="dim">Sem canal</span>}</td>
                  <td><StatusBadge status={agent.status} /></td>
                  <td><ConnectionIndicator connected={agent.connected} compact /></td>
                  <td>{agent._count?.conversations ?? 0}</td>
                  <td className="dim">{agent.lastActivityAt ? relativeTime(agent.lastActivityAt) : '—'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                      <Link href={`/agentes/${agent.id}`} className="btn" style={{ padding: '6px 9px', fontSize: 11 }}><I.send /> Conversar</Link>
                      <button className="icon-btn" aria-label="Editar" onClick={() => { setEditing(agent); setModalOpen(true) }}><I.edit /></button>
                      <button className="icon-btn" aria-label="Gerenciar avatares" onClick={() => { setAvatarGalleryAgent(agent); setShowAvatarGallery(true); }}><I.image /></button>
                      <button className="icon-btn" aria-label="Excluir" onClick={() => setDeleting(agent)}><I.trash /></button>
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <AgentForm
        open={modalOpen}
        agent={editing}
        channels={channels}
        notify={notify}
        onClose={() => setModalOpen(false)}
        onSaved={onSaved}
      />

      <AvatarGallery
        agentId={avatarGalleryAgent?.id}
        agentName={avatarGalleryAgent?.name}
        agentRole={avatarGalleryAgent?.role}
        isOpen={showAvatarGallery}
        onClose={() => { setShowAvatarGallery(false); setAvatarGalleryAgent(null); }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Excluir agente?"
        message={deleting ? `“${deleting.name}” e todas as conversas vinculadas serão removidos. Esta ação não pode ser desfeita.` : ''}
        confirmLabel="Excluir"
        danger
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={remove}
      />
    </>
  )
}
