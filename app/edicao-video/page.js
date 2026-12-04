'use client'
import { useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { VideoEditor } from '@/components/editor/VideoEditor'

export default function EdicaoVideoPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <VideoEditor notify={notify} />
    </Shell>
  )
}
