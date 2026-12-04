'use client'
import { useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { ScheduleBoard } from '@/components/videos/ScheduleBoard'

export default function AgendarVideoPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <ScheduleBoard notify={notify} />
    </Shell>
  )
}
