'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  PageHeader, StatCard, StatusBadge, EmptyState,
  ErrorState, GridSkeleton, ConfirmDialog, Segmented,
  PopSelect, PopMenu,
} from '@/components/system'
import { AgentForm } from './AgentForm'
import { AgentMascot } from './AgentMascot'
import { MascotCustomizer } from './MascotCustomizer'
import { AvatarGallery } from './AvatarGallery'
import { AGENT_STATUSES } from '@/lib/constants'
import { parseMascotConfig } from '@/lib/mascot'
import { apiGet, apiPost, apiPut, apiDelete, formatError, readQuery } from '@/lib/client'
import { relativeTime } from '@/lib/format'

const SORT_OPTIONS = [
  { id: 'createdAt', label: 'Mais recentes' },
  { id: 'name', label: 'Nome (A–Z)' },
  { id: 'lastActivityAt', label: 'Última atividade' },
]

const STATUS_TONES = { active: 'good', inactive: 'muted', draft: 'amber' }

const ROLE_LABELS = { narracao: 'Narração', edicao: 'Edição', thumbnail: 'Thumbnail', seo: 'SEO', roteiro: 'Roteiro', revisao: 'Revisão' }
const roleLabel = role => ROLE_LABELS[String(role || '').toLowerCase()] || role || 'Agente de IA'

