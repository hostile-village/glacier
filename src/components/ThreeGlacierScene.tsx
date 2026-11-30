'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

type SkyTheme = {
  label: string
  top: string
  middle: string
  horizon: string
  fog: number
  light: number
  water: number
  night: boolean
  sun: [number, number, number]
}

type PenguinAgent = {
  root: THREE.Group
  body: THREE.Group
  leftFoot: THREE.Group
  rightFoot: THREE.Group
  leftWing: THREE.Group
  rightWing: THREE.Group
  target: THREE.Vector2
  speed: number
  phase: number
  wait: number
}

function getSkyTheme(): SkyTheme {
  const now = new Date()
  const hour = now.getHours() + now.getMinutes() / 60
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

  if (hour >= 5 && hour < 7.5) {
    return {
      label: `${time} · Dawn`,
      top: '#6f92c8',
      middle: '#c9b3d6',
      horizon: '#f8c3a5',
      fog: 0xe6c8be,
      light: 0xffcfb0,
      water: 0x2b7fa3,
      night: false,
      sun: [7, 4.5, -5],
    }
  }
  if (hour >= 7.5 && hour < 11) {
    return {
      label: `${time} · Morning`,
      top: '#63b3eb',
      middle: '#a6daf8',
      horizon: '#e4f4ff',
      fog: 0xd6eefc,
      light: 0xfff8eb,
      water: 0x268fc2,
      night: false,
      sun: [6, 9, 5],
    }
  }
  if (hour >= 11 && hour < 16.5) {
    return {
      label: `${time} · Day`,
      top: '#3c9be0',
      middle: '#8ad0fa',
      horizon: '#ddf2ff',
      fog: 0xd0ecfc,
      light: 0xfffdf5,
      water: 0x1e88bd,
      night: false,
      sun: [4, 12, 5],
    }
  }
  if (hour >= 16.5 && hour < 19.25) {
    return {
      label: `${time} · Sunset`,
      top: '#4f62a6',
      middle: '#c97c8e',
      horizon: '#ffaa78',
      fog: 0xe8a58f,
      light: 0xffb380,
      water: 0x2a6c94,
      night: false,
      sun: [-7, 4, -4],
    }
  }
  if (hour >= 19.25 && hour < 21) {
    return {
      label: `${time} · Dusk`,
      top: '#1a2547',
      middle: '#364575',
      horizon: '#75658e',
      fog: 0x454a70,
      light: 0xc2cfff,
      water: 0x18486e,
      night: true,
      sun: [-6, 7, -5],
    }
  }
  return {
    label: `${time} · Night`,
    top: '#0a1226',
    middle: '#152547',
    horizon: '#27416b',
    fog: 0x1a2d4f,
    light: 0xd6e6ff,
    water: 0x103859,
    night: true,
    sun: [-5, 9, -6],
  }
}

type PenguinOutfit =
  | 'vest_beanie'
  | 'shades_band'
  | 'scarf'
  | 'backpack'
  | 'earmuffs'
  | 'bowtie'
  | 'beanie_scarf'

type PenguinPreset = {
  scale: number
  muscular: number
  backColor: number
  bellyColor: number
  outfit: PenguinOutfit
  vestColor?: number
  hatColor?: number
  bandColor?: number
  scarfColor?: number
  packColor?: number
  muffColor?: number
  tieColor?: number
}

const PENGUIN_PRESETS: PenguinPreset[] = [
  {
    scale: 0.275,
    muscular: 1.28,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'vest_beanie',
    vestColor: 0xc23535,
    hatColor: 0x264478,
  },
  {
    scale: 0.255,
    muscular: 1.36,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'shades_band',
    bandColor: 0xd13838,
  },
  {
    scale: 0.185,
    muscular: 1.02,
    backColor: 0x7b8691,
    bellyColor: 0xeef2f5,
    outfit: 'scarf',
    scarfColor: 0xd63b3b,
  },
  {
    scale: 0.235,
    muscular: 1.06,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'backpack',
    packColor: 0x9e7144,
  },
  {
    scale: 0.245,
    muscular: 1.12,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'earmuffs',
    muffColor: 0x4e88c7,
  },
  {
    scale: 0.26,
    muscular: 1.3,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'bowtie',
    tieColor: 0xe6a117,
  },
  {
    scale: 0.21,
    muscular: 1.04,
    backColor: 0x1f2328,
    bellyColor: 0xf3ede2,
    outfit: 'beanie_scarf',
    hatColor: 0x2f855a,
    scarfColor: 0xf6ad55,
  },
]

