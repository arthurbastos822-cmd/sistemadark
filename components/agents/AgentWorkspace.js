'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { I } from '@/components/Icons'
import {
  PageHeader, ConfirmDialog, Modal, EmptyState, PopMenu, SelectField, InfoNote,
} from '@/components/system'
import { AgentForm } from './AgentForm'
import { AgentMascot } from './AgentMascot'
import { parseMascotConfig } from '@/lib/mascot'
import { apiGet, apiPost, apiDelete, formatError, readQuery } from '@/lib/client'
import { relativeTime } from '@/lib/format'

const ROLE_LABELS = {
  narracao: 'Narração', edicao: 'Edição', thumbnail: 'Thumbnail',
  seo: 'SEO', roteiro: 'Roteiro', revisao: 'Revisão',
}
const roleLabel = role => ROLE_LABELS[String(role || '').toLowerCase()] || role || 'Agente de IA'

const TASK_META = {
  script: { label: 'Roteiro', icon: I.fileText },
  narration: { label: 'Narração', icon: I.mic },
  edit: { label: 'Montagem', icon: I.film },
  thumbnail: { label: 'Thumbnail', icon: I.image },
  seo: { label: 'SEO', icon: I.trend },
}
const TASK_TONE = {
  pending: { label: 'Na fila', tone: '' },
  running: { label: 'Em execução', tone: 'amber' },
  approved: { label: 'Concluído', tone: 'good' },
  failed: { label: 'Falhou', tone: 'bad' },
  needs_review: { label: 'Revisar', tone: 'amber' },
}

const SUGGESTIONS = [
  'Vídeo de 30s sobre o que ninguém fala deste nicho.',
  'Analise o tom do canal e sugira 5 ideias.',
  'Escreva um roteiro curto com gancho nos 3 primeiros segundos.',
]

function parseJson(value, fallback = {}) {
  if (!value) return fallback
  if (typeof value === 'object') return value
  try { return JSON.parse(value) } catch { return fallback }
}

function dayLabel(iso) {
  if (!iso) return 'Hoje'
  const date = new Date(iso)
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diff = Math.round((start - target) / 86400000)
  if (diff <= 0) return 'Hoje'
  if (diff === 1) return 'Ontem'
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
}

function TeamMascot({ agent, size = 26, index = 0 }) {
  const avatar = agent.avatars?.find(item => item.isSelected)
  if (avatar?.imageUrl) {
    return <img className="agw-avatar-img" src={avatar.imageUrl} alt="" loading="lazy" />
  }
  return (
    <AgentMascot
      role={agent.role}
      seed={agent.id}
      config={parseMascotConfig(agent.mascotConfig)}
      size={size}
      delay={(index % 7) * 0.37}
      title={agent.name}
    />
  )
}

