'use client'
import { useEffect, useRef, useState } from 'react'

export function ToastHost({ toasts }){
  return <div className="toast-wrap">{toasts.map(t=>(
    <div key={t.id} className={`toast ${t.kind==='warn'?'warn':''}`}><b>{t.title}</b>{t.msg&&<span>{t.msg}</span>}</div>
  ))}</div>
}

export function Chart({ data, labels }){
  if(!data || !data.length) return null
  const max = Math.max(...data, 1)
  return (
    <div className="chart">
      <svg viewBox="0 0 60 130" preserveAspectRatio="none" style={{ position:'absolute', inset:0, width:'100%', height:'100%' }}>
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
  if(!open) return null
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e=>e.stopPropagation()}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:18 }}>
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function useToast(toasts, setToasts){
  return (title, msg='', kind='ok') => {
    const id = Date.now() + Math.random()
    setToasts(t=>[...t, { id, title, msg, kind }])
    setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)), 3800)
  }
}
