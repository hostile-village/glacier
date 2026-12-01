'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import * as THREE from 'three'

type PenguinOutfit = 'vest-beanie' | 'shades-band' | 'scarf' | 'backpack' | 'earmuffs'

export type ViewerPenguin = {
  name: string
  role: string
  buildLabel: string
  bio: string
  traits: string[]
  scale: number
  muscular: number
  backColor: number
  bellyColor: number
  outfit: PenguinOutfit
  accent: number
}

export type BuiltPenguin = {
  root: THREE.Group
  leftWing: THREE.Group
  rightWing: THREE.Group
}

export const BASE_VIEWER_PENGUINS: ViewerPenguin[] = [
  {
    name: 'Barnaby',
    role: 'Glacier Captain',
    buildLabel: 'Tall · Muscular',
    bio: 'Broad-shouldered and protective, Barnaby leads every ice expedition in his signature ribbed red puffer vest and navy knit beanie.',
    traits: ['Muscular Build', 'Red Puffer Vest', 'Navy Beanie', 'Calm Leader'],
    scale: 1.08,
    muscular: 1.28,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'vest-beanie',
    accent: 0xc23535,
  },
  {
    name: 'Rex',
    role: 'Ice-Lap Sprinter',
    buildLabel: 'Extra Buff',
    bio: 'The strongest waddler on the shelf. Rex never skips flipper day and keeps cool in dark shades and a striped sweatband.',
    traits: ['Extra Buff', 'Dark Shades', 'Striped Sweatband', 'High Energy'],
    scale: 1,
    muscular: 1.38,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'shades-band',
    accent: 0xd13838,
  },
  {
    name: 'Pip',
    role: 'Snowflake Scout',
    buildLabel: 'Small · Compact',
    bio: 'The tiniest and quickest penguin on the glacier, bundled up in soft grey plumage and a cozy red-and-white striped scarf.',
    traits: ['Compact Size', 'Grey Plumage', 'Striped Scarf', 'Nimble'],
    scale: 0.74,
    muscular: 1.02,
    backColor: 0x7b8691,
    bellyColor: 0xeef2f5,
    outfit: 'scarf',
    accent: 0xd63b3b,
  },
  {
    name: 'Scout',
    role: 'Ridge Navigator',
    buildLabel: 'Medium · Steady',
    bio: 'Always prepared for a long trek across the ice, carrying glacier rations and a compass inside a strapped tan explorer pack.',
    traits: ['Explorer Pack', 'Shoulder Straps', 'Steady Pace', 'Curious'],
    scale: 0.94,
    muscular: 1.06,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'backpack',
    accent: 0x9e7144,
  },
  {
    name: 'Mochi',
    role: 'Aurora Watcher',
    buildLabel: 'Athletic · Chill',
    bio: 'Loves crisp arctic breezes and stargazing from the highest glacier ridge, keeping warm with fluffy sky-blue winter earmuffs.',
    traits: ['Blue Earmuffs', 'Athletic Build', 'Night Owl', 'Easygoing'],
    scale: 0.98,
    muscular: 1.12,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'earmuffs',
    accent: 0x4e88c7,
  },
]

const NEW_PENGUIN_NAMES = ['Nova', 'Pebble', 'Waddle', 'Tango', 'Frost', 'Puck', 'Bubbles', 'Flurry']

export function getViewerPenguins(bonusPenguins: number, removedPenguinNames: string[] = []) {
  return [
    ...BASE_VIEWER_PENGUINS,
    ...Array.from({ length: bonusPenguins }, (_, index): ViewerPenguin => {
      const template = BASE_VIEWER_PENGUINS[(index + 2) % BASE_VIEWER_PENGUINS.length]
      const baseName = NEW_PENGUIN_NAMES[index % NEW_PENGUIN_NAMES.length]
      const nameCycle = Math.floor(index / NEW_PENGUIN_NAMES.length) + 1
      const name = nameCycle > 1 ? `${baseName} ${nameCycle}` : baseName
      return {
        ...template,
        name,
        role: 'Newest Colony Member',
        buildLabel: 'New Arrival',
        bio: `${name} is the newest penguin to join your glacier after a successful Yoink adventure.`,
        traits: ['New Arrival', 'Yoink Rescue', template.traits[0], template.traits[1]],
      }
    }),
  ].filter((entry) => !removedPenguinNames.includes(entry.name))
}

