'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { I } from '@/components/Icons'
import {
  Avatar, StatusBadge, ConnectionIndicator, InfoNote, ErrorState, Skeleton,
  Modal, ConfirmDialog,
} from '@/components/system'
import { apiGet, apiPost, apiPatch, apiDelete, formatError } from '@/lib/client'
import { relativeTime } from '@/lib/format'

function inline(text) {
  const nodes = []
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|`[^`]+`)/g
  let last = 0
  let match
  let key = 0
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('**')) nodes.push(<b key={key++}>{token.slice(2, -2)}</b>)
    else if (token.startsWith('`')) nodes.push(<code key={key++}>{token.slice(1, -1)}</code>)
    else nodes.push(<em key={key++}>{token.slice(1, -1)}</em>)
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

function MessageText({ content }) {
  return (
    <>
      {String(content || '').split('\n').map((line, index) => (
        <span key={index}>{inline(line)}{index < String(content).split('\n').length - 1 ? <br /> : null}</span>
      ))}
    </>
  )
}

const SUGGESTIONS = [
  'Sugira 5 ideias de vídeos para este canal.',
  'Escreva um roteiro curto de 45 segundos.',
  'Analise o tom e o estilo do canal.',
]

export function AgentChat({ agentId, notify = () => {} }) {
  const [agent, setAgent] = useState(null)
  const [conversations, setConversations] = useState([])
  const [activeId, setActiveId] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingConversation, setLoadingConversation] = useState(false)
  const [error, setError] = useState('')
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [instructionsOpen, setInstructionsOpen] = useState(false)
  const [deletingConversation, setDeletingConversation] = useState(null)
  const [busy, setBusy] = useState(false)
  const bodyRef = useRef(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    Promise.all([
      apiGet(`/api/agents/${agentId}`),
      apiGet(`/api/agents/${agentId}/conversations`),
    ]).then(([agentData, list]) => {
      if (!alive) return
      setAgent(agentData)
      const safe = Array.isArray(list) ? list : []
      setConversations(safe)
      if (safe[0]) setActiveId(safe[0].id)
      setLoading(false)
    }).catch(err => {
      if (alive) { setError(formatError(err)); setLoading(false); notify('Falha ao carregar agente', formatError(err), 'warn') }
    })
    return () => { alive = false }
  }, [agentId])

  useEffect(() => {
    if (!activeId) { setMessages([]); return }
    let alive = true
    setLoadingConversation(true)
    apiGet(`/api/conversations/${activeId}`)
      .then(data => { if (alive) { setMessages(Array.isArray(data.messages) ? data.messages : []); setLoadingConversation(false) } })
      .catch(err => { if (alive) { setError(formatError(err)); setLoadingConversation(false); notify('Falha ao carregar mensagens', formatError(err), 'warn') } })
    return () => { alive = false }
  }, [activeId])

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
  }, [messages, sending, loadingConversation])

  const startConversation = async () => {
    try {
      const conversation = await apiPost(`/api/agents/${agentId}/conversations`, { title: `Conversa com ${agent?.name || 'agente'}` })
      setConversations(current => [conversation, ...current])
      setActiveId(conversation.id)
      setMessages([])
      return conversation
    } catch (error) {
      notify('Não foi possível criar a conversa', formatError(error), 'warn')
      return null
    }
  }

  const send = async (event) => {
    event?.preventDefault?.()
    const content = input.trim()
    if (!content || sending) return
    let conversationId = activeId
    if (!conversationId) {
      const conversation = await startConversation()
      if (!conversation) return
      conversationId = conversation.id
    }
    setSending(true)
    setInput('')
    const optimistic = { id: `temp-${Date.now()}`, role: 'user', content, createdAt: new Date().toISOString(), pending: true }
    setMessages(current => [...current, optimistic])
    try {
      const result = await apiPost(`/api/conversations/${conversationId}/messages`, { content })
      setMessages(current => [
        ...current.filter(message => message.id !== optimistic.id),
        result.userMessage,
        result.assistantMessage,
      ])
      setConversations(current => current.map(item => (
        item.id === conversationId
          ? { ...item, updatedAt: new Date().toISOString(), title: item.title || content.slice(0, 60), _count: { messages: (item._count?.messages || 0) + 2 } }
          : item
      )).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)))
      if (result.mock) notify('Resposta em modo demonstração', 'Configure ANTHROPIC_API_KEY no servidor para respostas reais.', 'warn')
    } catch (error) {
      setMessages(current => current.filter(message => message.id !== optimistic.id))
      setInput(content)
      notify('Não foi possível enviar', formatError(error), 'warn')
    } finally {
      setSending(false)
    }
  }

  const removeConversation = async () => {
    if (!deletingConversation) return
    setBusy(true)
    try {
      await apiDelete(`/api/conversations/${deletingConversation.id}`)
      setConversations(current => current.filter(item => item.id !== deletingConversation.id))
      if (activeId === deletingConversation.id) {
        const next = conversations.find(item => item.id !== deletingConversation.id)
        setActiveId(next?.id || '')
      }
      notify('Conversa excluída', '')
      setDeletingConversation(null)
    } catch (error) {
      notify('Não foi possível excluir', formatError(error), 'warn')
    } finally {
      setBusy(false)
    }
  }

  const renameConversation = async conversation => {
    const title = typeof window !== 'undefined' ? window.prompt('Novo título da conversa', conversation.title || '') : null
    if (!title || !title.trim()) return
    try {
      const updated = await apiPatch(`/api/conversations/${conversation.id}`, { title: title.trim() })
      setConversations(current => current.map(item => (item.id === conversation.id ? { ...item, title: updated.title } : item)))
    } catch (error) {
      notify('Não foi possível renomear', formatError(error), 'warn')
    }
  }

  const onComposerKey = event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send()
    }
  }

  if (loading) {
    return (
      <div className="chat-shell">
        <div className="chat-panel"><div style={{ padding: 24 }}><Skeleton rows={8} /></div></div>
        <div className="chat-context"><div className="chat-context-card"><Skeleton rows={5} /></div></div>
      </div>
    )
  }

  if (error && !agent) {
    return <ErrorState message={error} onRetry={() => window.location.reload()} />
  }

  if (!agent) return null

  return (
    <>
      <div className="chat-shell">
        <section className="chat-panel" aria-label={`Conversa com ${agent.name}`}>
          <header className="chat-head">
            <Avatar name={agent.name} size="md" />
            <div className="chat-head-id">
              <h2>{agent.name}</h2>
              <p>
                <span>{agent.role || 'Agente de IA'}</span>
                {agent.channel && <span className="channel-agent-chip"><I.channel /> {agent.channel.name}</span>}
                <ConnectionIndicator connected={agent.connected} compact />
                <StatusBadge status={agent.status} />
              </p>
            </div>
            <div className="chat-head-actions">
              <button className="btn" onClick={startConversation}><I.plus /> Nova conversa</button>
              <button className="btn" onClick={() => setInstructionsOpen(true)}><I.list /> Instruções</button>
              {activeId && (
                <a className="btn" href={`/api/conversations/${activeId}/export`}><I.download /> Exportar</a>
              )}
              <Link className="btn" href={`/agentes?edit=${agent.id}`}><I.edit /> Editar</Link>
            </div>
          </header>

          <div className="chat-body" ref={bodyRef}>
            {loadingConversation && <Skeleton rows={5} />}
            {!loadingConversation && messages.length === 0 && (
              <div className="chat-empty">
                <span className="sys-empty-icon"><I.bot /></span>
                <strong>Comece uma conversa</strong>
                <p>As mensagens ficam salvas no banco. As instruções permanentes do agente são aplicadas em todas as respostas.</p>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
                  {SUGGESTIONS.map(suggestion => (
                    <button key={suggestion} type="button" className="btn" style={{ fontSize: 11.5 }} onClick={() => setInput(suggestion)}>{suggestion}</button>
                  ))}
                </div>
              </div>
            )}
            {!loadingConversation && messages.map(message => {
              const meta = message.meta ? (() => { try { return JSON.parse(message.meta) } catch { return null } })() : null
              const isUser = message.role === 'user'
              return (
                <div key={message.id} className={`chat-msg ${isUser ? 'is-user' : ''}`}>
                  <span className="chat-msg-avatar">{isUser ? 'VC' : (agent.name || 'IA').slice(0, 2).toUpperCase()}</span>
                  <div>
                    <div className="chat-bubble"><MessageText content={message.content} /></div>
                    <div className="chat-msg-meta">
                      <span>{isUser ? 'Você' : agent.name}</span>
                      <span>·</span>
                      <span>{message.pending ? 'enviando…' : relativeTime(message.createdAt)}</span>
                      {meta?.mock && <span className="badge amber">demonstração</span>}
                      {meta?.model && !meta.mock && <span>{meta.model}</span>}
                    </div>
                  </div>
                </div>
              )
            })}
            {sending && (
              <div className="chat-msg">
                <span className="chat-msg-avatar">{(agent.name || 'IA').slice(0, 2).toUpperCase()}</span>
                <div className="chat-typing" aria-label="Agente digitando"><i /><i /><i /></div>
              </div>
            )}
          </div>

          <form className="chat-composer" onSubmit={send}>
            <div className="chat-composer-box">
              <textarea
                value={input}
                onChange={event => setInput(event.target.value)}
                onKeyDown={onComposerKey}
                placeholder={`Escreva para ${agent.name}…`}
                aria-label="Mensagem"
                rows={1}
                maxLength={12000}
              />
              <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
                {sending ? <span className="spin" /> : <I.send />} Enviar
              </button>
            </div>
            <div className="chat-composer-hint">
              <span>Enter envia · Shift + Enter quebra linha</span>
              <span>{input.length}/12.000</span>
            </div>
          </form>
        </section>

        <aside className="chat-context">
          <div className="chat-context-card">
            <h3>Instruções persistentes</h3>
            <p>{agent.instructions || 'Nenhuma instrução cadastrada.'}</p>
            {agent.rules && <><h3 style={{ marginTop: 12 }}>Regras</h3><p>{agent.rules}</p></>}
            <div className="chat-context-list" style={{ marginTop: 12 }}>
              <div><span>Objetivo</span><b>{agent.objective || '—'}</b></div>
              <div><span>Tom</span><b>{agent.tone || '—'}</b></div>
              <div><span>Idioma</span><b>{agent.language || 'pt-BR'}</b></div>
              <div><span>Modelo</span><b>{agent.model === 'mock-local' ? 'Demonstração' : agent.model}</b></div>
              <div><span>Formato</span><b>{agent.responseFormat || '—'}</b></div>
              <div><span>Limite diário</span><b>{agent.rateLimit ? `${agent.rateLimit} msgs` : 'Sem limite'}</b></div>
            </div>
          </div>

          <div className="chat-context-card">
            <h3>Conversas salvas</h3>
            {conversations.length === 0 && <p>Nenhuma conversa ainda. Envie a primeira mensagem para criar o histórico.</p>}
            <div className="editor-project-list">
              {conversations.map(conversation => (
                <div key={conversation.id} style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="editor-project-item"
                    style={conversation.id === activeId ? { borderColor: 'rgba(255,255,255,.3)', background: 'rgba(255,255,255,.06)' } : undefined}
                    onClick={() => setActiveId(conversation.id)}
                  >
                    <I.send />
                    <span className="info">
                      <b>{conversation.title || 'Conversa'}</b>
                      <span>{conversation._count?.messages ?? 0} mensagens · {relativeTime(conversation.updatedAt)}</span>
                    </span>
                  </button>
                  <button type="button" className="icon-btn" aria-label="Renomear conversa" onClick={() => renameConversation(conversation)}><I.edit /></button>
                  <button type="button" className="icon-btn" aria-label="Excluir conversa" onClick={() => setDeletingConversation(conversation)}><I.trash /></button>
                </div>
              ))}
            </div>
          </div>

          <InfoNote tone={agent.connected ? 'good' : 'warn'} icon={I.shield}>
            {agent.connected
              ? 'API de IA conectada no servidor. A chave nunca é enviada ao navegador.'
              : 'Modo demonstração: as respostas são geradas localmente. Configure ANTHROPIC_API_KEY no servidor para usar o modelo real.'}
          </InfoNote>
        </aside>
      </div>

      <Modal open={instructionsOpen} onClose={() => setInstructionsOpen(false)} title="Instruções do agente" subtitle="Estas instruções são permanentes e aplicadas em todas as conversas.">
        <div className="chat-context-list" style={{ gap: 12 }}>
          {[
            ['Nome', agent.name],
            ['Função', agent.role],
            ['Descrição', agent.description],
            ['Objetivo', agent.objective],
            ['Personalidade', agent.personality],
            ['Tom de voz', agent.tone],
            ['Idioma', agent.language],
            ['Instruções principais', agent.instructions],
            ['Regras obrigatórias', agent.rules],
            ['Assuntos permitidos', agent.allowedTopics],
            ['Assuntos proibidos', agent.forbiddenTopics],
            ['Formato de resposta', agent.responseFormat],
            ['Notas', agent.notes],
          ].filter(([, value]) => value).map(([label, value]) => (
            <div key={label} style={{ display: 'block' }}>
              <span style={{ display: 'block', fontSize: 10, textTransform: 'uppercase', letterSpacing: '.06em', color: '#71717a', marginBottom: 3 }}>{label}</span>
              <b style={{ display: 'block', maxWidth: '100%', whiteSpace: 'pre-wrap', textAlign: 'left' }}>{value}</b>
            </div>
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingConversation)}
        title="Excluir conversa?"
        message="Todo o histórico desta conversa será removido permanentemente."
        confirmLabel="Excluir"
        danger
        busy={busy}
        onCancel={() => setDeletingConversation(null)}
        onConfirm={removeConversation}
      />
    </>
  )
}
