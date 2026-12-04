'use client'
import React, { useState, useRef, useCallback, useEffect } from 'react'
import Link from 'next/link'
import gsap from 'gsap'

// adapted from the 21st.dev MacOSDock (mac-os-dock.tsx) to the vertical sidebar axis
// - original cosine magnification kept; axis X -> bottom Y; iconRefs kept
// - GSAP elastic magnification with displacement — neighbours push aside to avoid overlap
// - icons are Crouton Alpha module icons (no demo macOS images)
// - distance curve: cursor 30px, neighbours 23–26px, far 18px — smoothstep curve

export default function MacOSDock({ items, path, collapsed, onNavigate, className = '' }) {
  const [mouseY, setMouseY] = useState(null)
  const dockRef = useRef(null)
  const itemRefs = useRef([])
  const tweenMap = useRef(new Map())
  const lastMoveRef = useRef(0)

  const baseIconSize = 18
  const maxScale = 30 / 18 // 1.667
  const hitArea = 48
  const influence = 140 // px radius around cursor
  const spacing = 4
  const paddingY = 10
  const paddingX = 8

  // smoothstep curve based on vertical distance to cursor
  const scaleFor = useCallback((i, my) => {
    if (!collapsed || my === null) return 1
    const centerY = i * (hitArea + spacing) + hitArea / 2 + paddingY
    const dist = Math.abs(centerY - my)
    if (dist > influence) return 1
    const t = 1 - dist / influence // 1 at centre, 0 at edge
    const s = 1 + (maxScale - 1) * (t * t * (3 - 2 * t)) // smoothstep
    return Math.max(1, Math.min(maxScale, s))
  }, [collapsed, influence])

  // GSAP displacement — push neighbours away so enlarged icons don't overlap
  useEffect(() => {
    if (!collapsed) {
      itemRefs.current.forEach((el) => { if (el) gsap.to(el, { scale: 1, y: 0, x: 0, duration: 0.3, ease: 'power3.out', overwrite: 'auto' }) })
      return
    }
    if (mouseY === null) {
      itemRefs.current.forEach((el) => { if (el) gsap.to(el, { scale: 1, y: 0, x: 0, duration: 0.3, ease: 'power3.out', overwrite: 'auto' }) })
      return
    }
    itemRefs.current.forEach((el, i) => {
      if (!el) return
      tweenMap.current.get(i)?.kill()

      const targetScale = scaleFor(i, mouseY)
      const centerY = i * (hitArea + spacing) + hitArea / 2 + paddingY
      const dist = centerY - mouseY
      // neighbours above get pushed up, below get pushed down — proportional to distance
      const pushY = dist === 0 ? 0 : (dist < 0 ? -1 : 1) * Math.min(6, Math.abs(dist) * 0.06)

      const tween = gsap.to(el, {
        scale: targetScale,
        y: pushY,
        x: 0,
        duration: 0.3,
        ease: 'power3.out',
        overwrite: 'auto',
      })
      tweenMap.current.set(i, tween)
    })
  }, [mouseY, collapsed, scaleFor])

  // follow mouse movement with throttled updates (16ms ≈ 60fps)
  const handleMouseMove = useCallback((e) => {
    if (!collapsed || !dockRef.current) return
    const now = performance.now()
    if (now - lastMoveRef.current < 16) return
    lastMoveRef.current = now
    const rect = dockRef.current.getBoundingClientRect()
    setMouseY(e.clientY - rect.top)
  }, [collapsed])

  const handleMouseLeave = useCallback(() => setMouseY(null), [])

  const handleClick = useCallback((href, i) => {
    const el = itemRefs.current[i]
    if (el) {
      // elastic bounce on click — "boom"
      gsap.to(el, { y: -4, duration: 0.2, ease: 'power3.out', yoyo: true, repeat: 1, transformOrigin: 'center center' })
    }
    if (href) window.location.href = href
  }, [])

  const handleFocus = useCallback((i) => {
    if (!collapsed) return
    const centerY = i * (hitArea + spacing) + hitArea / 2 + paddingY
    setMouseY(centerY)
  }, [collapsed])
  const handleBlur = useCallback(() => setMouseY(null), [])

  return (
    <nav ref={dockRef}
      className={`macos-dock ${collapsed ? 'is-dock' : ''} ${className}`}
      aria-label="Navegação principal"
      style={{
        background: '#202023',
        border: '1px solid #343438',
        borderRadius: '14px',
        padding: `${paddingY}px ${paddingX}px`,
        minHeight: 0,
      }}
      onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
      <div className="macos-dock-inner" style={{ display: 'flex', flexDirection: 'column', gap: spacing, alignItems: collapsed ? 'center' : 'stretch' }}>
        {items.map((app, i) => {
          const Icon = app.icon
          const isActivePage = app.href === '/' ? path === '/' : path.startsWith(app.href)

          return (
            <div key={app.href}
              ref={(el) => { itemRefs.current[i] = el }}
              className="macos-dock-item"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: collapsed ? hitArea : '100%',
                height: collapsed ? hitArea : 40,
                borderRadius: 10,
                transformOrigin: 'center center',
                background: isActivePage ? '#202124' : 'transparent',
                border: isActivePage ? '1px solid #2A2A2E' : '1px solid transparent',
              }}>
              <Link href={app.href}
                className={`nav-link dock-link ${isActivePage ? 'on' : ''}`}
                data-tip={collapsed ? app.label : undefined}
                aria-label={app.label}
                onFocus={() => handleFocus(i)} onBlur={handleBlur}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: collapsed ? 0 : 8,
                  justifyContent: collapsed ? 'center' : 'flex-start',
                  width: collapsed ? hitArea : '100%',
                  height: hitArea,
                  padding: collapsed ? 0 : '0 10px',
                  marginBottom: 0,
                }}
                onClick={(e) => { e.preventDefault(); handleClick(app.href, i); onNavigate?.() }}>
                <Icon style={{ width: baseIconSize, height: baseIconSize, flexShrink: 0, color: isActivePage ? '#FFFFFF' : '#85858D' }} />
                {!collapsed && <span>{app.label}</span>}
              </Link>
              {collapsed && isActivePage && (
                <span className="absolute right-0 top-1/2 -translate-y-1/2 w-0.5 h-0.5 rounded-full bg-[#FFFFFF]" style={{ boxShadow: '0 0 4px rgba(184,243,43,0.6)' }} />
              )}
            </div>
          )
        })}
      </div>
    </nav>
  )
}
