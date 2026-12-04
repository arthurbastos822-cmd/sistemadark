'use client'
import { useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { ChannelOverviewBoard } from '@/components/channels/ChannelOverviewBoard'

export default function CanaisVisaoGeralPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <ChannelOverviewBoard notify={notify} />
    </Shell>
  )
}
