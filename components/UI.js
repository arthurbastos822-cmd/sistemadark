'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

export function ToastHost({ toasts }){
  return (
    <div className="toast-wrap" role="region" aria-live="polite" aria-label="Notificações">
      {toasts.map(t=>(
        <div key={t.id} className={`toast ${t.kind==='warn'?'warn':''}`} role="status" aria-live="polite">
          <span className="toast-mark" aria-hidden="true" />
          <div className="toast-copy">
            <b>{t.title}</b>{t.msg&&<span>{t.msg}</span>}
          </div>
        </div>
      ))}
    </div>
  )
}

export function Chart({ data, labels, title = 'Gráfico' }){
  if(!data || !data.length) return null
  const max = Math.max(...data, 1)
  const chartId = useRef(`chart-${Math.random().toString(36).slice(2)}`).current
  return (
    <div className="chart" role="img" aria-labelledby={`${chartId}-title`} aria-describedby={`${chartId}-desc`}>
      <div id={`${chartId}-title`} className="sr-only">{title}</div>
      <div id={`${chartId}-desc`} className="sr-only">
        {`Gráfico de barras com ${data.length} ${data.length === 1 ? 'ponto' : 'pontos'}. Valores: ${data.map((v,i)=> `${labels?.[i] || `Ponto ${i+1}`}: ${v}`).join(', ')}`}
      </div>
      <svg viewBox="0 0 60 130" preserveAspectRatio="none" style={{ position:'absolute', inset:0, width:'100%', height:'100%' }} aria-hidden="true">
        <line x1="4" y1="20" x2="56" y2="20" stroke="#242424" strokeWidth=".6" />
        <line x1="4" y1="40" x2="56" y2="40" stroke="#242424" strokeWidth=".6" />
        <line x1="4" y1="60" x2="56" y2="60" stroke="#242424" strokeWidth=".6" />
        <line x1="4" y1="80" x2="56" y2="80" stroke="#242424" strokeWidth=".6" />
        <line x1="4" y1="100" x2="56" y2="100" stroke="#242424" strokeWidth=".6" />
        <g>{data.map((v,i)=>(
          <rect key={i} x={3 + i*9} y={130 - v/max*112} width="5.6" height={Math.max(2, v/max*112)} fill="url(#lg)" rx=".5" style={{ animationDelay: '0ms' }} />
        ))}</g>
        <defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#E8E8E8"/><stop offset="100%" stopColor="#B8B8B8"/></linearGradient></defs>
      </svg>
      <div className="dim chart-axis">{data.map((v,i)=>v ? (labels?.[i] || '') : '').join('  ·')}</div>
    </div>
  )
}

export function CountUp({ val, suffix='' }){
  const ref = useRef(0)
  const [shown, setShown] = useState(val)
  useEffect(()=>{
    let raf = 0; let start = performance.now(); let from = ref.current || 0
    const step = (now)=>{
      const t = Math.min((now - start)/700, 1)
      const cur = from + (val - from)*t
      ref.current = cur
      setShown(Math.round(cur))
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return ()=>cancelAnimationFrame(raf)
  }, [val])
  return <>{shown}{suffix}</>
}

export function Modal({ open, onClose, title, children }){
  const ref = useRef(null)
  const previousActiveElement = useRef(null)

  useEffect(() => {
    if (!open) return

    previousActiveElement.current = document.activeElement

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.()
        return
      }
      if (event.key === 'Tab') {
        const focusableElements = ref.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        if (!focusableElements?.length) return

        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault()
          lastElement.focus()
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault()
          firstElement.focus()
        }
      }
    }

    document.body.style.overflow = 'hidden'
    document.body.setAttribute('data-modal-open', 'true')

    window.addEventListener('keydown', handleKeyDown)

    setTimeout(() => {
      ref.current?.focus()
    }, 0)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
      document.body.removeAttribute('data-modal-open')
      if (previousActiveElement.current?.focus) {
        previousActiveElement.current.focus()
      }
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="modal-bg" onClick={onClose} role="presentation">
      <div
        className="modal"
        onClick={e=>e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'modal-title' : undefined}
        tabIndex={-1}
        ref={ref}
      >
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
          <h3 id="modal-title">{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function useToast(toasts, setToasts){
  const lastToastRef = useRef(null)
  return useCallback((title, msg='', kind='ok') => {
    // Evita toasts duplicados com mesma mensagem
    const key = `${title}|${msg}|${kind}`
    if (lastToastRef.current === key) return
    lastToastRef.current = key
    const id = Date.now() + Math.random()
    setToasts(t=>[...t, { id, title, msg, kind }])
    setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)), 3800)
  }, [setToasts])
}