export function AgentWorkspace({ notify = () => {} }) {
  const [mode, setMode] = useState('orchestrator')
  const [agents, setAgents] = useState([])
  const [channels, setChannels] = useState([])
  const [skills, setSkills] = useState([])
  const [teamSearch, setTeamSearch] = useState('')
  const [teamLoading, setTeamLoading] = useState(true)
  const [teamError, setTeamError] = useState('')

  const [activeChannelId, setActiveChannelId] = useState('')
  const [selectedSkills, setSelectedSkills] = useState([])

  const [session, setSession] = useState(null)
  const [sessions, setSessions] = useState([])
  const [agent, setAgent] = useState(null)
  const [conversation, setConversation] = useState(null)
  const [conversations, setConversations] = useState([])

  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')

  const [historyOpen, setHistoryOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const [agentFormOpen, setAgentFormOpen] = useState(false)
  const [editingAgent, setEditingAgent] = useState(null)
  const [deletingAgent, setDeletingAgent] = useState(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [deletingChat, setDeletingChat] = useState(null)
  const [busy, setBusy] = useState(false)

  // Conexão de IA (FreeLLM)
  const [connectionOpen, setConnectionOpen] = useState(false)
  const [connection, setConnection] = useState(null)
  const [connectionLoading, setConnectionLoading] = useState(false)
  const [connectionModel, setConnectionModel] = useState('auto')
  const [connectionTest, setConnectionTest] = useState(null)
  const [connectionBusy, setConnectionBusy] = useState('')

  const threadRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`
  }, [input])

  const messages = mode === 'orchestrator'
    ? (session?.messages || [])
    : (conversation?.messages || [])
  const tasks = mode === 'orchestrator' ? (session?.tasks || []) : []
  const videoUrl = mode === 'orchestrator' ? session?.videoProject?.resultVideoUrl : null
  const activeChannel = channels.find(channel => channel.id === activeChannelId) || session?.channel || null

  useEffect(() => {
    const query = readQuery()
    if (query.get('channelId')) setActiveChannelId(query.get('channelId'))
    if (query.get('edit')) {
      apiGet(`/api/agents/${query.get('edit')}`)
        .then(found => { setEditingAgent(found); setAgentFormOpen(true) })
        .catch(() => {})
    }
  }, [])

  const loadTeam = async () => {
    setTeamLoading(true)
    setTeamError('')
    try {
      const data = await apiGet('/api/agents?limit=100&sort=lastActivityAt&order=desc')
      const list = Array.isArray(data) ? data : (data?.items || [])
      setAgents(list)
      return list
    } catch (err) {
      setTeamError(formatError(err))
      return []
    } finally {
      setTeamLoading(false)
    }
  }

  useEffect(() => {
    let alive = true
    Promise.all([
      loadTeam(),
      apiGet('/api/channels').catch(() => []),
      apiGet('/api/automation/skills').catch(() => []),
    ]).then(async ([list, channelList, skillList]) => {
      if (!alive) return
      const safeChannels = Array.isArray(channelList) ? channelList : []
      setChannels(safeChannels)
      setSkills(Array.isArray(skillList) ? skillList : [])
      if (!activeChannelId && safeChannels[0]) setActiveChannelId(safeChannels[0].id)
      if (list[0] && !agent) setAgent(list[0])
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let alive = true
    apiGet('/api/automation/sessions')
      .then(list => {
        if (!alive) return
        const safe = Array.isArray(list) ? list : []
        setSessions(safe)
        if (safe[0]) apiGet(`/api/automation/sessions/${safe[0].id}`).then(detail => {
          if (!alive || !detail) return
          setSession(current => current || detail)
          const context = parseJson(detail.context, {})
          if (Array.isArray(context.skillIds)) setSelectedSkills(context.skillIds)
          if (detail.channelId) setActiveChannelId(current => current || detail.channelId)
        }).catch(() => {})
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (mode !== 'agent' || !agent) return
    let alive = true
    apiGet(`/api/agents/${agent.id}/conversations`)
      .then(async list => {
        if (!alive) return
        const safe = Array.isArray(list) ? list : []
        setConversations(safe)
        const first = safe[0]
        if (!first) { setConversation(null); return }
        const detail = await apiGet(`/api/conversations/${first.id}`).catch(() => null)
        if (alive) setConversation(detail)
      })
      .catch(() => { if (alive) setConversations([]) })
    return () => { alive = false }
  }, [mode, agent])

  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight
  }, [messages.length, sending])

  useEffect(() => {
    if (!sending) { setElapsed(0); return }
    const timer = setInterval(() => setElapsed(value => value + 1), 1000)
    return () => clearInterval(timer)
  }, [sending])

  const filteredAgents = useMemo(() => {
    const needle = teamSearch.trim().toLowerCase()
    if (!needle) return agents
    return agents.filter(item => `${item.name} ${item.role || ''} ${item.description || ''}`.toLowerCase().includes(needle))
  }, [agents, teamSearch])

  const openAgent = async (item) => {
    setMode('agent')
    setAgent(item)
    setConversation(null)
    setError('')
  }

  const openOrchestrator = () => {
    setMode('orchestrator')
    setError('')
  }

  const selectSession = async (id) => {
    setHistoryOpen(false)
    try {
      const detail = await apiGet(`/api/automation/sessions/${id}`)
      setSession(detail)
      const context = parseJson(detail.context, {})
      setSelectedSkills(Array.isArray(context.skillIds) ? context.skillIds : [])
      if (detail.channelId) setActiveChannelId(detail.channelId)
    } catch (err) {
      notify('Não foi possível abrir a conversa', formatError(err), 'warn')
    }
  }

  const selectConversation = async (id) => {
    setHistoryOpen(false)
    try { setConversation(await apiGet(`/api/conversations/${id}`)) }
    catch (err) { notify('Não foi possível abrir a conversa', formatError(err), 'warn') }
  }

  const clearChat = async ({ confirm = false } = {}) => {
    if (confirm) setConfirmClear(false)
    try {
      if (mode === 'orchestrator') {
        if (session) {
          await apiDelete(`/api/automation/sessions/${session.id}`)
          setSessions(list => list.filter(item => item.id !== session.id))
        }
        setSession(null)
      } else {
        if (conversation) {
          await apiDelete(`/api/conversations/${conversation.id}`)
          setConversations(list => list.filter(item => item.id !== conversation.id))
          bumpAgentConversations(agent?.id, -1)
        }
        setConversation(null)
      }
      notify('Conversa apagada', 'O histórico desta conversa foi removido.')
    } catch (err) {
      notify('Não foi possível apagar', formatError(err), 'warn')
    }
  }

  const deleteChat = async () => {
    if (!deletingChat) return
    setBusy(true)
    try {
      if (deletingChat.kind === 'session') {
        await apiDelete(`/api/automation/sessions/${deletingChat.id}`)
        setSessions(list => list.filter(item => item.id !== deletingChat.id))
        if (session?.id === deletingChat.id) setSession(null)
      } else {
        await apiDelete(`/api/conversations/${deletingChat.id}`)
        setConversations(list => list.filter(item => item.id !== deletingChat.id))
        if (conversation?.id === deletingChat.id) setConversation(null)
        bumpAgentConversations(agent?.id, -1)
      }
      notify('Conversa apagada')
      setDeletingChat(null)
    } catch (err) {
      notify('Não foi possível apagar', formatError(err), 'warn')
    } finally {
      setBusy(false)
    }
  }

  const ensureSession = async (message = '') => {
    if (session) return session
    if (!activeChannelId) throw new Error('Selecione um canal em Instruções antes de pedir um vídeo.')
    const created = await apiPost('/api/automation/sessions', {
      channelId: activeChannelId,
      title: message.trim().slice(0, 60) || 'Conversa com o orquestrador',
    })
    setSessions(list => [{ ...created, _count: { messages: 0, tasks: 0 } }, ...list])
    setSession({ ...created, messages: [], tasks: [] })
    return created
  }

  /* Mantém o contador de conversas da equipe coerente sem refazer a busca. */
  const bumpAgentConversations = (agentId, delta) => {
    if (!agentId || !delta) return
    setAgents(list => list.map(item => (item.id === agentId
      ? { ...item, _count: { conversations: Math.max(0, (item._count?.conversations || 0) + delta) } }
      : item)))
  }

  const send = async (event) => {
    event?.preventDefault?.()
    const message = input.trim()
    if (!message || sending) return

    if (/^\/clear$/i.test(message)) {
      setInput('')
      await clearChat()
      return
    }

    setInput('')
    setError('')
    setSending(true)

    try {
      if (mode === 'orchestrator') {
        const active = await ensureSession(message)
        const updated = await apiPost(`/api/automation/sessions/${active.id}/messages`, {
          message,
          skillIds: selectedSkills,
        })
        setSession(updated)
        setSessions(list => {
          const rest = list.filter(item => item.id !== updated.id)
          return [{
            ...updated,
            _count: {
              messages: updated._count?.messages ?? updated.messages?.length ?? 0,
              tasks: updated._count?.tasks ?? updated.tasks?.length ?? 0,
            },
          }, ...rest]
        })
      } else {
        if (!agent) throw new Error('Escolha um agente na equipe.')
        let active = conversation
        if (!active) {
          active = await apiPost(`/api/agents/${agent.id}/conversations`, {
            title: message.slice(0, 60),
          })
          setConversation(active)
          bumpAgentConversations(agent.id, 1)
        }
        setConversation(current => ({
          ...(current || active),
          messages: [...((current || active).messages || []), { id: `local-${Date.now()}`, role: 'user', content: message, createdAt: new Date().toISOString() }],
        }))
        await apiPost(`/api/conversations/${active.id}/messages`, { content: message })
        const fresh = await apiGet(`/api/conversations/${active.id}`)
        setConversation(fresh)
        const list = await apiGet(`/api/agents/${agent.id}/conversations`).catch(() => conversations)
        setConversations(Array.isArray(list) ? list : conversations)
      }
    } catch (err) {
      setError(formatError(err))
      if (mode === 'orchestrator' && session) {
        apiGet(`/api/automation/sessions/${session.id}`).then(setSession).catch(() => {})
      }
    } finally {
      setSending(false)
    }
  }

  const onComposerKey = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send(event)
    }
  }

  const installPackage = async (channelId) => {
    try {
      const result = await apiPost('/api/agents/packages', { channelId, package: 'standard' })
      await loadTeam()
      notify('Pacote padrão instalado', `${result.created?.length || 0} agente(s) criado(s).`, 'ok')
    } catch (err) {
      notify('Não foi possível instalar o pacote', formatError(err), 'warn')
    }
  }

  const autoDesign = async () => {
    try {
      const result = await apiPost('/api/agents/mascots/auto', { salt: Date.now() })
      await loadTeam()
      notify('Design automático aplicado', `${result.updated} agente(s) atualizado(s).`)
    } catch (err) {
      notify('Não foi possível aplicar o design', formatError(err), 'warn')
    }
  }

  const loadConnectionSummary = async () => {
    try {
      const data = await apiGet('/api/agents/connection')
      setConnection(data)
      if (data?.model) setConnectionModel(data.model)
    } catch {
      setConnection(null)
    }
  }

  useEffect(() => { loadConnectionSummary() }, [])

  const openConnection = async () => {
    setConnectionOpen(true)
    setConnectionTest(null)
    setConnectionLoading(true)
    try {
      const data = await apiGet('/api/agents/connection?models=1')
      setConnection(data)
      if (data?.model) setConnectionModel(data.model)
    } catch (err) {
      setConnection({ configured: false, provider: 'mock', models: [], error: formatError(err) })
    } finally {
      setConnectionLoading(false)
    }
  }

  const testConnection = async () => {
    setConnectionBusy('test')
    setConnectionTest(null)
    try {
      const result = await apiPost('/api/agents/connection', { action: 'test', model: connectionModel })
      setConnectionTest(result)
      if (result.ok) {
        setConnection(current => current ? { ...current, online: true, configured: true } : current)
      }
    } catch (err) {
      setConnectionTest({ ok: false, message: formatError(err) })
    } finally {
      setConnectionBusy('')
    }
  }

  const applyConnectionModel = async () => {
    setConnectionBusy('apply')
    try {
      const result = await apiPost('/api/agents/connection', { action: 'apply', model: connectionModel })
      await loadTeam()
      setConnection(current => current ? { ...current, model: connectionModel, online: true, configured: true } : current)
      notify('Modelo aplicado', `${result.applied} agente(s) agora usam ${result.model}.`, 'ok')
    } catch (err) {
      notify('Não foi possível aplicar o modelo', formatError(err), 'warn')
    } finally {
      setConnectionBusy('')
    }
  }

  const removeAgent = async () => {
    if (!deletingAgent) return
    setBusy(true)
    try {
      await apiDelete(`/api/agents/${deletingAgent.id}`)
      setAgents(list => list.filter(item => item.id !== deletingAgent.id))
      if (agent?.id === deletingAgent.id) { setAgent(null); setMode('orchestrator') }
      notify('Agente excluído', deletingAgent.name)
      setDeletingAgent(null)
    } catch (err) {
      notify('Não foi possível excluir', formatError(err), 'warn')
    } finally {
      setBusy(false)
    }
  }

  const onAgentSaved = (saved) => {
    setAgents(list => {
      const exists = list.some(item => item.id === saved.id)
      return exists ? list.map(item => (item.id === saved.id ? { ...item, ...saved } : item)) : [saved, ...list]
    })
    if (agent?.id === saved.id) setAgent(current => ({ ...current, ...saved }))
  }

  const historyItems = mode === 'orchestrator'
    ? sessions.map(item => ({
        id: item.id,
        title: item.title || 'Conversa',
        meta: `${item._count?.messages ?? 0} mensagens · ${relativeTime(item.updatedAt)}`,
        kind: 'session',
      }))
    : conversations.map(item => ({
        id: item.id,
        title: item.title || 'Conversa',
        meta: `${item._count?.messages ?? 0} mensagens · ${relativeTime(item.updatedAt)}`,
        kind: 'conversation',
      }))

  const channelOptions = channels.map(channel => ({ id: channel.id, label: channel.name }))
  const packageItems = channelOptions.length
    ? channelOptions.map(channel => ({ id: channel.id, label: channel.label, hint: 'Instalar pacote padrão', onSelect: () => installPackage(channel.id) }))
    : [{ id: 'empty', label: 'Nenhum canal cadastrado', disabled: true }]

  const composerDisabled = sending || (!input.trim())
  const counterpart = mode === 'orchestrator' ? 'Orquestrador' : (agent?.name || 'Agente')

  return (
    <div className="agw">
      <PageHeader
        title="Agentes"
        subtitle="Um painel único. O Orquestrador comanda a equipe e acompanha cada etapa — ou fale direto com um agente pela equipe ao lado."
        actions={(
          <div className="agw-head-actions">
            <button
              className="btn agw-connection-btn"
              type="button"
              onClick={openConnection}
              title={connection?.configured
                ? `IA conectada no servidor (${connection.provider === 'freellm api' ? 'FreeLLM' : connection.provider})`
                : 'Conectar a API de IA (FreeLLM)'}
            >
              <span className={`agw-dot ${connection?.configured ? 'is-on' : 'is-off'}`} aria-hidden="true" />
              <I.zap /> {connection?.configured ? 'FreeLLM' : 'Conectar IA'}
            </button>
            <PopMenu showLabel label="Pacote padrão" ariaLabel="Instalar pacote padrão" icon={I.layers} items={packageItems} />
            <button className="btn" type="button" onClick={autoDesign} disabled={!agents.length}><I.sparkles /> Design automático</button>
            <button className="btn btn-primary" type="button" onClick={() => { setEditingAgent(null); setAgentFormOpen(true) }}><I.plus /> Novo agente</button>
          </div>
        )}
      />

      <div className="agw-grid">
        <section className="agw-chat" aria-label={`Conversa com ${counterpart}`}>
          <header className="agw-chat-head">
            <div className="agw-identity">
              <span className="agw-badge-avatar" aria-hidden="true">
                {mode === 'orchestrator'
                  ? <AgentMascot role="lider" seed="orquestrador-staghorn" config={{ shape: 'round', hat: 'crown' }} size={36} delay={0.2} title="" />
                  : <TeamMascot agent={agent} size={36} />}
              </span>
              <div className="agw-identity-id">
                <b>{counterpart}</b>
                <span>
                  {mode === 'orchestrator' ? 'Chefe da equipe' : roleLabel(agent?.role)}
                  <i className="agw-dot" aria-hidden="true" />
                  {mode === 'orchestrator'
                    ? (sending ? 'Trabalhando agora' : 'Ativo agora')
                    : (agent?.status === 'active' ? 'Ativo' : 'Pausado')}
                  <span className="agw-soft">· {activeChannel?.name || 'sem canal'}</span>
                </span>
              </div>
            </div>

            <div className="agw-chat-actions">
              <button className="btn" type="button" onClick={() => { setInput(''); setConversation(null); if (mode === 'orchestrator') setSession(null) }}>
                <I.plus /> Nova conversa
              </button>
              <button className="btn" type="button" onClick={() => setSettingsOpen(true)}><I.list /> Instruções</button>
              <div className="agw-history-wrap">
                <button
                  className="icon-btn"
                  type="button"
                  aria-label="Histórico de conversas"
                  aria-expanded={historyOpen}
                  onClick={() => setHistoryOpen(open => !open)}
                ><I.clock /></button>
                {historyOpen && (
                  <div className="agw-history" role="menu" aria-label="Histórico de conversas">
                    <div className="agw-history-head">
                      <b>Histórico</b>
                      <button className="icon-btn" type="button" onClick={() => setHistoryOpen(false)} aria-label="Fechar histórico"><I.x /></button>
                    </div>
                    {!historyItems.length && <p className="agw-soft">Nenhuma conversa salva ainda.</p>}
                    {historyItems.map(item => (
                      <div key={item.id} className="agw-history-row">
                        <button
                          type="button"
                          className={`agw-history-item ${(session?.id === item.id || conversation?.id === item.id) ? 'is-active' : ''}`}
                          onClick={() => item.kind === 'session' ? selectSession(item.id) : selectConversation(item.id)}
                        >
                          <b>{item.title}</b>
                          <span>{item.meta}</span>
                        </button>
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label={`Apagar ${item.title}`}
                          onClick={() => setDeletingChat(item)}
                        ><I.trash /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button
                className="icon-btn"
                type="button"
                aria-label="Apagar conversa"
                onClick={() => setConfirmClear(true)}
                disabled={!messages.length}
              ><I.trash /></button>
            </div>
          </header>

          <div className="agw-thread" ref={threadRef}>
            {error && <p className="agw-error" role="alert"><I.alertCircle />{error}</p>}

            {!messages.length && !sending && (
              <div className="agw-empty">
                <span className="agw-empty-icon">
                  {mode === 'orchestrator'
                    ? <AgentMascot role="lider" seed="orquestrador-staghorn" config={{ shape: 'round', hat: 'crown' }} size={46} delay={0.2} title="" />
                    : <TeamMascot agent={agent} size={46} />}
                </span>
                <b>Comece uma conversa</b>
                <p>
                  {mode === 'orchestrator'
                    ? 'Descreva o vídeo ou a tarefa. O Orquestrador distribui para a equipe e acompanha cada etapa.'
                    : `Fale direto com ${agent?.name || 'o agente'}. O histórico fica salvo.`}
                </p>
                <div className="agw-suggestions">
                  {SUGGESTIONS.map(suggestion => (
                    <button key={suggestion} type="button" className="btn" onClick={() => setInput(suggestion)}>{suggestion}</button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => {
              const isUser = message.role === 'user'
              const isSystem = message.role === 'system'
              const previous = messages[index - 1]
              const showDay = !previous || dayLabel(previous.createdAt) !== dayLabel(message.createdAt)
              if (isSystem) {
                return (
                  <div key={message.id}>
                    {showDay && <div className="agw-day">{dayLabel(message.createdAt)}</div>}
                    <div className="agw-system"><I.alertCircle />{message.content}</div>
                  </div>
                )
              }
              return (
                <div key={message.id}>
                  {showDay && <div className="agw-day">{dayLabel(message.createdAt)}</div>}
                  <div className={`agw-msg ${isUser ? 'is-user' : ''}`}>
                    <span className="agw-avatar" aria-hidden="true">
                      {isUser ? 'VC' : (mode === 'orchestrator' ? 'OR' : (agent?.name || 'IA').slice(0, 2).toUpperCase())}
                    </span>
                    <div className="agw-msg-body">
                      <div className="agw-bubble">{message.content}</div>
                      <div className="agw-meta">
                        <span>{isUser ? 'Você' : (message.agentName || counterpart)}</span>
                        <i aria-hidden="true">·</i>
                        <span>{relativeTime(message.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}

            {sending && (
              <div className="agw-msg">
                <span className="agw-avatar" aria-hidden="true">{mode === 'orchestrator' ? 'OR' : (agent?.name || 'IA').slice(0, 2).toUpperCase()}</span>
                <div className="agw-msg-body">
                  <div className="agw-bubble is-typing" aria-label="Trabalhando">
                    <i /><i /><i />
                    {mode === 'orchestrator' && <span className="agw-soft"> {elapsed}s</span>}
                  </div>
                </div>
              </div>
            )}

            {mode === 'orchestrator' && tasks.length > 0 && (
              <div className="agw-delegation" aria-label="Delegação em andamento">
                <div className="agw-delegation-head">
                  <b><I.gitBranch /> Delegação em andamento</b>
                  <span>{tasks.filter(task => task.status === 'approved').length} de {tasks.length} ativos</span>
                </div>
                {tasks.map(task => {
                  const meta = TASK_META[task.type] || { label: task.title, icon: I.cpu }
                  const tone = TASK_TONE[task.status] || TASK_TONE.pending
                  const Icon = meta.icon
                  return (
                    <div key={task.id} className="agw-task">
                      <span className="agw-task-icon"><Icon /></span>
                      <div className="agw-task-body">
                        <b>{meta.label}</b>
                        <span>{task.output || task.error || 'Aguardando…'}</span>
                      </div>
                      <span className={`badge ${tone.tone}`}>{tone.label}</span>
                    </div>
                  )
                })}
                {videoUrl && (
                  <a className="agw-video" href={videoUrl} target="_blank" rel="noreferrer"><I.film /> Ver vídeo gerado</a>
                )}
              </div>
            )}
          </div>

          <form className="agw-composer" onSubmit={send}>
            <div className="agw-composer-box">
              <textarea
                className="agw-input"
                ref={inputRef}
                value={input}
                onChange={event => setInput(event.target.value)}
                onKeyDown={onComposerKey}
                placeholder={mode === 'orchestrator' ? 'Fale com o Orquestrador… delegue tarefas' : `Escreva para ${agent?.name || 'o agente'}…`}
                aria-label="Mensagem"
                rows={1}
                maxLength={mode === 'orchestrator' ? 4000 : 12000}
              />
              <button type="submit" className="btn btn-primary agw-send" disabled={composerDisabled}>
                {sending ? <span className="spin" /> : <I.send />} {sending ? 'Enviando' : 'Enviar'}
              </button>
            </div>
            <div className="agw-composer-hint">
              <span>Enter envia · Shift + Enter quebra linha · <b>/clear</b> limpa a conversa</span>
              <span>{input.length}/{mode === 'orchestrator' ? '4.000' : '12.000'}</span>
            </div>
          </form>
        </section>

        <aside className="agw-team" aria-label="Equipe">
          <header className="agw-team-head">
            <div><b>Equipe</b><span className="agw-soft">{agents.length} agentes</span></div>
            <button
              className="icon-btn"
              type="button"
              aria-label="Personalizar equipe"
              title="Personalizar equipe"
              onClick={() => setTeamOpen(true)}
            ><I.settings /></button>
          </header>

          <label className="agw-search">
            <I.search />
            <input
              value={teamSearch}
              onChange={event => setTeamSearch(event.target.value)}
              placeholder="Buscar agente…"
              aria-label="Buscar agente na equipe"
            />
          </label>

          <div className="agw-team-label">Orquestrador</div>
          <button
            type="button"
            className={`agw-hero ${mode === 'orchestrator' ? 'is-active' : ''}`}
            onClick={openOrchestrator}
            aria-pressed={mode === 'orchestrator'}
          >
            <span className="agw-hero-stage" aria-hidden="true">
              <AgentMascot
                role="lider"
                seed="orquestrador-staghorn"
                config={{ shape: 'round', hat: 'crown' }}
                size={58}
                delay={0.2}
                title=""
              />
            </span>
            <span className="agw-hero-id">
              <b>Orquestrador <span className="badge lime">Chefe</span></b>
              <span>Coordena a equipe e responde por você</span>
              <span className="agw-hero-state"><i className="agw-dot is-on" aria-hidden="true" />Ativo agora</span>
            </span>
          </button>

          <div className="agw-team-label">Agentes · clique para falar direto</div>
          <div className="agw-team-list agw-team-grid">
            {teamLoading && <div className="agw-team-empty">Carregando equipe…</div>}
            {!teamLoading && teamError && (
              <div className="agw-team-empty">
                {teamError}
                <button type="button" className="btn" onClick={loadTeam}>Tentar de novo</button>
              </div>
            )}
            {!teamLoading && !teamError && filteredAgents.length === 0 && (
              <div className="agw-team-empty">
                {agents.length ? 'Nenhum agente com esse nome.' : 'Sua equipe está vazia.'}
                <button type="button" className="btn" onClick={() => { setEditingAgent(null); setAgentFormOpen(true) }}><I.plus /> Criar agente</button>
              </div>
            )}
            {filteredAgents.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={`agw-tile ${mode === 'agent' && agent?.id === item.id ? 'is-active' : ''}`}
                onClick={() => openAgent(item)}
                title={item.description || item.name}
                aria-pressed={mode === 'agent' && agent?.id === item.id}
              >
                <span className="agw-tile-stage" aria-hidden="true">
                  <TeamMascot agent={item} size={68} index={index} />
                </span>
                <span className="agw-tile-id">
                  <b>{item.name}</b>
                  <span>{roleLabel(item.role)}</span>
                </span>
                <span className="agw-tile-meta">
                  <span>{item._count?.conversations ?? 0} conversa{(item._count?.conversations ?? 0) === 1 ? '' : 's'}</span>
                  <i className={`agw-dot ${item.status === 'active' ? 'is-on' : 'is-off'}`} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>

          <div className="agw-team-foot">
            <p><I.helpCircle /> O Orquestrador pode acionar qualquer agente da equipe. Abaixo, uma conversa direta também é possível.</p>
            <button className="btn" type="button" onClick={() => setTeamOpen(true)}><I.edit /> Personalizar equipe</button>
          </div>
        </aside>
      </div>

      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={mode === 'orchestrator' ? 'Instruções do Orquestrador' : `Instruções de ${agent?.name || 'agente'}`}
        subtitle={mode === 'orchestrator'
          ? 'Canal de produção e skills que orientam o roteiro.'
          : 'Instruções permanentes aplicadas em todas as conversas.'}
      >
        {mode === 'orchestrator' ? (
          <div className="agw-settings">
            <div className="field">
              <label htmlFor="agw-channel">Canal de produção</label>
              <select
                id="agw-channel"
                className="input"
                value={activeChannelId}
                onChange={event => {
                  setActiveChannelId(event.target.value)
                  if (session && session.channelId !== event.target.value) setSession(null)
                }}
              >
                <option value="">Selecione um canal</option>
                {channelOptions.map(channel => <option key={channel.id} value={channel.id}>{channel.label}</option>)}
              </select>
            </div>
            <div className="field">
              <span className="agw-field-label">Skills do roteiro</span>
              <div className="agw-skills">
                {skills.map(skill => {
                  const active = selectedSkills.includes(skill.id)
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      className={`badge ${active ? 'lime' : ''}`}
                      aria-pressed={active}
                      title={`${skill.description}\nIdeal para: ${skill.bestFor}`}
                      onClick={() => setSelectedSkills(list => active ? list.filter(id => id !== skill.id) : [...list, skill.id])}
                    >
                      {skill.name}
                    </button>
                  )
                })}
              </div>
              <p className="agw-soft">{selectedSkills.length ? 'Aplicadas no próximo vídeo.' : 'Nenhuma — roteiro padrão.'}</p>
            </div>
            <p className="agw-soft">Comandos: <b>/clear</b> apaga a conversa atual.</p>
          </div>
        ) : (
          <div className="chat-context-list">
            {[
              ['Nome', agent?.name], ['Função', agent?.role], ['Descrição', agent?.description],
              ['Objetivo', agent?.objective], ['Tom de voz', agent?.tone], ['Idioma', agent?.language],
              ['Instruções', agent?.instructions], ['Regras', agent?.rules], ['Formato', agent?.responseFormat],
            ].map(([label, value]) => (
              <div key={label}><span>{label}</span><b>{value || '—'}</b></div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={connectionOpen}
        onClose={() => setConnectionOpen(false)}
        title="Conexão de IA"
        subtitle="A sua API FreeLLM alimenta o Orquestrador e todos os agentes. A chave fica apenas no servidor."
        footer={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConnectionOpen(false)}>Fechar</button>
            <button
              type="button"
              className="btn"
              onClick={testConnection}
              disabled={connectionBusy === 'test' || !connection?.configured}
            >
              {connectionBusy === 'test' ? <span className="spin" /> : <I.activity />} Testar conexão
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={applyConnectionModel}
              disabled={connectionBusy === 'apply' || !connection?.configured || !connectionModel}
            >
              {connectionBusy === 'apply' ? <span className="spin" /> : <I.checkCircle />} Aplicar aos agentes
            </button>
          </>
        )}
      >
        {connectionLoading && <p className="agw-soft">Verificando a conexão com o servidor…</p>}
        {!connectionLoading && connection && (
          <div className="agw-settings">
            <div className="chat-context-list">
              <div>
                <span>Status</span>
                <b>
                  {!connection.configured
                    ? 'Sem chave configurada'
                    : connection.online === false
                      ? 'Chave configurada, servidor não respondeu'
                      : 'Conectado'}
                </b>
              </div>
              <div>
                <span>Provedor</span>
                <b>{connection.provider === 'freellm api' ? 'FreeLLM' : (connection.provider === 'anthropic' ? 'Anthropic' : 'Demonstração')}</b>
              </div>
              {connection.url && <div><span>Endpoint</span><b>{connection.url}</b></div>}
              <div><span>Modelo padrão</span><b>{connection.model || 'auto'}</b></div>
            </div>

            {connection.provider === 'freellm api' && connection.models?.length > 0 && (
              <SelectField
                label="Modelo FreeLLM"
                value={connectionModel}
                onChange={event => setConnectionModel(event.target.value)}
                options={connection.models.map(model => ({
                  id: model.id,
                  label: model.name && model.name !== model.id ? `${model.name} · ${model.id}` : model.id,
                }))}
                hint="Escolha o modelo e clique em “Aplicar aos agentes” para usar em toda a equipe."
              />
            )}

            {connection.provider !== 'freellm api' && (
              <InfoNote tone="warn" icon={I.key}>
                Configure <b>FREELLM_API_KEY</b> (e, se necessário, <b>FREELLM_API_URL</b>) no .env.local ou no painel da Vercel e reinicie o servidor.
              </InfoNote>
            )}

            {connection.error && <InfoNote tone="warn" icon={I.alertCircle}>{connection.error}</InfoNote>}

            {connectionTest && (
              <InfoNote tone={connectionTest.ok ? 'good' : 'warn'} icon={connectionTest.ok ? I.checkCircle : I.alertCircle}>
                {connectionTest.message}
                {connectionTest.latencyMs != null ? ` · ${connectionTest.latencyMs} ms` : ''}
              </InfoNote>
            )}

            <p className="agw-soft">
              O Orquestrador e as conversas diretas com agentes usam esta conexão. A chave nunca é enviada ao navegador.
            </p>
          </div>
        )}
      </Modal>

      <Modal open={teamOpen} onClose={() => setTeamOpen(false)} title="Personalizar equipe" subtitle="Edite, pause ou exclua agentes. As conversas ficam salvas no histórico.">
        <div className="agw-team-edit">
          {agents.map((item, index) => (
            <div key={item.id} className="agw-team-edit-row">
              <span className="agw-team-avatar"><TeamMascot agent={item} index={index} /></span>
              <div className="agw-team-id">
                <b>{item.name}</b>
                <span>{roleLabel(item.role)} · {item.status === 'active' ? 'ativo' : 'pausado'}</span>
              </div>
              <button className="btn" type="button" onClick={() => { setEditingAgent(item); setAgentFormOpen(true) }}><I.edit /> Editar</button>
              <button className="icon-btn" type="button" aria-label={`Excluir ${item.name}`} onClick={() => setDeletingAgent(item)}><I.trash /></button>
            </div>
          ))}
          {!agents.length && <EmptyState icon={I.bot} title="Equipe vazia" description="Crie o primeiro agente para começar." />}
        </div>
        <div className="agw-team-edit-foot">
          <button className="btn btn-primary" type="button" onClick={() => { setEditingAgent(null); setAgentFormOpen(true) }}><I.plus /> Novo agente</button>
        </div>
      </Modal>

      <AgentForm
        open={agentFormOpen}
        agent={editingAgent}
        channels={channels}
        notify={notify}
        onClose={() => setAgentFormOpen(false)}
        onSaved={onAgentSaved}
      />

      <ConfirmDialog
        open={confirmClear}
        title="Apagar esta conversa?"
        message="As mensagens serão removidas e não podem ser recuperadas."
        confirmLabel="Apagar conversa"
        danger
        onConfirm={() => clearChat({ confirm: true })}
        onCancel={() => setConfirmClear(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingChat)}
        title="Apagar conversa do histórico?"
        message={deletingChat ? `“${deletingChat.title}” será removida definitivamente.` : ''}
        confirmLabel="Apagar"
        danger
        busy={busy}
        onConfirm={deleteChat}
        onCancel={() => setDeletingChat(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingAgent)}
        title="Excluir agente?"
        message={deletingAgent ? `${deletingAgent.name} e suas conversas serão removidos.` : ''}
        confirmLabel="Excluir agente"
        danger
        busy={busy}
        onConfirm={removeAgent}
        onCancel={() => setDeletingAgent(null)}
      />
    </div>
  )
}
