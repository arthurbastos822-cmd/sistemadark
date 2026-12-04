'use client'
import * as THREE from 'three'
import { useEffect, useRef } from 'react'

export function ThreeBackground(){
  const ref = useRef(null)

  useEffect(()=>{
    const host = ref.current
    if(!host) return
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let renderer
    try { renderer = new THREE.WebGLRenderer({ antialias:false, alpha:true, powerPreference:'low-power' }) }
    catch { return }

    const width = host.clientWidth || window.innerWidth
    const height = host.clientHeight || window.innerHeight
    const low = window.innerWidth < 760 || (navigator.hardwareConcurrency || 4) < 4

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 2))
    renderer.setSize(width, height, false)
    renderer.domElement.className = 'three-canvas'
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x000000, 0.035)
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100)
    camera.position.z = 4.2

    const count = low ? 150 : 500
    const positions = new Float32Array(count * 3)
    for(let i=0;i<count*3;i++) positions[i]=(Math.random()-0.5)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const particles = new THREE.Points(geometry, new THREE.PointsMaterial({ color:0xcfe66f, size:0.03, transparent:true, opacity:.75, blending:THREE.AdditiveBlending, depthWrite:false }))
    particles.scale.set(9,5,2)
    scene.add(particles)

    const coreGeo = new THREE.IcosahedronGeometry(1.15, 1)
    const coreMat = new THREE.MeshBasicMaterial({ color:0x9ed83a, wireframe:true, transparent:true, opacity:.45 })
    const core = new THREE.Mesh(coreGeo, coreMat)
    core.position.set(2.2, -1.2, -1.2)
    scene.add(core)

    const glow = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 16), new THREE.MeshBasicMaterial({ color:0x6fc63a, transparent:true, opacity:.12, blending:THREE.AdditiveBlending, depthWrite:false }))
    glow.position.copy(core.position)
    scene.add(glow)

    const ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0,0,2.2,0.8).getPoints(60).map(p=>new THREE.Vector3(p.x,p.y,0))),
      new THREE.LineBasicMaterial({ color:0xcfe66f, transparent:true, opacity:.22 })
    )
    ring.rotation.x = 1.35
    ring.position.set(-2.8, 1.4, -1)
    scene.add(ring)

    let raf = 0
    let visible = true
    let parallaxX = 0, parallaxY = 0
    const onPointer = e => {
      parallaxX = (e.clientX / window.innerWidth - .5) * .35
      parallaxY = (e.clientY / window.innerHeight - .5) * .25
    }
    const onResize = () => {
      camera.aspect = host.clientWidth / host.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(host.clientWidth, host.clientHeight, false)
    }
    const observer = new IntersectionObserver(([entry])=>{ visible = entry.isIntersecting })
    observer.observe(host)

    const tick = () => {
      raf = requestAnimationFrame(tick)
      if(!visible) return
      particles.rotation.y += .00055
      particles.rotation.x += .0001 * parallaxY
      core.rotation.x += .0015
      core.rotation.y += .002
      glow.material.opacity = .1 + .06 * Math.sin(performance.now() * .0012)
      ring.rotation.z += .001
      camera.position.x += (parallaxX - camera.position.x) * .035
      camera.position.y += (-parallaxY - camera.position.y) * .035
      camera.lookAt(0,0,0)
      renderer.render(scene, camera)
    }
    tick()

    const onDoc = () => { visible = document.visibilityState === 'visible' }

    window.addEventListener('pointermove', onPointer, { passive:true })
    window.addEventListener('resize', onResize)
    const scroll = () => {
      if(visible) parallaxY = Math.sin(window.scrollY * .001) * .12
    }
    window.addEventListener('scroll', scroll, { passive:true })
    document.addEventListener('visibilitychange', onDoc)

    return ()=>{
      cancelAnimationFrame(raf)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onDoc)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', scroll)
      geometry.dispose(); particles.material.dispose()
      coreGeo.dispose(); coreMat.dispose()
      glow.geometry.dispose(); glow.material.dispose()
      ring.geometry.dispose(); ring.material.dispose()
      renderer.dispose(); renderer.domElement.remove()
    }
  }, [])

  return <div ref={ref} className="three-background" aria-hidden="true" style={{ width:'100%', height:'100%' }} />
}