export function AgentsView({ notify = () => {} }) {
  const [agents, setAgents] = useState([])
  const [channels, setChannels] = useState([])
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
  const [installingPackage, setInstallingPackage] = useState(false)
  // Avatar gallery
  const [avatarGalleryAgent, setAvatarGalleryAgent] = useState(null)
  const [showAvatarGallery, setShowAvatarGallery] = useState(false)
  // Editor do boneco
  const [mascotAgent, setMascotAgent] = useState(null)
  const [showMascotEditor, setShowMascotEditor] = useState(false)
  // Design automático em massa
  const [autoDesignOpen, setAutoDesignOpen] = useState(false)
  const [autoDesignBusy, setAutoDesignBusy] = useState(false)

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
    apiGet('/api/channels')
      .then(list => { if (alive) setChannels(Array.isArray(list) ? list : []) })
      .catch(() => { if (alive) setChannels([]) })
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
    linked: agents.filter(agent => agent.channelId).length,
    conversations: agents.reduce((sum, agent) => sum + (agent._count?.conversations || 0), 0),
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

  const channelOptions = channels.map(channel => ({ id: channel.id, label: channel.name }))

  const applyAutoDesign = async () => {
    setAutoDesignBusy(true)
    try {
      const result = await apiPost('/api/agents/mascots/auto', { salt: Date.now() })
      await reload()
      setAutoDesignOpen(false)
      notify(
        'Design automático aplicado',
        `${result.updated} ${result.updated === 1 ? 'agente ganhou' : 'agentes ganharam'} um boneco único.`
      )
    } catch (error) {
      notify('Não foi possível aplicar o design automático', formatError(error), 'warn')
    } finally {
      setAutoDesignBusy(false)
    }
  }

  const installStandardPackage = async channelToReceive => {
    if (!channelToReceive) return
    setInstallingPackage(true)
    try {
      const result = await apiPost('/api/agents/packages', { channelId: channelToReceive, package: 'standard' })
      setChannelId(channelToReceive)
      setAgents(current => [...(result.created || []), ...current.filter(agent => agent.channelId !== channelToReceive)])
      notify('Pacote padrão instalado', `${result.created?.length || 0} agente(s) criado(s); ${result.skipped || 0} já existia(m).`, 'ok')
    } catch (error) {
      notify('Não foi possível instalar o pacote', formatError(error), 'warn')
    } finally {
      setInstallingPackage(false)
    }
  }

  const statusOptions = [
    { id: '', label: 'Todos os status' },
    ...AGENT_STATUSES.map(item => ({ id: item.id, label: item.label, tone: STATUS_TONES[item.id] })),
  ]
  const channelFilterOptions = [
    { id: '', label: 'Todos os canais' },
    { id: 'none', label: 'Sem canal' },
    ...channelOptions,
  ]

  const packageItems = channelOptions.length
    ? channelOptions.map(channel => ({
        id: channel.id,
        label: channel.label,
        hint: 'Instalar pacote padrão',
        disabled: installingPackage,
        onSelect: () => installStandardPackage(channel.id),
      }))
    : [{ id: 'empty', label: 'Nenhum canal cadastrado', disabled: true }]

  const agentActions = agent => [
    { id: 'mascot', label: 'Personalizar boneco', icon: I.palette, onSelect: () => { setMascotAgent(agent); setShowMascotEditor(true) } },
    { id: 'avatars', label: 'Gerenciar avatares', icon: I.image, onSelect: () => { setAvatarGalleryAgent(agent); setShowAvatarGallery(true) } },
    { separator: true },
    {
      id: 'status',
      label: agent.status === 'active' ? 'Pausar agente' : 'Retomar agente',
      icon: agent.status === 'active' ? I.pause : I.play,
      disabled: busyId === agent.id,
      onSelect: () => toggleStatus(agent),
    },
    { id: 'duplicate', label: 'Duplicar agente', icon: I.copy, disabled: busyId === agent.id, onSelect: () => duplicate(agent) },
    { separator: true },
    { id: 'delete', label: 'Excluir agente', icon: I.trash, danger: true, onSelect: () => setDeleting(agent) },
  ]

  return (
    <>
      <PageHeader
        title="Agentes de IA"
        subtitle="Crie agentes com instruções persistentes, associe a canais e converse em histórico salvo."
        actions={(
          <div className="agents-head-actions">
            <PopMenu
              showLabel
              label="Pacote padrão"
              ariaLabel="Instalar pacote padrão em um canal"
              icon={I.layers}
              triggerClassName="agents-package-btn"
              items={packageItems}
            />
            <button className="btn" onClick={() => setAutoDesignOpen(true)} disabled={!agents.length}>
              <I.sparkles /> Design automático
            </button>
            <button className="btn btn-primary" onClick={() => { setEditing(null); setModalOpen(true) }}>
              <I.plus /> Novo agente
            </button>
          </div>
        )}
      />

      <div className="analysis-kpis agents-kpis">
        <StatCard icon={I.bot} label="Agentes" value={stats.total} hint="No filtro atual" />
        <StatCard icon={I.checkCircle} label="Ativos" value={stats.active} tone="good" hint="Prontos para uso" />
        <StatCard icon={I.channel} label="Vinculados a canais" value={stats.linked} hint="Com contexto de canal" />
        <StatCard icon={I.message} label="Conversas" value={stats.conversations} hint="No total" />
      </div>

      <div className="agents-toolbar">
        <label className="agents-search">
          <I.search />
          <input
            className="input is-search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Buscar por nome, função ou descrição…"
            aria-label="Buscar agentes"
          />
        </label>

        <div className="agents-filters">
          <PopSelect value={status} onChange={setStatus} options={statusOptions} ariaLabel="Filtrar por status" icon={I.filter} />
          <PopSelect value={channelId} onChange={setChannelId} options={channelFilterOptions} ariaLabel="Filtrar por canal" icon={I.channel} />
          <PopSelect value={sort} onChange={setSort} options={SORT_OPTIONS} ariaLabel="Ordenar agentes" icon={I.list} />
        </div>

        <div className="agents-toolbar-end">
          <Segmented
            ariaLabel="Modo de visualização"
            value={view}
            onChange={setView}
            options={[{ id: 'grid', label: 'Grade' }, { id: 'list', label: 'Lista' }]}
          />
          <button type="button" className="icon-btn" onClick={reload} aria-label="Recarregar agentes"><I.refresh /></button>
        </div>
      </div>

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
          {agents.map((agent, index) => {
            const selectedAvatar = agent.avatars?.find(a => a.isSelected)
            const statusLabel = AGENT_STATUSES.find(item => item.id === agent.status)?.label
            return (
              <article className={`agent-card ${agent.isPrimary ? 'is-primary' : ''}`} key={agent.id}>
                <div className="agent-card-head">
                  <div className="agent-mascot-stage">
                    {selectedAvatar?.imageUrl ? (
                      <img src={selectedAvatar.imageUrl} alt="" loading="lazy" />
                    ) : (
                      <AgentMascot
                        role={agent.role}
                        seed={agent.id}
                        config={parseMascotConfig(agent.mascotConfig)}
                        size={52}
                        delay={(index % 7) * 0.37}
                        title={`Boneco de ${agent.name}`}
                      />
                    )}
                  </div>
                  <div className="agent-card-id">
                    <h3>{agent.name}</h3>
                    <div className="agent-role">{roleLabel(agent.role)}{agent.channel ? ` · ${agent.channel.name}` : ' · sem canal'}</div>
                  </div>
                  <StatusBadge status={agent.status} label={statusLabel} />
                </div>

                {(agent.channel || agent.isPrimary) && (
                  <div className="agent-card-tags">
                    {agent.channel && <span className="channel-agent-chip"><I.channel /> {agent.channel.name}</span>}
                    {agent.isPrimary && <span className="channel-agent-chip is-primary"><I.target /> Principal</span>}
                  </div>
                )}

                <p className="agent-card-desc">{agent.description || 'Sem descrição. Abra o agente para revisar as instruções permanentes.'}</p>

                <div className="agent-card-stats is-two">
                  <div><b>{agent._count?.conversations ?? 0}</b><span>{(agent._count?.conversations ?? 0) === 1 ? 'Conversa' : 'Conversas'}</span></div>
                  <div><b>{agent.lastActivityAt ? relativeTime(agent.lastActivityAt) : 'Nunca'}</b><span>{agent.lastActivityAt ? 'Última execução' : 'Aguardando'}</span></div>
                </div>

                <div className="agent-card-actions">
                  <Link href={`/agentes/${agent.id}`} className="btn btn-primary agent-card-chat"><I.send /> Conversar</Link>
                  <button className="btn agent-card-edit" onClick={() => { setEditing(agent); setModalOpen(true) }}><I.edit /> Editar</button>
                  <PopMenu
                    ariaLabel={`Mais ações para ${agent.name}`}
                    label="Mais ações"
                    items={agentActions(agent)}
                    className="agent-card-more"
                  />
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
                <th>Conversas</th>
                <th>Atividade</th>
                <th aria-label="Ações" />
              </tr>
            </thead>
            <tbody>
              {agents.map((agent, index) => {
                const selectedAvatar = agent.avatars?.find(a => a.isSelected)
                const statusLabel = AGENT_STATUSES.find(item => item.id === agent.status)?.label
                return (
                  <tr key={agent.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="agent-mascot-stage is-sm">
                          {selectedAvatar?.imageUrl ? (
                            <img src={selectedAvatar.imageUrl} alt="" loading="lazy" />
                          ) : (
                            <AgentMascot
                              role={agent.role}
                              seed={agent.id}
                              config={parseMascotConfig(agent.mascotConfig)}
                              size={32}
                              delay={(index % 7) * 0.37}
                              title={`Boneco de ${agent.name}`}
                            />
                          )}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <b style={{ display: 'block' }}>{agent.name}</b>
                          <span className="dim">{roleLabel(agent.role)}</span>
                        </div>
                      </div>
                    </td>
                    <td>{agent.channel?.name || <span className="dim">Sem canal</span>}</td>
                    <td><StatusBadge status={agent.status} label={statusLabel} /></td>
                    <td>{agent._count?.conversations ?? 0}</td>
                    <td className="dim">{agent.lastActivityAt ? relativeTime(agent.lastActivityAt) : '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end', alignItems: 'center' }}>
                        <Link href={`/agentes/${agent.id}`} className="btn" style={{ padding: '6px 9px', fontSize: 11 }}><I.send /> Conversar</Link>
                        <button className="icon-btn" aria-label="Editar" title="Editar" onClick={() => { setEditing(agent); setModalOpen(true) }}><I.edit /></button>
                        <PopMenu
                          ariaLabel={`Mais ações para ${agent.name}`}
                          label="Mais ações"
                          items={agentActions(agent)}
                        />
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
        onClose={() => { setShowAvatarGallery(false); setAvatarGalleryAgent(null) }}
      />

      <MascotCustomizer
        agent={mascotAgent}
        open={showMascotEditor}
        onClose={() => { setShowMascotEditor(false); setMascotAgent(null) }}
        onSaved={() => reload()}
      />

      <ConfirmDialog
        open={autoDesignOpen}
        title="Aplicar design automático?"
        message="Cada agente recebe um boneco único — formato, cor, expressão e acessórios sorteados de forma diferente. As personalizações manuais serão substituídas."
        confirmLabel="Aplicar em todos"
        busy={autoDesignBusy}
        onCancel={() => setAutoDesignOpen(false)}
        onConfirm={applyAutoDesign}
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
