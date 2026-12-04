'use client'
import { useEffect, useRef } from 'react'

/* Glow Card adaptado do material fornecido para JavaScript.
   Um único listener global comprado no nível do grid alimenta os cards;
   reduz para `prefers-reduced-motion`. */
export function useGlowCards(ref){
  const raf = useRef(null)

  useEffect(()=>{
    const host = ref.current
    if(!host || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const cards = host.querySelectorAll('[data-glow]')

    const onMove = (event) => {
      if(raf.current) return
      raf.current = requestAnimationFrame(()=>{
        raf.current = null
        cards.forEach(card=>{
          const rect = card.getBoundingClientRect()
          card.style.setProperty('--x', String(event.clientX - rect.left))
          card.style.setProperty('--xp', String(event.clientX / window.innerWidth))
          card.style.setProperty('--y', String(event.clientY - rect.top))
          card.style.setProperty('--yp', String(event.clientY / window.innerHeight))
        })
      })
    }
    const onEnter = () => cards.forEach(c=>c.dataset.active = '1')
    const onLeave = () => cards.forEach(c=>c.dataset.active = '0')

    document.addEventListener('pointermove', onMove, { passive:true })
    host.addEventListener('pointerenter', onEnter, { passive:true })
    host.addEventListener('pointerleave', onLeave, { passive:true })
    return ()=>{
      document.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerenter', onEnter)
      host.removeEventListener('pointerleave', onLeave)
      if(raf.current) cancelAnimationFrame(raf.current)
    }
  }, [ref])
}

export default function GlowCard({ children, className = '' }){
  return <div className={`dash-metric2 ${className}`} data-glow>{children}</div>
}
