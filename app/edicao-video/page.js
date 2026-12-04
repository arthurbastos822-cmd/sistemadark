'use client'
import { useState, Suspense } from 'react'
import dynamic from 'next/dynamic'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'

const VideoEditor = dynamic(() => import('@/components/editor/VideoEditor').then(mod => mod.VideoEditor), {
  ssr: false,
  loading: () => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '400px', gap: '16px', padding: '24px' }}>
      <div className="spin" style={{ width: 32, height: 32 }} />
      <span style={{ color: 'var(--op-text-3)', fontSize: '14px' }}>Carregando editor de vídeo…</span>
    </div>
  ),
})

export default function EdicaoVideoPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <Suspense fallback={
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '400px', gap: '16px', padding: '24px' }}>
          <div className="spin" style={{ width: 32, height: 32 }} />
          <span style={{ color: 'var(--op-text-3)', fontSize: '14px' }}>Carregando editor de vídeo…</span>
        </div>
      }>
        <VideoEditor notify={notify} />
      </Suspense>
    </Shell>
  )
}
