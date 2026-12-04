'use client'
import { useEffect, useMemo, useRef } from 'react'

// Perlin Noise generator — created once per noise intensity to avoid recreating on every render.
function createNoise() {
  const permutation = [
    151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225, 140,
    36, 103, 30, 69, 142, 8, 99, 37, 240, 21, 10, 23, 190, 6, 148, 247, 120,
    234, 75, 0, 26, 197, 62, 94, 252, 219, 203, 117, 35, 11, 32, 57, 177, 33,
    88, 237, 149, 56, 87, 174, 20, 125, 136, 171, 168, 68, 175, 74, 165, 71,
    134, 139, 48, 27, 166, 77, 146, 158, 231, 83, 111, 229, 122, 60, 211, 133,
    230, 220, 105, 92, 41, 55, 46, 245, 40, 244, 102, 143, 54, 65, 25, 63, 161,
    1, 216, 80, 73, 209, 76, 132, 187, 208, 89, 18, 169, 200, 196, 135, 130,
    116, 188, 159, 86, 164, 100, 109, 198, 173, 186, 3, 64, 52, 217, 226, 250,
    124, 123, 5, 202, 38, 147, 118, 126, 255, 82, 85, 212, 207, 206, 59, 227,
    47, 16, 58, 17, 182, 189, 28, 42, 223, 183, 170, 213, 119, 248, 152, 2, 44,
    154, 163, 70, 221, 153, 101, 155, 167, 43, 172, 9, 129, 22, 39, 253, 19, 98,
    108, 110, 79, 113, 224, 232, 178, 185, 112, 104, 218, 246, 97, 228, 251, 34,
    242, 193, 238, 210, 144, 12, 191, 179, 162, 241, 81, 51, 145, 235, 249, 14,
    239, 107, 49, 192, 214, 31, 181, 199, 106, 157, 184, 84, 204, 176, 115, 121,
    50, 45, 127, 4, 150, 254, 138, 236, 205, 93, 222, 114, 67, 29, 24, 72, 243,
    141, 128, 195, 78, 66, 215, 61, 156, 180,
  ]

  const p = new Array(512)
  for (let i = 0; i < 256; i++) p[256 + i] = p[i] = permutation[i]

  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
  const lerp = (t, a, b) => a + t * (b - a)
  const grad = (hash, x, y, z) => {
    const h = hash & 15
    const u = h < 8 ? x : y
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v)
  }

  return {
    simplex3(x, y, z) {
      const X = Math.floor(x) & 255
      const Y = Math.floor(y) & 255
      const Z = Math.floor(z) & 255
      x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z)
      const u = fade(x); const v = fade(y); const w = fade(z)
      const A = p[X] + Y; const AA = p[A] + Z; const AB = p[A + 1] + Z
      const B = p[X + 1] + Y; const BA = p[B] + Z; const BB = p[B + 1] + Z
      // ponytail: multiline ternary lerp — balanced parens, same math as original
      return lerp(
        w,
        lerp(v, lerp(u, grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z)), lerp(u, grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z))),
        lerp(v, lerp(u, grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1)), lerp(u, grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1)))
      )
    }
  }
}

// Defaults tuned for a subtle, premium dark interface.
const DEFAULTS = {
  particleCountDesktop: 180,
  particleCountMobile: 60,
  noiseIntensity: 0.003,
  noiseTimeScale: 0.0001,
  velocityScale: 1.2,
  sizeMin: 0.5,
  sizeMax: 1.4,
  opacityBase: 0.10,
  colorParticle: 'rgba(255, 255, 255, 0.07)',
  colorLime: 'rgba(255, 255, 255, 0.04)',
  bgPainted: 'rgba(0, 0, 0, 0.10)',
}

