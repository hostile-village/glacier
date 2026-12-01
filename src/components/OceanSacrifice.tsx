'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as THREE from 'three'
import {
  buildPenguin,
  disposeObject,
  getViewerPenguins,
  type BuiltPenguin,
  type ViewerPenguin,
} from './ColonyViewer'
import { loadColonyState, sacrificePenguin } from '@/lib/colony-state'

type RitualPhase = 'confirm' | 'sinking' | 'sacrificed' | 'failed' | 'closed'

type SkyTheme = {
  top: string
  middle: string
  bottom: string
  sun: number
  hemi: number
  orb: number
  cloud: number
  water: number
}

function getSkyTheme(): SkyTheme {
  const now = new Date()
  const hour = now.getHours() + now.getMinutes() / 60
  if (hour >= 5 && hour < 7.5)
    return {
      top: '#7c9bd1',
      middle: '#cbb7d9',
      bottom: '#f7c7ab',
      sun: 0xffd5ba,
      hemi: 0xffe6d8,
      orb: 0xffe4c4,
      cloud: 0xfff0e6,
      water: 0x2a7fb8,
    }
  if (hour >= 7.5 && hour < 11)
    return {
      top: '#5ab0ea',
      middle: '#a3daf9',
      bottom: '#e6f5ff',
      sun: 0xfff8ec,
      hemi: 0xffffff,
      orb: 0xfff6d1,
      cloud: 0xffffff,
      water: 0x2689c9,
    }
  if (hour >= 11 && hour < 16.5)
    return {
      top: '#3b98de',
      middle: '#88cff9',
      bottom: '#dcf2ff',
      sun: 0xfffdf5,
      hemi: 0xffffff,
      orb: 0xfffbe0,
      cloud: 0xffffff,
      water: 0x1e83c6,
    }
  if (hour >= 16.5 && hour < 19.25)
    return {
      top: '#5365a8',
      middle: '#c77d8f',
      bottom: '#ffae7c',
      sun: 0xffb888,
      hemi: 0xffd1b5,
      orb: 0xffc088,
      cloud: 0xffe1cf,
      water: 0x29598a,
    }
  return {
    top: '#172547',
    middle: '#283d6b',
    bottom: '#425f91',
    sun: 0xd8e8ff,
    hemi: 0x9ab4e3,
    orb: 0xe6f0ff,
    cloud: 0x7b95c4,
    water: 0x153459,
  }
}

