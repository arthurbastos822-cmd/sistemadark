'use client'
import { useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { AgentWorkspace } from '@/components/agents/AgentWorkspace'

export default function AgentesPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <AgentWorkspace notify={notify} />
    </Shell>
  )
}