function getSkyTheme() {
  const now = new Date()
  const hour = now.getHours() + now.getMinutes() / 60
  if (hour >= 5 && hour < 7.5)
    return { top: '#7c9bd1', middle: '#cbb7d9', bottom: '#f7c7ab', sun: 0xffd5ba, hemi: 0xffe6d8 }
  if (hour >= 7.5 && hour < 11)
    return { top: '#68b6ec', middle: '#a9dcf8', bottom: '#e5f4ff', sun: 0xfff8ec, hemi: 0xffffff }
  if (hour >= 11 && hour < 16.5)
    return { top: '#429ee2', middle: '#8ed2fa', bottom: '#def2ff', sun: 0xfffdf5, hemi: 0xffffff }
  if (hour >= 16.5 && hour < 19.25)
    return { top: '#5365a8', middle: '#c77d8f', bottom: '#ffae7c', sun: 0xffb888, hemi: 0xffd1b5 }
  return { top: '#172547', middle: '#283d6b', bottom: '#425f91', sun: 0xd8e8ff, hemi: 0x9ab4e3 }
}

function material(color: number, roughness = 0.72) {
  return new THREE.MeshStandardMaterial({ color, roughness, flatShading: true })
}

function buildBodyGeometry(muscular: number, backHex: number, bellyHex: number) {
  const rings = [
    [0.12, 0.28, 0.29],
    [0.32, 0.45, 0.44],
    [0.62, 0.51 * (0.94 + 0.06 * muscular), 0.48],
    [0.95, 0.48 * muscular, 0.44 * (0.95 + 0.05 * muscular)],
    [1.24, 0.37 * (0.92 + 0.08 * muscular), 0.35],
    [1.44, 0.34, 0.34],
    [1.62, 0.28, 0.29],
    [1.74, 0.16, 0.17],
  ]
  const segments = 12
  const positions: number[] = []
  const colors: number[] = []
  const back = new THREE.Color(backHex)
  const belly = new THREE.Color(bellyHex)
  const ringVertices = rings.map(([y, rx, rz], ringIndex) =>
    Array.from({ length: segments }, (_, segment) => {
      const angle = (segment / segments) * Math.PI * 2
      return [Math.sin(angle) * rx, y, Math.cos(angle) * rz + (ringIndex >= 5 ? 0.03 : 0)]
    }),
  )

  const pushTriangle = (a: number[], b: number[], c: number[], color: THREE.Color) => {
    positions.push(...a, ...b, ...c)
    for (let index = 0; index < 3; index += 1) colors.push(color.r, color.g, color.b)
  }
  const isBelly = (ring: number, segment: number) => {
    const a = (segment / segments) * Math.PI * 2
    const b = ((segment + 1) / segments) * Math.PI * 2
    const middle = (Math.cos(a) + Math.cos(b)) * 0.5
    return middle > [0.18, 0.18, 0.18, 0.3, 0.42, 0.46, 1][ring]
  }

  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments
      const color = isBelly(ring, segment) ? belly : back
      pushTriangle(ringVertices[ring][segment], ringVertices[ring][next], ringVertices[ring + 1][next], color)
      pushTriangle(ringVertices[ring][segment], ringVertices[ring + 1][next], ringVertices[ring + 1][segment], color)
    }
  }
  const bottom = [0, rings[0][0] - 0.02, 0]
  const top = [0, rings.at(-1)![0] + 0.04, 0.03]
  for (let segment = 0; segment < segments; segment += 1) {
    const next = (segment + 1) % segments
    pushTriangle(bottom, ringVertices[0][next], ringVertices[0][segment], back)
    pushTriangle(top, ringVertices.at(-1)![segment], ringVertices.at(-1)![next], back)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

export function buildPenguin(config: ViewerPenguin): BuiltPenguin {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const coat = material(config.backColor)
  const orange = material(0xf2761b, 0.52)
  const bodyMesh = new THREE.Mesh(
    buildBodyGeometry(config.muscular, config.backColor, config.bellyColor),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, flatShading: true }),
  )
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  body.add(bodyMesh)

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 4), coat)
  tail.rotation.x = -Math.PI * 0.42
  tail.position.set(0, 0.23, -0.45)
  body.add(tail)

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 4), orange)
  beak.rotation.set(Math.PI * 0.56, 0, Math.PI * 0.25)
  beak.position.set(0, 1.44, 0.41)
  body.add(beak)

  const eyeGeometry = new THREE.CylinderGeometry(0.038, 0.038, 0.04, 6)
  eyeGeometry.rotateX(Math.PI * 0.5)
  const eyeMaterial = material(0x101214, 0.25)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeometry, eyeMaterial)
    eye.position.set(side * 0.135, 1.52, 0.33)
    eye.rotation.y = side * 0.32
    body.add(eye)
  }

  const flipperGeometry = new THREE.ConeGeometry(0.115 * (0.9 + 0.25 * config.muscular), 0.78, 4)
  flipperGeometry.scale(0.58, 1, 1.38)
  flipperGeometry.rotateX(Math.PI)
  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.43 * config.muscular, 1.12, -0.01)
    const wing = new THREE.Mesh(flipperGeometry, coat)
    wing.position.set(side * 0.05, -0.34, -0.02)
    wing.rotation.z = side * -0.18
    wing.castShadow = true
    pivot.add(wing)
    body.add(pivot)
    return pivot
  })

  const footGeometry = new THREE.CylinderGeometry(0.1, 0.18, 0.06, 3)
  footGeometry.scale(1.15, 1, 1.25)
  for (const x of [-0.18, 0.18]) {
    const foot = new THREE.Mesh(footGeometry, orange)
    foot.position.set(x, 0.03, 0.15)
    foot.castShadow = true
    root.add(foot)
  }

  const accent = material(config.accent, 0.78)
  const white = material(0xf5f7fa, 0.84)
  if (config.outfit === 'vest-beanie') {
    const vest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4 * config.muscular, 0.48 * config.muscular, 0.62, 10, 1, false, Math.PI * 0.35, Math.PI * 1.3),
      accent,
    )
    vest.position.set(0, 0.88, -0.01)
    body.add(vest)
    for (let row = 0; row < 3; row += 1) {
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.22 * config.muscular, 0.15, 0.24), accent)
        panel.position.set(side * 0.24 * config.muscular, 0.68 + row * 0.19, 0.28)
        panel.rotation.y = side * -0.28
        body.add(panel)
      }
    }
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.1, 10), material(0x264478, 0.85))
    brim.position.set(0, 1.66, 0.03)
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.27), material(0x264478, 0.85))
    crown.position.set(0, 1.76, 0.03)
    crown.scale.set(1.04, 0.78, 1.04)
    body.add(brim, crown)
  } else if (config.outfit === 'shades-band') {
    const shades = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.18, metalness: 0.55, flatShading: true })
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), shades)
      lens.position.set(side * 0.13, 1.52, 0.36)
      lens.rotation.y = side * 0.25
      body.add(lens)
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.04), shades)
    bridge.position.set(0, 1.53, 0.38)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.3, 0.07, 10), accent)
    band.position.set(0, 1.63, 0.03)
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.305, 0.025, 10), white)
    stripe.position.copy(band.position)
    body.add(bridge, band, stripe)
  } else if (config.outfit === 'scarf') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.08, 5, 12), accent)
    ring.rotation.x = Math.PI * 0.5
    ring.position.set(0, 1.24, 0.02)
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.035, 4, 12), white)
    stripe.rotation.x = Math.PI * 0.5
    stripe.position.set(0, 1.24, 0.04)
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.06), accent)
    scarfTail.position.set(0.16, 1.06, 0.38)
    scarfTail.rotation.z = -0.18
    body.add(ring, stripe, scarfTail)
  } else if (config.outfit === 'backpack') {
    const strap = material(0x6e4a28, 0.8)
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), accent)
    pack.position.set(0, 0.86, -0.45)
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.26), strap)
    flap.position.set(0, 1.05, -0.45)
    body.add(pack, flap)
    for (const side of [-1, 1]) {
      const shoulderStrap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 4, 8, Math.PI), strap)
      shoulderStrap.rotation.y = Math.PI * 0.5
      shoulderStrap.position.set(side * 0.18, 0.96, -0.22)
      body.add(shoulderStrap)
    }
  } else {
    for (const side of [-1, 1]) {
      const muff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115), accent)
      muff.position.set(side * 0.33, 1.5, 0.03)
      body.add(muff)
    }
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.034, 5, 12, Math.PI), accent)
    arc.position.set(0, 1.52, 0.03)
    body.add(arc)
  }

  root.scale.setScalar(config.scale)
  return { root, leftWing: wings[0], rightWing: wings[1] }
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    object.geometry.dispose()
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    materials.forEach((entry) => entry.dispose())
  })
}