function Icon({ name }: { name: 'warning' | 'drop' | 'wave' | 'close' | 'shield' | 'arrow' }) {
  const paths = {
    warning: (
      <>
        <path d="M12 3 2.8 20h18.4L12 3Z" />
        <path d="M12 9v4M12 17h.01" />
      </>
    ),
    drop: <path d="M12 2S5.5 9.2 5.5 14a6.5 6.5 0 0 0 13 0C18.5 9.2 12 2 12 2Z" />,
    wave: (
      <>
        <path d="M3 8c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.8 2" />
        <path d="M3 13c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.8 2M3 18c2.2 0 2.2-2 4.4-2s2.2 2 4.4 2 2.2-2 4.4-2 2.2 2 4.8 2" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    shield: (
      <>
        <path d="M12 3 5 6v5c0 4.6 2.7 8.1 7 10 4.3-1.9 7-5.4 7-10V6l-7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    arrow: <path d="m9 18 6-6-6-6" />,
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[1.15em]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

function createMaterial(color: number, roughness = 0.72) {
  return new THREE.MeshStandardMaterial({ color, roughness, flatShading: true })
}

export function OceanSacrifice() {
  const router = useRouter()
  const mountRef = useRef<HTMLDivElement>(null)
  const phaseRef = useRef<RitualPhase>('confirm')
  const startTimeRef = useRef(0)
  const [phase, setPhase] = useState<RitualPhase>('confirm')
  const [selectedPenguin, setSelectedPenguin] = useState<ViewerPenguin | null>(null)
  const [colonyLoadFailed, setColonyLoadFailed] = useState(false)
  const skyRef = useRef(getSkyTheme())

  useEffect(() => {
    let cancelled = false
    void loadColonyState()
      .then((colony) => {
        if (cancelled) return
        const available = getViewerPenguins(colony.bonusPenguins, colony.removedPenguinNames)
        if (available.length === 0) return
        setSelectedPenguin(available[Math.floor(Math.random() * available.length)] ?? available[0])
      })
      .catch((error: unknown) => {
        if (cancelled) return
        console.error('Unable to load the penguin colony', error)
        setColonyLoadFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount || !selectedPenguin) return

    const sky = skyRef.current
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 90)
    camera.position.set(0, 1.8, 5.5)
    camera.lookAt(0, 0.55, 0)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.className = 'h-full w-full touch-none'
    renderer.domElement.setAttribute('aria-label', `${selectedPenguin.name} on a floating iceberg`)
    mount.appendChild(renderer.domElement)

    scene.add(new THREE.HemisphereLight(sky.hemi, 0x4298c9, 0.95))
    const keyLight = new THREE.DirectionalLight(sky.sun, 0.95)
    keyLight.position.set(3.5, 6.5, 4.5)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    scene.add(keyLight)
    const rimLight = new THREE.DirectionalLight(0xbbe8ff, 0.42)
    rimLight.position.set(-4, 3, -3)
    scene.add(rimLight)

    const orb = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 24),
      new THREE.MeshBasicMaterial({ color: sky.orb, transparent: true, opacity: 0.72 }),
    )
    orb.position.set(3.2, 4.3, -12)
    scene.add(orb)

    const cloudMaterial = new THREE.MeshStandardMaterial({
      color: sky.cloud,
      roughness: 0.95,
      flatShading: true,
      transparent: true,
      opacity: 0.86,
    })
    const clouds: { group: THREE.Group; origin: number; speed: number }[] = []
    const makeCloud = (x: number, y: number, z: number, scale: number, speed: number) => {
      const group = new THREE.Group()
      const pieces = [
        [0, 0, 0, 0.52],
        [-0.44, -0.08, 0.04, 0.36],
        [0.46, -0.06, -0.03, 0.38],
        [0.14, 0.2, 0.05, 0.34],
      ]
      pieces.forEach(([px, py, pz, radius]) => {
        const piece = new THREE.Mesh(new THREE.DodecahedronGeometry(radius), cloudMaterial)
        piece.position.set(px, py, pz)
        piece.scale.set(1.2, 0.75, 0.85)
        group.add(piece)
      })
      group.position.set(x, y, z)
      group.scale.setScalar(scale)
      scene.add(group)
      clouds.push({ group, origin: x, speed })
    }
    makeCloud(-3.8, 3.2, -9.5, 1.05, 0.00025)
    makeCloud(2.6, 2.7, -10.5, 0.85, 0.00034)

    const waterGeometry = new THREE.PlaneGeometry(36, 36, 28, 28)
    waterGeometry.rotateX(-Math.PI / 2)
    const waterBase = Float32Array.from(waterGeometry.attributes.position.array)
    const water = new THREE.Mesh(
      waterGeometry,
      new THREE.MeshStandardMaterial({
        color: sky.water,
        roughness: 0.28,
        metalness: 0.12,
        flatShading: true,
        transparent: true,
        opacity: 0.84,
      }),
    )
    water.position.y = -0.24
    water.receiveShadow = true
    scene.add(water)

    const iceberg = new THREE.Group()
    const iceTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.12, 0.16, 8),
      createMaterial(0xf2faff),
    )
    iceTop.position.y = -0.08
    iceTop.rotation.y = Math.PI / 8
    iceTop.receiveShadow = true
    const iceBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 0.96, 0.42, 8),
      createMaterial(0x5ec6df, 0.42),
    )
    iceBase.position.y = -0.37
    iceBase.rotation.y = Math.PI / 8
    iceberg.add(iceTop, iceBase)
    scene.add(iceberg)

    const penguin: BuiltPenguin = buildPenguin(selectedPenguin)
    scene.add(penguin.root)

    const effects = new THREE.Group()
    scene.add(effects)
    const particles: {
      mesh: THREE.Mesh
      velocity: THREE.Vector3
      age: number
      lifetime: number
    }[] = []
    const spawnSplash = () => {
      for (let index = 0; index < 22; index += 1) {
        const mesh = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.05 + Math.random() * 0.06),
          new THREE.MeshStandardMaterial({
            color: 0xeaf8ff,
            roughness: 0.3,
            transparent: true,
            opacity: 0.92,
          }),
        )
        mesh.position.set(0.25 + (Math.random() - 0.5) * 0.5, -0.15, (Math.random() - 0.5) * 0.5)
        const angle = Math.random() * Math.PI * 2
        const speed = 1.2 + Math.random() * 1.8
        effects.add(mesh)
        particles.push({
          mesh,
          velocity: new THREE.Vector3(
            Math.cos(angle) * speed,
            2.2 + Math.random() * 2,
            Math.sin(angle) * speed,
          ),
          age: 0,
          lifetime: 1 + Math.random() * 0.4,
        })
      }
      const ripple = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.42, 16),
        new THREE.MeshBasicMaterial({
          color: 0xe6f8ff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        }),
      )
      ripple.rotation.x = -Math.PI / 2
      ripple.position.set(0.25, -0.18, 0)
      effects.add(ripple)
      particles.push({ mesh: ripple, velocity: new THREE.Vector3(), age: 0, lifetime: 1.4 })
    }

    let dragging = false
    let lastX = 0
    let orbitYaw = 0
    let splashed = false
    let sacrificeRecorded = false
    const pointerDown = (event: PointerEvent) => {
      dragging = true
      lastX = event.clientX
      renderer.domElement.setPointerCapture(event.pointerId)
    }
    const pointerMove = (event: PointerEvent) => {
      if (!dragging || phaseRef.current === 'sinking') return
      orbitYaw += (event.clientX - lastX) * 0.01
      lastX = event.clientX
    }
    const pointerEnd = (event: PointerEvent) => {
      dragging = false
      if (renderer.domElement.hasPointerCapture(event.pointerId))
        renderer.domElement.releasePointerCapture(event.pointerId)
    }
    renderer.domElement.addEventListener('pointerdown', pointerDown)
    renderer.domElement.addEventListener('pointermove', pointerMove)
    renderer.domElement.addEventListener('pointerup', pointerEnd)
    renderer.domElement.addEventListener('pointercancel', pointerEnd)

    const resize = () => {
      const width = mount.clientWidth || 390
      const height = mount.clientHeight || 530
      const aspect = width / Math.max(1, height)
      camera.aspect = aspect
      camera.fov = aspect < 1 ? 40 : 35
      camera.position.z = aspect < 0.85 ? 5.6 : 5.1
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    resize()

    let frame = 0
    let previous = performance.now()
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const animate = (time: number) => {
      frame = requestAnimationFrame(animate)
      const delta = Math.min((time - previous) / 1000, 0.05)
      previous = time
      const positions = waterGeometry.attributes.position
      for (let index = 0; index < positions.count; index += 1) {
        const x = waterBase[index * 3]
        const z = waterBase[index * 3 + 2]
        const wave =
          Math.sin(x * 0.8 + time * 0.0022) * 0.07 + Math.cos(z * 0.75 + time * 0.0018) * 0.06
        positions.setY(index, wave)
      }
      positions.needsUpdate = true
      if (!reducedMotion)
        clouds.forEach((cloud) => {
          cloud.group.position.x = cloud.origin + Math.sin(time * cloud.speed) * 0.6
        })

      if (phaseRef.current === 'confirm' || phaseRef.current === 'closed') {
        const bob = reducedMotion ? 0 : Math.sin(time * 0.0022) * 0.04
        iceberg.position.y = bob
        iceberg.rotation.z = reducedMotion ? 0 : Math.sin(time * 0.0015) * 0.025
        penguin.root.position.y = bob
        penguin.root.rotation.y = orbitYaw
      } else if (phaseRef.current === 'sinking') {
        const elapsed = (time - startTimeRef.current) / 1000
        const icebergProgress = Math.min(1, elapsed / 0.75)
        iceberg.rotation.z = -icebergProgress * 0.65
        iceberg.rotation.x = icebergProgress * 0.25
        iceberg.position.y = -icebergProgress * 0.95 - Math.max(0, elapsed - 0.75) * 1.2

        const fall = Math.max(0, elapsed - 0.22)
        if (fall < 0.55) {
          const progress = fall / 0.55
          penguin.root.position.set(progress * 0.32, -progress * progress * 0.7, 0)
          penguin.root.rotation.z = -0.15 - progress * 0.35
        } else {
          if (!splashed) {
            splashed = true
            spawnSplash()
          }
          const sink = fall - 0.55
          penguin.root.position.y = -0.7 - sink * 0.78
          penguin.root.position.x = 0.32 + Math.sin(sink * 6) * 0.08
          penguin.root.rotation.z = Math.sin(sink * 11) * 0.28
          penguin.leftWing.rotation.z = 0.8 + Math.sin(elapsed * 26) * 0.95
          penguin.rightWing.rotation.z = -0.8 - Math.sin(elapsed * 26) * 0.95
        }
        if (elapsed > (reducedMotion ? 1.2 : 3.2) && !sacrificeRecorded) {
          sacrificeRecorded = true
          void sacrificePenguin(selectedPenguin.name).then(
            () => {
              phaseRef.current = 'sacrificed'
              setPhase('sacrificed')
            },
            (error: unknown) => {
              console.error('Unable to save the penguin sacrifice', error)
              phaseRef.current = 'failed'
              setPhase('failed')
            },
          )
        }
      }

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index]
        particle.age += delta
        const progress = particle.age / particle.lifetime
        if (progress >= 1) {
          effects.remove(particle.mesh)
          disposeObject(particle.mesh)
          particles.splice(index, 1)
          continue
        }
        if (particle.mesh.geometry instanceof THREE.RingGeometry) {
          const scale = 1 + progress * 3.4
          particle.mesh.scale.set(scale, scale, 1)
        } else {
          particle.velocity.y -= 7.2 * delta
          particle.mesh.position.addScaledVector(particle.velocity, delta)
        }
        const meshMaterial = particle.mesh.material as THREE.Material & { opacity?: number }
        if ('opacity' in meshMaterial) meshMaterial.opacity = 1 - progress
      }
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.domElement.removeEventListener('pointerdown', pointerDown)
      renderer.domElement.removeEventListener('pointermove', pointerMove)
      renderer.domElement.removeEventListener('pointerup', pointerEnd)
      renderer.domElement.removeEventListener('pointercancel', pointerEnd)
      disposeObject(penguin.root)
      disposeObject(iceberg)
      disposeObject(effects)
      disposeObject(orb)
      clouds.forEach(({ group }) => disposeObject(group))
      waterGeometry.dispose()
      ;(water.material as THREE.Material).dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [selectedPenguin])

  const beginSacrifice = () => {
    if (!selectedPenguin || phase !== 'confirm') return
    phaseRef.current = 'sinking'
    startTimeRef.current = performance.now()
    setPhase('sinking')
  }

  const setSafeClosed = () => {
    phaseRef.current = 'closed'
    setPhase('closed')
  }

  const reopen = () => {
    phaseRef.current = 'confirm'
    setPhase('confirm')
  }

  const sky = skyRef.current
  return (
    <main
      className="grid min-h-[calc(100dvh-var(--app-status-bar-space))] w-full grid-rows-[minmax(380px,60dvh)_auto] overflow-hidden text-[#163244] min-[520px]:landscape:grid-cols-[1.2fr_1fr] min-[520px]:landscape:grid-rows-1"
      style={{
        background: `linear-gradient(180deg, ${sky.top} 0%, ${sky.middle} 48%, ${sky.bottom} 100%)`,
      }}
    >
      <section
        className="relative min-h-[360px] cursor-grab overflow-hidden active:cursor-grabbing"
        aria-label="Ocean Sacrifice 3D Stage"
      >
        <div ref={mountRef} className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-bold text-[#193b50] shadow-sm backdrop-blur-md">
            <span className="text-[#b42318]">
              <Icon name="warning" />
            </span>
            Exit Confirmation
          </span>
          {selectedPenguin && (
            <span className="rounded-full bg-white/85 px-3 py-1.5 text-xs font-bold text-[#193b50] shadow-sm backdrop-blur-md">
              {selectedPenguin.name}
            </span>
          )}
        </div>
        {phase === 'sinking' && (
          <div
            role="status"
            className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#0f2b3f]/80 px-4 py-1.5 text-xs font-bold tracking-wide whitespace-nowrap text-white shadow-md backdrop-blur-md"
          >
            Offering to the God of Ocean...
          </div>
        )}
      </section>

      <section
        className="relative z-10 flex flex-col justify-between gap-5 rounded-t-[28px] bg-white/95 px-5 py-6 shadow-[0_-10px_30px_rgba(18,56,82,.14)] backdrop-blur-xl min-[520px]:landscape:rounded-t-none min-[520px]:landscape:rounded-l-[28px] min-[520px]:landscape:px-7 min-[520px]:landscape:py-7 min-[520px]:landscape:shadow-[-10px_0_30px_rgba(18,56,82,.14)]"
        aria-label="Sacrifice Warning"
      >
        {!selectedPenguin ? (
          <div
            role={colonyLoadFailed ? 'alert' : undefined}
            className="flex h-full flex-col justify-between gap-5"
          >
            <div>
              {colonyLoadFailed ? (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#991b1b] uppercase">
                    <Icon name="warning" /> Colony Unavailable
                  </span>
                  <h1 className="mt-4 text-2xl leading-snug font-extrabold text-[#122b3b]">
                    The colony could not be loaded
                  </h1>
                  <p className="mt-3 text-sm leading-relaxed text-[#38586b]">
                    Return to the glacier and try again.
                  </p>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#bbf7d0] bg-[#ecfdf3] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#166534] uppercase">
                    <Icon name="shield" /> Colony Empty
                  </span>
                  <h1 className="mt-4 text-2xl leading-snug font-extrabold text-[#122b3b]">
                    No penguins can be sacrificed
                  </h1>
                  <p className="mt-3 text-sm leading-relaxed text-[#38586b]">
                    Your glacier has no remaining penguins.
                  </p>
                </>
              )}
            </div>
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1d6fa3] px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-[#175b86]"
            >
              Return to Glacier <Icon name="arrow" />
            </Link>
          </div>
        ) : phase === 'confirm' || phase === 'sinking' ? (
          <div className="flex h-full flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#991b1b] uppercase">
                  <Icon name="drop" /> PENGUIN SACRIFICE
                </span>
                <span className="text-xs font-bold text-[#1d6289]">{selectedPenguin.role}</span>
              </div>
              <h1 className="text-2xl leading-snug font-extrabold text-[#122b3b]">
                Proceed or Close App?
              </h1>
              <p className="text-sm leading-relaxed text-[#38586b]">
                If you click on proceed,{' '}
                <strong className="text-[#122b3b]">
                  your penguin will be sacrificed to the god of ocean and permanently removed from
                  your glacier.
                </strong>
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={beginSacrifice}
                disabled={phase === 'sinking'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#c82828] px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#a91f1f] active:scale-[.99] disabled:cursor-wait disabled:opacity-60"
              >
                <Icon name="wave" />{' '}
                {phase === 'sinking' ? 'Sacrifice in progress...' : 'Yes, Proceed'}
              </button>
              <button
                type="button"
                onClick={() => router.push('/')}
                data-overlay-dismiss="decline"
                disabled={phase === 'sinking'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#edf6fc] px-4 py-3 text-sm font-bold text-[#17425c] transition hover:bg-[#dfeef8] active:scale-[.99] disabled:opacity-50"
              >
                <Icon name="close" /> Close App
              </button>
            </div>
          </div>
        ) : phase === 'failed' ? (
          <div role="alert" className="flex h-full flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <span className="inline-flex items-center gap-1 self-start rounded-full border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#991b1b] uppercase">
                <Icon name="warning" /> Save Failed
              </span>
              <h2 className="text-2xl leading-snug font-extrabold text-[#122b3b]">
                The sacrifice was not saved
              </h2>
              <p className="text-sm leading-relaxed text-[#38586b]">
                {selectedPenguin.name} has not been removed from your colony. Return to the glacier
                and try again.
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1d6fa3] px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-[#175b86]"
            >
              Return to Glacier <Icon name="arrow" />
            </Link>
          </div>
        ) : phase === 'sacrificed' ? (
          <div className="flex h-full flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <span className="inline-flex items-center gap-1 self-start rounded-full bg-[#e6f3fb] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#1a628a] uppercase">
                <Icon name="wave" /> Claimed by the Deep
              </span>
              <h2 className="text-2xl leading-snug font-extrabold text-[#122b3b]">
                {selectedPenguin.name} has sunk
              </h2>
              <p className="text-sm leading-relaxed text-[#38586b]">
                The small iceberg gave way and the God of Ocean claimed {selectedPenguin.name}. This
                penguin has been permanently removed from your glacier and colony.
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1d6fa3] px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-[#175b86]"
            >
              Return to Glacier <Icon name="arrow" />
            </Link>
          </div>
        ) : (
          <div className="flex h-full flex-col justify-between gap-5">
            <div className="flex flex-col gap-3">
              <span className="inline-flex items-center gap-1 self-start rounded-full border border-[#bbf7d0] bg-[#ecfdf3] px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#166534] uppercase">
                <Icon name="shield" /> Penguin Safe
              </span>
              <h2 className="text-2xl leading-snug font-extrabold text-[#122b3b]">App Closed</h2>
              <p className="text-sm leading-relaxed text-[#38586b]">
                You stepped away safely. {selectedPenguin.name} stays dry and warm on the glacier.
              </p>
            </div>
            <button
              type="button"
              onClick={reopen}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1d6fa3] px-4 py-3.5 text-sm font-extrabold text-white transition hover:bg-[#175b86]"
            >
              Reopen Screen <Icon name="arrow" />
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