function makePenguinBodyGeometry(muscular: number, backHex: number, bellyHex: number) {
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
  const cream = new THREE.Color(bellyHex)

  const ringVertices = rings.map(([y, radiusX, radiusZ], ringIndex) =>
    Array.from({ length: segments }, (_, segmentIndex) => {
      const angle = (segmentIndex / segments) * Math.PI * 2
      const zShift = ringIndex >= 5 ? 0.03 : 0
      return [Math.sin(angle) * radiusX, y, Math.cos(angle) * radiusZ + zShift] as [
        number,
        number,
        number,
      ]
    }),
  )

  const addTriangle = (
    first: [number, number, number],
    second: [number, number, number],
    third: [number, number, number],
    color: THREE.Color,
  ) => {
    positions.push(...first, ...second, ...third)
    for (let vertex = 0; vertex < 3; vertex += 1) colors.push(color.r, color.g, color.b)
  }

  const isCreamPanel = (ringIndex: number, segmentIndex: number) => {
    const firstAngle = (segmentIndex / segments) * Math.PI * 2
    const secondAngle = ((segmentIndex + 1) / segments) * Math.PI * 2
    const front = (Math.cos(firstAngle) + Math.cos(secondAngle)) * 0.5
    if (ringIndex <= 2) return front > 0.18
    if (ringIndex === 3) return front > 0.3
    if (ringIndex === 4) return front > 0.42
    if (ringIndex === 5) return front > 0.46
    return false
  }

  for (let ringIndex = 0; ringIndex < rings.length - 1; ringIndex += 1) {
    for (let segmentIndex = 0; segmentIndex < segments; segmentIndex += 1) {
      const next = (segmentIndex + 1) % segments
      const color = isCreamPanel(ringIndex, segmentIndex) ? cream : back
      addTriangle(
        ringVertices[ringIndex][segmentIndex],
        ringVertices[ringIndex][next],
        ringVertices[ringIndex + 1][next],
        color,
      )
      addTriangle(
        ringVertices[ringIndex][segmentIndex],
        ringVertices[ringIndex + 1][next],
        ringVertices[ringIndex + 1][segmentIndex],
        color,
      )
    }
  }

  const bottomCenter: [number, number, number] = [0, rings[0][0] - 0.02, 0]
  const topCenter: [number, number, number] = [0, rings.at(-1)![0] + 0.04, 0.03]
  for (let segmentIndex = 0; segmentIndex < segments; segmentIndex += 1) {
    const next = (segmentIndex + 1) % segments
    addTriangle(bottomCenter, ringVertices[0][next], ringVertices[0][segmentIndex], back)
    addTriangle(
      topCenter,
      ringVertices[ringVertices.length - 1][segmentIndex],
      ringVertices[ringVertices.length - 1][next],
      back,
    )
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

function makePenguin(index: number) {
  const preset = PENGUIN_PRESETS[index % PENGUIN_PRESETS.length]
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const back = new THREE.MeshStandardMaterial({
    color: preset.backColor,
    roughness: 0.72,
    flatShading: true,
  })
  const orange = new THREE.MeshStandardMaterial({
    color: 0xf2761b,
    roughness: 0.52,
    flatShading: true,
  })
  const eyeMaterial = new THREE.MeshStandardMaterial({
    color: 0x101214,
    roughness: 0.25,
    flatShading: true,
  })
  const vertexMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    flatShading: true,
  })

  const bodyMesh = new THREE.Mesh(
    makePenguinBodyGeometry(preset.muscular, preset.backColor, preset.bellyColor),
    vertexMaterial,
  )
  bodyMesh.castShadow = true
  bodyMesh.receiveShadow = true
  body.add(bodyMesh)

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 4), back)
  tail.rotation.x = -Math.PI * 0.42
  tail.position.set(0, 0.23, -0.45)
  tail.castShadow = true
  body.add(tail)

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 4), orange)
  beak.rotation.x = Math.PI * 0.56
  beak.rotation.z = Math.PI * 0.25
  beak.position.set(0, 1.44, 0.41)
  beak.castShadow = true
  body.add(beak)

  const eyeGeometry = new THREE.CylinderGeometry(0.038, 0.038, 0.04, 6)
  eyeGeometry.rotateX(Math.PI * 0.5)
  const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
  leftEye.position.set(-0.135, 1.52, 0.33)
  leftEye.rotation.y = -0.32
  const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
  rightEye.position.set(0.135, 1.52, 0.33)
  rightEye.rotation.y = 0.32
  body.add(leftEye, rightEye)

  const wingGeometry = new THREE.ConeGeometry(0.115 * (0.9 + 0.25 * preset.muscular), 0.78, 4)
  wingGeometry.scale(0.58, 1, 1.38)
  wingGeometry.rotateX(Math.PI)
  const leftWing = new THREE.Group()
  leftWing.position.set(-0.43 * preset.muscular, 1.12, -0.01)
  const leftWingMesh = new THREE.Mesh(wingGeometry, back)
  leftWingMesh.position.set(-0.05, -0.34, -0.02)
  leftWingMesh.rotation.z = 0.18
  leftWingMesh.castShadow = true
  leftWing.add(leftWingMesh)
  body.add(leftWing)

  const rightWing = new THREE.Group()
  rightWing.position.set(0.43 * preset.muscular, 1.12, -0.01)
  const rightWingMesh = new THREE.Mesh(wingGeometry, back)
  rightWingMesh.position.set(0.05, -0.34, -0.02)
  rightWingMesh.rotation.z = -0.18
  rightWingMesh.castShadow = true
  rightWing.add(rightWingMesh)
  body.add(rightWing)

  const footGeometry = new THREE.CylinderGeometry(0.1, 0.18, 0.06, 3)
  footGeometry.scale(1.15, 1, 1.25)
  const ankleGeometry = new THREE.CylinderGeometry(0.055, 0.065, 0.13, 5)
  const makeFoot = (x: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(x, 0.15, 0.04)
    const ankle = new THREE.Mesh(ankleGeometry, orange)
    ankle.position.set(0, -0.06, 0)
    const foot = new THREE.Mesh(footGeometry, orange)
    foot.position.set(0, -0.12, 0.11)
    foot.castShadow = true
    pivot.add(ankle, foot)
    root.add(pivot)
    return pivot
  }
  const leftFoot = makeFoot(-0.18)
  const rightFoot = makeFoot(0.18)

  const material = (color: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true })

  if (preset.outfit === 'vest_beanie') {
    const vest = material(preset.vestColor!)
    const vestBack = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.4 * preset.muscular,
        0.48 * preset.muscular,
        0.62,
        10,
        1,
        false,
        Math.PI * 0.35,
        Math.PI * 1.3,
      ),
      vest,
    )
    vestBack.position.set(0, 0.88, -0.01)
    vestBack.scale.set(1.05, 1, 0.98)
    body.add(vestBack)
    for (let row = 0; row < 3; row += 1) {
      const y = 0.68 + row * 0.19
      const leftPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.22 * preset.muscular, 0.15, 0.24),
        vest,
      )
      leftPanel.position.set(-0.24 * preset.muscular, y, 0.28)
      leftPanel.rotation.y = 0.28
      const rightPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.22 * preset.muscular, 0.15, 0.24),
        vest,
      )
      rightPanel.position.set(0.24 * preset.muscular, y, 0.28)
      rightPanel.rotation.y = -0.28
      body.add(leftPanel, rightPanel)
    }
    const hat = material(preset.hatColor!)
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.1, 10), hat)
    brim.position.set(0, 1.66, 0.03)
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.27, 0), hat)
    crown.position.set(0, 1.76, 0.03)
    crown.scale.set(1.04, 0.78, 1.04)
    body.add(brim, crown)
  } else if (preset.outfit === 'shades_band') {
    const shades = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.18,
      metalness: 0.55,
      flatShading: true,
    })
    const lensGeometry = new THREE.BoxGeometry(0.14, 0.08, 0.05)
    const leftLens = new THREE.Mesh(lensGeometry, shades)
    leftLens.position.set(-0.13, 1.52, 0.36)
    leftLens.rotation.y = -0.25
    const rightLens = new THREE.Mesh(lensGeometry, shades)
    rightLens.position.set(0.13, 1.52, 0.36)
    rightLens.rotation.y = 0.25
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.04), shades)
    bridge.position.set(0, 1.53, 0.38)
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.29, 0.3, 0.07, 10),
      material(preset.bandColor!),
    )
    band.position.set(0, 1.63, 0.03)
    body.add(leftLens, rightLens, bridge, band)
  } else if (preset.outfit === 'scarf' || preset.outfit === 'beanie_scarf') {
    const scarf = material(preset.scarfColor!)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.08, 5, 12), scarf)
    ring.rotation.x = Math.PI * 0.5
    ring.position.set(0, 1.24, 0.02)
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.06), scarf)
    scarfTail.position.set(0.16, 1.06, 0.38)
    scarfTail.rotation.z = -0.18
    body.add(ring, scarfTail)
    if (preset.outfit === 'beanie_scarf') {
      const beanie = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.27, 0),
        material(preset.hatColor!),
      )
      beanie.position.set(0, 1.74, 0.03)
      beanie.scale.set(1.05, 0.72, 1.05)
      body.add(beanie)
    }
  } else if (preset.outfit === 'backpack') {
    const pack = material(preset.packColor!)
    const packMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.24), pack)
    packMesh.position.set(0, 0.86, -0.45)
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.26), material(0x6e4a28))
    flap.position.set(0, 1.05, -0.45)
    body.add(packMesh, flap)
  } else if (preset.outfit === 'earmuffs') {
    const muff = material(preset.muffColor!)
    const leftMuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 0), muff)
    leftMuff.position.set(-0.33, 1.5, 0.03)
    const rightMuff = leftMuff.clone()
    rightMuff.position.x = 0.33
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.034, 5, 12, Math.PI), muff)
    arc.position.set(0, 1.52, 0.03)
    body.add(leftMuff, rightMuff, arc)
  } else {
    const tie = material(preset.tieColor!)
    const leftTie = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.15, 4), tie)
    leftTie.rotation.z = -Math.PI * 0.5
    leftTie.position.set(-0.07, 1.22, 0.38)
    const rightTie = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.15, 4), tie)
    rightTie.rotation.z = Math.PI * 0.5
    rightTie.position.set(0.07, 1.22, 0.38)
    body.add(leftTie, rightTie)
  }

  root.scale.setScalar(preset.scale)
  return { root, body, leftFoot, rightFoot, leftWing, rightWing }
}