export function FluidParticlesBackground({
  children,
  particleCount,
  noiseIntensity,
  particleSize,
  className,
}) {
  const containerRef = useRef(null)
  const canvasRef = useRef(null)
  const rafId = useRef(0)

  const noise = useMemo(() => createNoise(), [])

  const resolvedProps = {
    particleCountDesktop: particleCount ?? DEFAULTS.particleCountDesktop,
    particleCountMobile: DEFAULTS.particleCountMobile,
    noiseIntensity: noiseIntensity ?? DEFAULTS.noiseIntensity,
    noiseTimeScale: DEFAULTS.noiseTimeScale,
    velocityScale: DEFAULTS.velocityScale,
    sizeMin: particleSize?.min ?? DEFAULTS.sizeMin,
    sizeMax: particleSize?.max ?? DEFAULTS.sizeMax,
    opacityBase: DEFAULTS.opacityBase,
    colorParticle: DEFAULTS.colorParticle,
    colorLime: DEFAULTS.colorLime,
    bgPainted: DEFAULTS.bgPainted,
  }

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let width = container.clientWidth
    let height = container.clientHeight
    let particles = []
    let speed = DEFAULTS.velocityScale
    let noiseT = resolvedProps.noiseTimeScale

    // Responsive particle count. Mobile screens get a thin density.
    const mqDesktop = window.matchMedia('(min-width: 641px)')
    const mqMobile = window.matchMedia('(max-width: 640px)')
    const mqPrefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)')

    const applyCanvas = () => {
      width = container.clientWidth
      height = container.clientHeight
      // DPR keeps the faint particles crisp without wasting GPU on huge backing stores.
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    applyCanvas()

    const applyParticleCount = () => {
      const cw = container.clientWidth
      const count = mqDesktop.matches ? resolvedProps.particleCountDesktop : resolvedProps.particleCountMobile
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * cw,
        y: Math.random() * height,
        size: Math.random() * (resolvedProps.sizeMax - resolvedProps.sizeMin) + resolvedProps.sizeMin,
        vx: 0,
        vy: 0,
        life: Math.random() * 100,
        maxLife: 100 + Math.random() * 50,
      }))
    }
    applyParticleCount()

    const animate = () => {
      rafId.current = requestAnimationFrame(animate)
      const isReduced = mqPrefersReduced.matches || document.hidden
      if (isReduced) {
        // Final stable frame, then idle — respects reduced motion preference.
        ctx.clearRect(0, 0, width, height)
        for (const p of particles) {
          ctx.fillStyle = resolvedProps.colorParticle
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          ctx.fill()
        }
        return
      }

      const t = performance.now()
      // Paints a soft trail instead of a fully opaque clear, keeps particles subtle.
      ctx.fillStyle = resolvedProps.bgPainted
      ctx.fillRect(0, 0, width, height)

      const n = noise.simplex3(
        particles[0]?.x * resolvedProps.noiseIntensity,
        particles[0]?.y * resolvedProps.noiseIntensity,
        t * resolvedProps.noiseIntensity,
      )

      for (const p of particles) {
        p.life += 1
        if (p.life > p.maxLife) {
          p.life = 0
          p.x = Math.random() * width
          p.y = Math.random() * height
        }

        const angle = n * Math.PI * 4
        p.vx = Math.cos(angle) * resolvedProps.velocityScale
        p.vy = Math.sin(angle) * resolvedProps.velocityScale

        p.x += p.vx
        p.y += p.vy

        if (p.x < -10) p.x = width + 10
        else if (p.x > width + 10) p.x = -10
        if (p.y < -10) p.y = height + 10
        else if (p.y > height + 10) p.y = -10

        const phase = p.life / p.maxLife
        const opacity = Math.sin(phase * Math.PI) * resolvedProps.opacityBase
        const useLime = opacity > 0.02 && Math.random() < 0.02

        ctx.fillStyle = useLime
          ? resolvedProps.colorLime
          : resolvedProps.colorParticle
        ctx.globalAlpha = opacity
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    animate()

    // Observe size changes instead of window resize (more accurate to content layout).
    const ro = new ResizeObserver(() => {
      applyCanvas()
      applyParticleCount()
    })
    ro.observe(container)

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId.current)
        rafId.current = 0
        ctx.clearRect(0, 0, width, height)
        for (const p of particles) {
          ctx.fillStyle = resolvedProps.colorParticle
          ctx.globalAlpha = 0
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.globalAlpha = 1
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelAnimationFrame(rafId.current)
      rafId.current = 0
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [resolvedProps])

  const finalClass = `${className ?? ''}`

  return (
    <div ref={containerRef} className={finalClass}>
      <canvas ref={canvasRef} aria-hidden="true" style={{ display: 'block' }} />
      {children}
    </div>
  )
}
