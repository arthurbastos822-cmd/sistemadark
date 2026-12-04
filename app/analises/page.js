'use client'
import { useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { AnalyticsDashboard } from '@/components/analytics/AnalyticsDashboard'

export default function AnalisesPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <AnalyticsDashboard notify={notify} />
    </Shell>
  )
}
