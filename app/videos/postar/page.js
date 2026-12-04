'use client'
import { useState } from 'react'
import { Shell } from '@/components/Shell'
import { ToastHost, useToast } from '@/components/UI'
import { PostVideoForm } from '@/components/videos/PostVideoForm'

export default function PostarVideoPage() {
  const [toasts, setToasts] = useState([])
  const notify = useToast(toasts, setToasts)
  return (
    <Shell notify={notify}>
      <ToastHost toasts={toasts} />
      <PostVideoForm notify={notify} />
    </Shell>
  )
}
