'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { I } from '@/components/Icons'
import { AgentChat } from '@/components/agents/AgentChat'

export default function AgenteChatPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  const params = useParams()
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id

  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <div className="sys-page-head" style={{ marginBottom: 14 }}>
        <div className="sys-page-head-main">
          <Link href="/agentes" className="sys-eyebrow" style={{ textDecoration: 'none' }}><I.chevronLeft /> Agentes de IA</Link>
          <h1>Conversa com agente</h1>
        </div>
      </div>
      {id ? <AgentChat agentId={id} notify={notify} /> : null}
    </Shell>
  )
}