function ArrowIcon({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 6 6 6-6 6'} />
    </svg>
  )
}

export function ColonyViewer({
  darkMode,
  bonusPenguins,
  removedPenguinNames,
  viewedBonusPenguins,
  onBonusPenguinViewed,
  onClose,
}: {
  darkMode: boolean
  bonusPenguins: number
  removedPenguinNames: string[]
  viewedBonusPenguins: number
  onBonusPenguinViewed: (viewedCount: number) => void
  onClose: () => void
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const modelSetterRef = useRef<((penguin: ViewerPenguin) => void) | null>(null)
  const draggingRef = useRef(false)
  const lastPointerXRef = useRef(0)
  const targetSpinRef = useRef(-0.35)
  const currentIndexRef = useRef(0)
  const panelPointerXRef = useRef(0)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [hasSpun, setHasSpun] = useState(false)
  const skyRef = useRef(getSkyTheme())
  const viewerPenguins = useMemo(
    () => getViewerPenguins(bonusPenguins, removedPenguinNames),
    [bonusPenguins, removedPenguinNames],
  )
  const penguin = viewerPenguins[currentIndex]
  const hasUnreadPenguins = bonusPenguins > viewedBonusPenguins

  const selectPenguin = useCallback((index: number) => {
    const normalized = (index + viewerPenguins.length) % viewerPenguins.length
    currentIndexRef.current = normalized
    setCurrentIndex(normalized)
    const originalIndex = BASE_VIEWER_PENGUINS.findIndex((entry) => entry.name === viewerPenguins[normalized]?.name)
    if (originalIndex === -1) {
      const generatedIndex = Array.from({ length: bonusPenguins }, (_, index) => {
        const baseName = NEW_PENGUIN_NAMES[index % NEW_PENGUIN_NAMES.length]
        const cycle = Math.floor(index / NEW_PENGUIN_NAMES.length) + 1
        return cycle > 1 ? `${baseName} ${cycle}` : baseName
      }).indexOf(viewerPenguins[normalized]?.name)
      if (generatedIndex >= 0) onBonusPenguinViewed(generatedIndex + 1)
    }
  }, [onBonusPenguinViewed, viewerPenguins.length])

  useEffect(() => {
    if (penguin) modelSetterRef.current?.(penguin)
  }, [penguin])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft') selectPenguin(currentIndexRef.current - 1)
      if (event.key === 'ArrowRight') selectPenguin(currentIndexRef.current + 1)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, selectPenguin])

  useEffect(() => {
    const mount = mountRef.current
    const initialPenguin = viewerPenguins[currentIndexRef.current]
    if (!mount || !initialPenguin) return

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50)
    camera.position.set(0, 1.45, 4.4)
    camera.lookAt(0, 0.85, 0)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.className = 'h-full w-full touch-none'
    renderer.domElement.setAttribute('aria-label', 'Rotatable 3D penguin')
    mount.appendChild(renderer.domElement)

    const sky = skyRef.current
    scene.add(new THREE.HemisphereLight(sky.hemi, 0x7dc4e6, 0.9))
    const keyLight = new THREE.DirectionalLight(sky.sun, 0.95)
    keyLight.position.set(3.5, 6, 4.5)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.set(1024, 1024)
    scene.add(keyLight)
    const rimLight = new THREE.DirectionalLight(0xbbe8ff, 0.4)
    rimLight.position.set(-4, 3, -3)
    scene.add(rimLight)

    const pedestal = new THREE.Group()
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.18, 9), material(0xf4faff))
    top.position.y = -0.09
    top.receiveShadow = true
    const base = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.75, 9), material(0x62cbe8, 0.45))
    base.rotation.x = Math.PI
    base.position.y = -0.55
    pedestal.add(top, base)
    scene.add(pedestal)

    let activePenguin: BuiltPenguin | null = null
    let bounceTime = 0
    let spinAngle = -0.35
    modelSetterRef.current = (nextPenguin) => {
      if (activePenguin) {
        scene.remove(activePenguin.root)
        disposeObject(activePenguin.root)
      }
      activePenguin = buildPenguin(nextPenguin)
      scene.add(activePenguin.root)
      bounceTime = 0
      targetSpinRef.current = -0.35
    }
    modelSetterRef.current(initialPenguin)

    const resize = () => {
      const width = mount.clientWidth || 390
      const height = mount.clientHeight || 480
      camera.aspect = width / Math.max(1, height)
      camera.fov = width < height ? 38 : 34
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(mount)
    resize()

    let frame = 0
    let previousTime = performance.now()
    const animate = (time: number) => {
      frame = requestAnimationFrame(animate)
      const delta = Math.min((time - previousTime) / 1000, 0.05)
      previousTime = time
      if (!draggingRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        targetSpinRef.current += delta * 0.25
      }
      spinAngle += (targetSpinRef.current - spinAngle) * Math.min(1, delta * 10)
      if (activePenguin) {
        bounceTime += delta
        activePenguin.root.position.y =
          bounceTime < 0.35 ? Math.sin((bounceTime / 0.35) * Math.PI) * 0.14 : 0
        activePenguin.root.rotation.y = spinAngle
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          activePenguin.leftWing.rotation.z = 0.1 + Math.sin(time * 0.003) * 0.08
          activePenguin.rightWing.rotation.z = -0.1 - Math.sin(time * 0.003) * 0.08
        }
      }
      pedestal.rotation.y = spinAngle * 0.35
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      modelSetterRef.current = null
      if (activePenguin) disposeObject(activePenguin.root)
      disposeObject(pedestal)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [])

  const handleStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return
    draggingRef.current = true
    lastPointerXRef.current = event.clientX
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const handleStagePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    const delta = event.clientX - lastPointerXRef.current
    lastPointerXRef.current = event.clientX
    targetSpinRef.current += delta * 0.012
    if (Math.abs(delta) > 3) setHasSpun(true)
  }
  const handleStagePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const sky = skyRef.current
  const skyBackground = darkMode
    ? 'linear-gradient(180deg, #111a35 0%, #1c2748 48%, #28395e 100%)'
    : `linear-gradient(180deg, ${sky.top} 0%, ${sky.middle} 48%, ${sky.bottom} 100%)`
  if (!penguin) {
    return (
      <div
        className={`fixed inset-x-0 bottom-0 z-[120] grid h-[calc(100dvh-var(--app-status-bar-space))] place-items-center p-6 ${darkMode ? 'text-[#f2efff]' : 'text-[#163244]'}`}
        style={{ top: 'var(--app-status-bar-space)', background: skyBackground }}
        role="dialog"
        aria-modal="true"
        aria-label="My Colony penguin viewer"
      >
        <div
          className={`w-full max-w-sm rounded-[28px] p-7 text-center shadow-xl backdrop-blur-xl ${darkMode ? 'bg-[#171b37]/95' : 'bg-white/90'}`}
        >
          <h1
            className={`text-2xl font-extrabold ${darkMode ? 'text-[#f2efff]' : 'text-[#122b3b]'}`}
          >
            Your colony is empty
          </h1>
          <p className={`mt-2 text-sm ${darkMode ? 'text-[#aaa9c7]' : 'text-[#38586b]'}`}>
            There are no penguins left on your glacier.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-6 inline-flex w-full items-center justify-center gap-1 rounded-2xl bg-[#1d6fa3] px-4 py-3 text-sm font-extrabold text-white"
          >
            <ArrowIcon direction="left" /> Exit
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-[120] grid h-[calc(100dvh-var(--app-status-bar-space))] grid-rows-[minmax(320px,56%)_minmax(0,1fr)] overflow-hidden min-[520px]:landscape:grid-cols-[1.15fr_1fr] min-[520px]:landscape:grid-rows-1 ${darkMode ? 'text-[#f2efff]' : 'text-[#163244]'}`}
      style={{ top: 'var(--app-status-bar-space)', background: skyBackground }}
      role="dialog"
      aria-modal="true"
      aria-label="My Colony penguin viewer"
    >
      <section
        className="relative min-h-[320px] cursor-grab overflow-hidden active:cursor-grabbing"
        aria-label="3D Penguin Stage"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerEnd}
        onPointerCancel={handleStagePointerEnd}
      >
        <div ref={mountRef} className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`pointer-events-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold shadow-sm backdrop-blur-md transition ${darkMode ? 'bg-[#20294a]/90 text-[#e4e3ff] hover:bg-[#2b365d]' : 'bg-white/80 text-[#193b50] hover:bg-white'}`}
            aria-label="Exit My Colony"
          >
            <ArrowIcon direction="left" />
            Exit
          </button>
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-bold tabular-nums shadow-sm backdrop-blur-md ${darkMode ? 'bg-[#20294a]/90 text-[#e4e3ff]' : 'bg-white/80 text-[#193b50]'}`}
          >
            {currentIndex + 1} / {viewerPenguins.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => selectPenguin(currentIndex - 1)}
          className={`absolute top-1/2 left-3 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full border shadow-[0_6px_18px_rgba(15,45,70,.14)] backdrop-blur-md transition hover:scale-105 active:scale-95 ${darkMode ? 'border-[#58618a]/80 bg-[#20294a]/90 text-[#e4e3ff] hover:bg-[#2b365d]' : 'border-white/85 bg-white/85 text-[#17364a] hover:bg-white'}`}
          aria-label="Previous penguin"
        >
          <ArrowIcon direction="left" />
        </button>
        <button
          type="button"
          onClick={() => selectPenguin(currentIndex + 1)}
          className={`absolute top-1/2 right-3 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-full border shadow-[0_6px_18px_rgba(15,45,70,.14)] backdrop-blur-md transition hover:scale-105 active:scale-95 ${darkMode ? 'border-[#58618a]/80 bg-[#20294a]/90 text-[#e4e3ff] hover:bg-[#2b365d]' : 'border-white/85 bg-white/85 text-[#17364a] hover:bg-white'}`}
          aria-label="Next penguin"
        >
          <ArrowIcon direction="right" />
          {hasUnreadPenguins && (
            <span
              className={`absolute -top-1 -right-1 grid size-5 place-items-center rounded-full border-2 bg-[#e84d4d] text-[11px] leading-none font-black text-white shadow-sm ${darkMode ? 'border-[#20294a]' : 'border-white'}`}
              aria-label="New penguin ahead"
            >
              !
            </span>
          )}
        </button>
        <div
          className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap backdrop-blur-md transition-opacity duration-300 ${darkMode ? 'bg-[#20294a]/80 text-[#c5c7e6]' : 'bg-white/70 text-[#214b63]'} ${hasSpun ? 'opacity-0' : 'opacity-100'}`}
        >
          Drag to spin · Swipe to switch
        </div>
      </section>

      <section
        className={`relative z-10 flex min-h-0 flex-col justify-between gap-4 overflow-y-auto rounded-t-[28px] px-5 py-5 shadow-[0_-10px_30px_rgba(18,56,82,.12)] backdrop-blur-xl min-[520px]:landscape:rounded-t-none min-[520px]:landscape:rounded-l-[28px] min-[520px]:landscape:px-7 min-[520px]:landscape:py-7 min-[520px]:landscape:shadow-[-10px_0_30px_rgba(18,56,82,.12)] ${darkMode ? 'bg-[#171b37]/95' : 'bg-white/92'}`}
        aria-label="Penguin Details"
        onPointerDown={(event) => {
          panelPointerXRef.current = event.clientX
        }}
        onPointerUp={(event) => {
          const delta = event.clientX - panelPointerXRef.current
          if (Math.abs(delta) > 42) selectPenguin(currentIndex + (delta < 0 ? 1 : -1))
        }}
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span
                className={`text-xs font-bold tracking-wider uppercase ${darkMode ? 'text-[#a89dff]' : 'text-[#1d6289]'}`}
              >
                {penguin.role}
              </span>
              <h1
                className={`text-[28px] leading-tight font-extrabold tracking-[-.03em] ${darkMode ? 'text-[#f2efff]' : 'text-[#122b3b]'}`}
              >
                {penguin.name}
              </h1>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${darkMode ? 'bg-[#29264c] text-[#c5bcff]' : 'bg-[#e6f3fb] text-[#1a628a]'}`}
            >
              {penguin.buildLabel}
            </span>
          </div>
          <p
            className={`text-sm leading-relaxed ${darkMode ? 'text-[#c2c1dc]' : 'text-[#38586b]'}`}
          >
            {penguin.bio}
          </p>
          <div className="flex flex-col gap-2">
            <span
              className={`text-[11px] font-bold tracking-wider uppercase ${darkMode ? 'text-[#aaa9c7]' : 'text-[#466475]'}`}
            >
              Characteristics
            </span>
            <div className="flex flex-wrap gap-2">
              {penguin.traits.map((trait) => (
                <span
                  key={trait}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${darkMode ? 'border-[#383c64] bg-[#25294d] text-[#d5d3f0]' : 'border-[#d6eaf7] bg-[#f0f7fc] text-[#1f4961]'}`}
                >
                  {trait}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div
          className={`flex items-center justify-center gap-3 border-t pt-3 ${darkMode ? 'border-[#383c64]' : 'border-[#d8e8f2]'}`}
        >
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Select penguin">
            {viewerPenguins.map((entry, index) => (
              <button
                key={entry.name}
                type="button"
                role="tab"
                aria-selected={index === currentIndex}
                aria-label={`View ${entry.name}`}
                onClick={() => selectPenguin(index)}
                className={`h-2 rounded-full transition-all ${index === currentIndex ? `w-6 ${darkMode ? 'bg-[#a89dff]' : 'bg-[#1d6fa3]'}` : `w-2 ${darkMode ? 'bg-[#555a83] hover:bg-[#7379a8]' : 'bg-[#c5dceb] hover:bg-[#9bc3dd]'}`}`}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