const LIGHT_GLACIER_THEME: SkyTheme = {
  label: 'Day · Glacial White',
  top: '#dff3ff',
  middle: '#f2faff',
  horizon: '#ffffff',
  fog: 0xf4fbff,
  light: 0xffffff,
  water: 0xdaf2ff,
  night: false,
  sun: [4, 12, 5],
}

export function ThreeGlacierScene({
  darkMode = false,
  penguinCount = 0,
}: {
  darkMode?: boolean
  penguinCount?: number
}) {
  const mountRef = useRef<HTMLDivElement>(null)
  const [isMaximized, setIsMaximized] = useState(false)
  const [dragHintHidden, setDragHintHidden] = useState(false)
  const darkTheme = useRef(getSkyTheme()).current
  const theme = darkMode ? darkTheme : LIGHT_GLACIER_THEME
  const exactPenguinCount = Math.max(0, Math.floor(penguinCount))

  useEffect(() => {
    const root = document.documentElement
    const colors = darkMode
      ? {
          '--scene-sky-top': theme.top,
          '--scene-sky-middle': theme.middle,
          '--scene-horizon': theme.horizon,
          '--scene-water': '#121932',
          '--scene-deep-water': '#0c1225',
        }
      : {
          '--scene-sky-top': theme.top,
          '--scene-sky-middle': theme.middle,
          '--scene-horizon': theme.horizon,
          '--scene-water': '#ffffff',
          '--scene-deep-water': '#ffffff',
        }

    Object.entries(colors).forEach(([name, value]) => root.style.setProperty(name, value))
    return () => Object.keys(colors).forEach((name) => root.style.removeProperty(name))
  }, [darkMode, theme])

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(theme.fog, 0.023)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.className = 'h-full w-full touch-none'
    renderer.domElement.setAttribute('aria-hidden', 'true')
    mount.prepend(renderer.domElement)

    scene.add(
      new THREE.HemisphereLight(
        theme.night ? 0x7090c9 : 0xffffff,
        theme.night ? 0x183452 : 0x6cb8de,
        0.9,
      ),
    )
    const sunlight = new THREE.DirectionalLight(theme.light, theme.night ? 0.62 : 1)
    sunlight.position.set(...theme.sun)
    sunlight.castShadow = true
    sunlight.shadow.mapSize.set(1024, 1024)
    sunlight.shadow.camera.left = -6
    sunlight.shadow.camera.right = 6
    sunlight.shadow.camera.top = 6
    sunlight.shadow.camera.bottom = -6
    scene.add(sunlight)

    const celestial = new THREE.Mesh(
      new THREE.IcosahedronGeometry(theme.night ? 0.58 : 0.72, 1),
      new THREE.MeshBasicMaterial({ color: theme.night ? 0xf0f6ff : theme.light }),
    )
    celestial.position.set(theme.sun[0] * 1.7, Math.max(4.5, theme.sun[1] * 0.8), -18)
    scene.add(celestial)

    if (theme.night) {
      const positions = new Float32Array(180 * 3)
      for (let index = 0; index < positions.length; index += 3) {
        const theta = Math.random() * Math.PI * 2
        const radius = 24 + Math.random() * 8
        positions[index] = Math.sin(theta) * radius
        positions[index + 1] = 3 + Math.random() * 15
        positions[index + 2] = Math.cos(theta) * radius
      }
      const starGeometry = new THREE.BufferGeometry()
      starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
      scene.add(
        new THREE.Points(
          starGeometry,
          new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.15,
            transparent: true,
            opacity: 0.8,
          }),
        ),
      )
    }

    const waterGeometry = new THREE.PlaneGeometry(60, 60, 28, 28)
    waterGeometry.rotateX(-Math.PI / 2)
    const waterBase = Float32Array.from(
      { length: waterGeometry.attributes.position.count },
      () => (Math.random() - 0.5) * 0.05,
    )
    const water = new THREE.Mesh(
      waterGeometry,
      new THREE.MeshStandardMaterial({
        color: theme.water,
        roughness: 0.26,
        metalness: 0.12,
        flatShading: true,
        transparent: true,
        opacity: 0.9,
      }),
    )
    water.position.y = -0.34
    water.receiveShadow = true
    scene.add(water)

    const world = new THREE.Group()
    const glacier = new THREE.Group()
    world.add(glacier)
    scene.add(world)

    const snow = new THREE.MeshStandardMaterial({
      color: 0xf4faff,
      roughness: 0.72,
      flatShading: true,
    })
    const ice = new THREE.MeshStandardMaterial({
      color: 0x9ee5f8,
      roughness: 0.45,
      flatShading: true,
    })
    const deepIce = new THREE.MeshStandardMaterial({
      color: 0x42b4d5,
      roughness: 0.5,
      flatShading: true,
    })
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.78, 0.3, 11), snow)
    top.castShadow = true
    top.receiveShadow = true
    glacier.add(top)
    const middle = new THREE.Mesh(new THREE.CylinderGeometry(2.76, 2.25, 0.68, 11), ice)
    middle.position.y = -0.5
    middle.castShadow = true
    glacier.add(middle)
    const keel = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.5, 9), deepIce)
    keel.rotation.x = Math.PI
    keel.position.y = -1.58
    glacier.add(keel)

    const obstaclePositions = [
      [-1.75, -1.2, 0.48, 0.9],
      [1.7, -1.3, 0.52, 1.05],
      [0.2, -2, 0.38, 0.7],
    ] as const
    for (const [x, z, radius, height] of obstaclePositions) {
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 5),
        Math.random() > 0.5 ? ice : snow,
      )
      peak.position.set(x, height * 0.42, z)
      peak.castShadow = true
      glacier.add(peak)
    }

    const agents: PenguinAgent[] = []
    let glacierScale = 1
    let targetScale = 1
    const walkRadius = () => 2.05 * glacierScale
    const snowSurfaceHeight = () => 0.15 * glacierScale + 0.005
    const pickTarget = (agent: PenguinAgent) => {
      const angle = Math.random() * Math.PI * 2
      const distance = Math.sqrt(Math.random()) * walkRadius()
      agent.target.set(Math.cos(angle) * distance, Math.sin(angle) * distance)
    }
    const spawn = () => {
      const rig = makePenguin(agents.length)
      const angle = Math.random() * Math.PI * 2
      const distance = 0.4 + Math.random() * 1.25
      rig.root.position.set(
        Math.cos(angle) * distance,
        snowSurfaceHeight(),
        Math.sin(angle) * distance,
      )
      world.add(rig.root)
      const agent: PenguinAgent = {
        ...rig,
        target: new THREE.Vector2(),
        speed: 0.42 + Math.random() * 0.2,
        phase: Math.random() * Math.PI * 2,
        wait: 0,
      }
      pickTarget(agent)
      agents.push(agent)
      targetScale = 1 + Math.max(0, agents.length - 5) * 0.1
    }
    for (let index = 0; index < exactPenguinCount; index += 1) spawn()

    let yaw = 0.45
    let pitch = 0.46
    let targetYaw = yaw
    let targetPitch = pitch
    let dragging = false
    let lastX = 0
    let lastY = 0
    const pointerDown = (event: PointerEvent) => {
      if ((event.target as HTMLElement).closest('button')) return
      dragging = true
      lastX = event.clientX
      lastY = event.clientY
      mount.setPointerCapture(event.pointerId)
    }
    const pointerMove = (event: PointerEvent) => {
      if (!dragging) return
      const deltaX = event.clientX - lastX
      const deltaY = event.clientY - lastY
      targetYaw -= deltaX * 0.0085
      targetPitch = Math.max(0.14, Math.min(1.18, targetPitch + deltaY * 0.0075))
      lastX = event.clientX
      lastY = event.clientY
      if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) setDragHintHidden(true)
    }
    const pointerUp = (event: PointerEvent) => {
      dragging = false
      if (mount.hasPointerCapture(event.pointerId)) mount.releasePointerCapture(event.pointerId)
    }
    mount.addEventListener('pointerdown', pointerDown)
    mount.addEventListener('pointermove', pointerMove)
    mount.addEventListener('pointerup', pointerUp)
    mount.addEventListener('pointercancel', pointerUp)

    const resize = () => {
      const width = Math.max(1, mount.clientWidth)
      const height = Math.max(1, mount.clientHeight)
      camera.aspect = width / height
      camera.fov = height > width * 1.15 ? 46 : 38
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(mount)
    resize()

    let frame = 0
    let lastTime = performance.now()
    const animate = (now: number) => {
      const delta = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now
      const positions = waterGeometry.attributes.position
      const time = now * 0.0016
      for (let index = 0; index < positions.count; index += 1) {
        positions.setY(
          index,
          waterBase[index] +
            Math.sin(positions.getX(index) * 0.65 + time) * 0.045 +
            Math.cos(positions.getZ(index) * 0.55 + time * 0.85) * 0.04,
        )
      }
      positions.needsUpdate = true

      glacierScale += (targetScale - glacierScale) * Math.min(1, delta * 3.5)
      glacier.scale.setScalar(glacierScale)
      world.position.y = Math.sin(now * 0.0014) * 0.03
      yaw += (targetYaw - yaw) * Math.min(1, delta * 10)
      pitch += (targetPitch - pitch) * Math.min(1, delta * 10)
      const distance = 7.4 * (0.65 + 0.35 * glacierScale)
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * distance,
        Math.sin(pitch) * distance + 0.35,
        Math.cos(yaw) * Math.cos(pitch) * distance,
      )
      camera.lookAt(0, -0.05, 0)

      for (const agent of agents) {
        agent.root.position.y = snowSurfaceHeight()
        if (agent.wait > 0) {
          agent.wait -= delta
          continue
        }
        const dx = agent.target.x - agent.root.position.x
        const dz = agent.target.y - agent.root.position.z
        const remaining = Math.hypot(dx, dz)
        if (remaining < 0.14) {
          agent.wait = 0.5 + Math.random()
          pickTarget(agent)
          continue
        }
        const heading = Math.atan2(dx, dz)
        agent.root.rotation.y += (heading - agent.root.rotation.y) * Math.min(1, delta * 6)
        agent.root.position.x += (dx / remaining) * agent.speed * delta
        agent.root.position.z += (dz / remaining) * agent.speed * delta
        agent.phase += delta * 10.5
        agent.body.rotation.z = Math.sin(agent.phase) * 0.16
        agent.body.position.y = Math.abs(Math.sin(agent.phase)) * 0.04
        agent.leftFoot.rotation.x = Math.sin(agent.phase) * 0.5
        agent.rightFoot.rotation.x = -Math.sin(agent.phase) * 0.5
        agent.leftWing.rotation.z = Math.sin(agent.phase) * 0.15
        agent.rightWing.rotation.z = -Math.sin(agent.phase) * 0.15
      }
      renderer.render(scene, camera)
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      mount.removeEventListener('pointerdown', pointerDown)
      mount.removeEventListener('pointermove', pointerMove)
      mount.removeEventListener('pointerup', pointerUp)
      mount.removeEventListener('pointercancel', pointerUp)
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach((material) => material.dispose())
      })
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [theme, exactPenguinCount])

  useEffect(() => {
    if (!isMaximized) return

    const previousHtmlOverflow = document.documentElement.style.overflow
    const previousBodyOverflow = document.body.style.overflow

    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    document.body.classList.add('glacier-maximized')

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow
      document.body.style.overflow = previousBodyOverflow
      document.body.classList.remove('glacier-maximized')
    }
  }, [isMaximized])

  const toggleMaximize = () => {
    setIsMaximized((current) => !current)
  }

  return (
    <div
      ref={mountRef}
      className="penguin-animation-area isolate cursor-grab overflow-hidden active:cursor-grabbing"
      style={{
        ...(isMaximized
          ? {
              position: 'fixed',
              inset: 0,
              width: '100vw',
              height: '100dvh',
              minHeight: '100dvh',
              zIndex: 9999,
              borderRadius: 0,
            }
          : {}),
      }}
      aria-label="Interactive 3D glacier with wandering penguins. Drag to rotate."
      role="application"
    >
      <div className="pointer-events-none absolute top-3 left-3 z-10">
        <span
          aria-atomic="true"
          aria-live="polite"
          className="rounded-full bg-white/75 px-3 py-1.5 text-xs font-bold text-[#1e3f54] shadow-sm backdrop-blur-md"
        >
          {exactPenguinCount} {exactPenguinCount === 1 ? 'penguin' : 'penguins'}
        </span>
      </div>
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-10 flex items-center justify-center">
        <span
          className={`rounded-full bg-white/75 px-2.5 py-1 text-[10px] font-bold text-[#1e3f54] shadow-sm backdrop-blur-md transition-opacity duration-300 ${dragHintHidden ? 'opacity-0' : ''}`}
        >
          Drag to rotate
        </span>
      </div>
      <button
        type="button"
        className="absolute right-3 bottom-3 z-10 grid size-[34px] place-items-center rounded-[10px] border border-white/85 bg-white/80 text-[#1c3b4d] shadow-[0_3px_12px_rgba(15,45,70,.14)] backdrop-blur-md transition hover:bg-white/95 active:scale-90"
        aria-label={isMaximized ? 'Restore view' : 'Maximize view'}
        title={isMaximized ? 'Restore view' : 'Maximize view'}
        onClick={toggleMaximize}
      >
        {isMaximized ? (
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="4 14 10 14 10 20" />
            <polyline points="20 10 14 10 14 4" />
            <line x1="14" y1="10" x2="21" y2="3" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
        ) : (
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="15 3 21 3 21 9" />
            <polyline points="9 21 3 21 3 15" />
            <line x1="21" y1="3" x2="14" y2="10" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
        )}
      </button>
    </div>
  )
}
