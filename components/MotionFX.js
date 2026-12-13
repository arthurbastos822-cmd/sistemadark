'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

/* Global motion layer: one pointer light, a card-level spotlight, and a
   count-up for figures that arrive from the API. Everything is opt-in at
   runtime and completely skipped for reduced-motion or coarse pointers. */

const CARD_SELECTOR = [
  '.card', '.sys-card', '.db-panel', '.db-stat', '.db-table-panel',
  '.stat', '.stat-card', '.video-card', '.channel-card', '.niche-card',
  '.agent-card', '.mini-card', '.ops-card', '.ops-ch-panel', '.analytics-card',
  '.tts-panel', '.tts-library', '.tts-voice-item', '.integration-card',
  '.chat-panel', '.chat-context-card', '.col', '.idea', '.schedule-item',
  '.editor-project-item', '.editor-script-item', '.scene-order-item',
].join(',')

const NUMBER_SELECTOR = [
  '.db-stat-value', '.sys-stat strong', '.stat .num', '.stat b',
  '.mini-stats b', '.analytics-grid b', '.analysis-kpis b', '.ch-ov-kpis b',
  '.ops-ch-kpis b', '.ch-ov-main-metric b',
].join(',')

export function MotionFX() {
  const pathname = usePathname()

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    if (reduce || !fine) return

    const root = document.documentElement
    root.classList.add('fx-ready')

    let frame = 0
    let x = 0
    let y = 0

    const paint = () => {
      frame = 0
      root.style.setProperty('--fx-x', x + 'px')
      root.style.setProperty('--fx-y', y + 'px')
    }

    const onMove = event => {
      x = event.clientX
      y = event.clientY
      if (!frame) frame = window.requestAnimationFrame(paint)

      const card = event.target instanceof Element ? event.target.closest(CARD_SELECTOR) : null
      if (!card) return
      const rect = card.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      card.style.setProperty('--fx-mx', ((x - rect.left) / rect.width * 100).toFixed(1) + '%')
      card.style.setProperty('--fx-my', ((y - rect.top) / rect.height * 100).toFixed(1) + '%')
    }

    document.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      document.removeEventListener('pointermove', onMove)
      if (frame) window.cancelAnimationFrame(frame)
      root.classList.remove('fx-ready')
    }
  }, [])

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    const host = document.getElementById('conteudo')
    if (!host) return

    const count = () => {
      host.querySelectorAll(NUMBER_SELECTOR).forEach(element => {
        if (element.dataset.fxCounting === '1') return
        const raw = (element.textContent || '').trim()
        if (!/^\d{1,6}$/.test(raw)) return
        const target = Number(raw)
        if (!target) return
        if (element.dataset.fxCount === raw) return

        element.dataset.fxCount = raw
        element.dataset.fxCounting = '1'
        element.textContent = '0'
        const start = performance.now()
        const duration = 900

        const step = now => {
          const progress = Math.min(1, (now - start) / duration)
          const eased = 1 - Math.pow(1 - progress, 3)
          element.textContent = String(Math.round(target * eased))
          if (progress < 1) {
            window.requestAnimationFrame(step)
          } else {
            element.textContent = raw
            element.dataset.fxCounting = '0'
          }
        }
        window.requestAnimationFrame(step)
      })
    }

    let timer = 0
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(count, 320)
    }

    schedule()
    const observer = new MutationObserver(schedule)
    observer.observe(host, { childList: true, subtree: true })

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [pathname])

  return <div className="fx-pointer" aria-hidden="true" />
}
