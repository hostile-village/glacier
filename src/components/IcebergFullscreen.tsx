'use client'

import { useEffect, useState } from 'react'

export type PenguinAccessory = 'scarf' | 'beanie' | 'earmuffs' | 'bowtie' | 'glasses' | 'crown'
export type PenguinBodyTone = 'slate' | 'navy' | 'charcoal' | 'frost'

export type CollectionPenguin = {
  id: string
  name: string
  role: string
  daysOld: number
  pengiesRate: number
  accent: string
  bodyTone: PenguinBodyTone
  accessory: PenguinAccessory
  facing: 'left' | 'right'
}

const MAX_ICEBERG_PENGUINS = 20

const LEDGE_CAPACITIES = [3, 4, 5, 4, 4] as const

const BODY_COLORS: Record<PenguinBodyTone, { coat: string; wing: string }> = {
  slate: { coat: '#243f4d', wing: '#1b313d' },
  navy: { coat: '#1f3550', wing: '#16273c' },
  charcoal: { coat: '#2b3942', wing: '#1f2b33' },
  frost: { coat: '#315263', wing: '#243f4e' },
}

export const MY_PENGUIN_COLLECTION: CollectionPenguin[] = [
  {
    id: 'p-01',
    name: 'Boreas',
    role: 'Elder Navigator',
    daysOld: 94,
    pengiesRate: 28,
    accent: '#27a9ca',
    bodyTone: 'slate',
    accessory: 'crown',
    facing: 'right',
  },
  {
    id: 'p-02',
    name: 'Pip',
    role: 'Ice Scout',
    daysOld: 88,
    pengiesRate: 26,
    accent: '#ef7d68',
    bodyTone: 'navy',
    accessory: 'scarf',
    facing: 'left',
  },
  {
    id: 'p-03',
    name: 'Mochi',
    role: 'Deep Diver',
    daysOld: 82,
    pengiesRate: 25,
    accent: '#7c6cf0',
    bodyTone: 'slate',
    accessory: 'beanie',
    facing: 'right',
  },
  {
    id: 'p-04',
    name: 'Fjord',
    role: 'Ridge Keeper',
    daysOld: 79,
    pengiesRate: 24,
    accent: '#35b89b',
    bodyTone: 'charcoal',
    accessory: 'glasses',
    facing: 'left',
  },
  {
    id: 'p-05',
    name: 'Tundra',
    role: 'Snow Architect',
    daysOld: 75,
    pengiesRate: 23,
    accent: '#f0a24b',
    bodyTone: 'frost',
    accessory: 'earmuffs',
    facing: 'right',
  },
  {
    id: 'p-06',
    name: 'Kip',
    role: 'Pebble Collector',
    daysOld: 71,
    pengiesRate: 22,
    accent: '#e76f8e',
    bodyTone: 'slate',
    accessory: 'bowtie',
    facing: 'right',
  },
  {
    id: 'p-07',
    name: 'Siku',
    role: 'Frost Watcher',
    daysOld: 68,
    pengiesRate: 21,
    accent: '#209fbe',
    bodyTone: 'navy',
    accessory: 'scarf',
    facing: 'left',
  },
  {
    id: 'p-08',
    name: 'Nori',
    role: 'Lantern Bearer',
    daysOld: 64,
    pengiesRate: 20,
    accent: '#53bd8c',
    bodyTone: 'charcoal',
    accessory: 'beanie',
    facing: 'left',
  },
  {
    id: 'p-09',
    name: 'Lumi',
    role: 'Star Reader',
    daysOld: 60,
    pengiesRate: 19,
    accent: '#8a7cf5',
    bodyTone: 'frost',
    accessory: 'glasses',
    facing: 'right',
  },
  {
    id: 'p-10',
    name: 'Barnaby',
    role: 'Timer Steward',
    daysOld: 57,
    pengiesRate: 19,
    accent: '#df6b57',
    bodyTone: 'slate',
    accessory: 'bowtie',
    facing: 'left',
  },
  {
    id: 'p-11',
    name: 'Juno',
    role: 'Current Rider',
    daysOld: 53,
    pengiesRate: 18,
    accent: '#3aa6d8',
    bodyTone: 'navy',
    accessory: 'earmuffs',
    facing: 'right',
  },
  {
    id: 'p-12',
    name: 'Clover',
    role: 'Drift Surveyor',
    daysOld: 49,
    pengiesRate: 17,
    accent: '#44b78b',
    bodyTone: 'slate',
    accessory: 'scarf',
    facing: 'left',
  },
  {
    id: 'p-13',
    name: 'Otis',
    role: 'Quiet Archivist',
    daysOld: 45,
    pengiesRate: 16,
    accent: '#e59a3c',
    bodyTone: 'charcoal',
    accessory: 'glasses',
    facing: 'right',
  },
  {
    id: 'p-14',
    name: 'Skye',
    role: 'Glacier Runner',
    daysOld: 42,
    pengiesRate: 16,
    accent: '#57b8d3',
    bodyTone: 'frost',
    accessory: 'beanie',
    facing: 'left',
  },
  {
    id: 'p-15',
    name: 'Waffles',
    role: 'Camp Cook',
    daysOld: 38,
    pengiesRate: 15,
    accent: '#eb7a99',
    bodyTone: 'slate',
    accessory: 'bowtie',
    facing: 'right',
  },
  {
    id: 'p-16',
    name: 'Nanook',
    role: 'Floe Mason',
    daysOld: 35,
    pengiesRate: 14,
    accent: '#2b93b3',
    bodyTone: 'navy',
    accessory: 'scarf',
    facing: 'right',
  },
  {
    id: 'p-17',
    name: 'Alba',
    role: 'Dawn Lookout',
    daysOld: 31,
    pengiesRate: 14,
    accent: '#9b7ef4',
    bodyTone: 'frost',
    accessory: 'earmuffs',
    facing: 'left',
  },
  {
    id: 'p-18',
    name: 'Pico',
    role: 'Chime Ringer',
    daysOld: 28,
    pengiesRate: 13,
    accent: '#f27861',
    bodyTone: 'charcoal',
    accessory: 'beanie',
    facing: 'right',
  },
  {
    id: 'p-19',
    name: 'Zephyr',
    role: 'Breeze Spotter',
    daysOld: 24,
    pengiesRate: 12,
    accent: '#37b5a1',
    bodyTone: 'slate',
    accessory: 'scarf',
    facing: 'left',
  },
  {
    id: 'p-20',
    name: 'Bramble',
    role: 'Cove Guardian',
    daysOld: 21,
    pengiesRate: 12,
    accent: '#d98c3f',
    bodyTone: 'navy',
    accessory: 'glasses',
    facing: 'left',
  },
  {
    id: 'p-21',
    name: 'Pebble',
    role: 'Shoreline Forager',
    daysOld: 18,
    pengiesRate: 11,
    accent: '#57b8d3',
    bodyTone: 'slate',
    accessory: 'scarf',
    facing: 'right',
  },
  {
    id: 'p-22',
    name: 'Yuki',
    role: 'Snowfall Counter',
    daysOld: 15,
    pengiesRate: 10,
    accent: '#8a7cf5',
    bodyTone: 'frost',
    accessory: 'earmuffs',
    facing: 'left',
  },
  {
    id: 'p-23',
    name: 'Sprout',
    role: 'Junior Helper',
    daysOld: 12,
    pengiesRate: 10,
    accent: '#53bd8c',
    bodyTone: 'charcoal',
    accessory: 'beanie',
    facing: 'right',
  },
  {
    id: 'p-24',
    name: 'Cosmo',
    role: 'Night Watch',
    daysOld: 9,
    pengiesRate: 9,
    accent: '#ef799b',
    bodyTone: 'navy',
    accessory: 'bowtie',
    facing: 'right',
  },
  {
    id: 'p-25',
    name: 'Sunny',
    role: 'Ice Polisher',
    daysOld: 6,
    pengiesRate: 8,
    accent: '#f0a24b',
    bodyTone: 'slate',
    accessory: 'scarf',
    facing: 'left',
  },
  {
    id: 'p-26',
    name: 'Dot',
    role: 'Newest Hatchling',
    daysOld: 2,
    pengiesRate: 7,
    accent: '#27a9ca',
    bodyTone: 'frost',
    accessory: 'beanie',
    facing: 'right',
  },
]

export function StaticPenguin2D({
  penguin,
  compact = false,
  className,
}: {
  penguin: CollectionPenguin
  compact?: boolean
  className?: string
}) {
  const palette = BODY_COLORS[penguin.bodyTone]
  const eyeOffset = penguin.facing === 'left' ? -2 : 2

  return (
    <svg
      viewBox="0 0 96 112"
      className={
        className ??
        (compact ? 'h-12 w-11 shrink-0' : 'h-[clamp(48px,9.2vh,82px)] w-[clamp(42px,8vh,72px)]')
      }
      aria-hidden="true"
    >
      {/* Flat 2D ground shadow */}
      <ellipse cx="48" cy="103" rx="26" ry="5.5" fill="rgba(20, 92, 118, 0.18)" />

      {/* Webbed feet */}
      <ellipse cx="36" cy="100" rx="10" ry="4.5" fill="#f4a31e" />
      <ellipse cx="60" cy="100" rx="10" ry="4.5" fill="#f4a31e" />

      {/* Flippers */}
      <ellipse cx="19" cy="66" rx="7" ry="19" transform="rotate(14 19 66)" fill={palette.wing} />
      <ellipse cx="77" cy="66" rx="7" ry="19" transform="rotate(-14 77 66)" fill={palette.wing} />

      {/* Main 2D body */}
      <rect x="20" y="20" width="56" height="80" rx="28" fill={palette.coat} />

      {/* Face & belly patch */}
      <ellipse cx="48" cy="45" rx="21" ry="17" fill="#f8fcfc" />
      <ellipse cx="48" cy="73" rx="20" ry="23" fill="#f8fcfc" />

      {/* Blush cheeks */}
      <ellipse cx="33" cy="49" rx="3.6" ry="2.2" fill="#f7b7b2" opacity="0.75" />
      <ellipse cx="63" cy="49" rx="3.6" ry="2.2" fill="#f7b7b2" opacity="0.75" />

      {/* Eyes */}
      <circle cx={39 + eyeOffset} cy="43" r="2.8" fill="#18303c" />
      <circle cx={57 + eyeOffset} cy="43" r="2.8" fill="#18303c" />
      <circle cx={38.2 + eyeOffset} cy="42" r="0.9" fill="#ffffff" />
      <circle cx={56.2 + eyeOffset} cy="42" r="0.9" fill="#ffffff" />

      {/* Beak */}
      <path
        d={
          penguin.facing === 'left'
            ? 'M42 48 C46 46, 52 47, 53 50 C52 54, 45 55, 41 51 Z'
            : 'M43 50 C44 47, 50 46, 54 48 C55 51, 49 55, 43 50 Z'
        }
        fill="#f5a623"
      />

      {/* 2D Accessories */}
      {penguin.accessory === 'scarf' && (
        <g>
          <rect x="21" y="56" width="54" height="10" rx="5" fill={penguin.accent} />
          <rect x="54" y="61" width="10" height="22" rx="4.5" fill={penguin.accent} />
          <rect x="21" y="62" width="54" height="3" rx="1.5" fill="rgba(16, 45, 59, 0.14)" />
        </g>
      )}

      {penguin.accessory === 'beanie' && (
        <g>
          <path d="M24 29 C26 14, 70 14, 72 29 Z" fill={penguin.accent} />
          <rect x="22" y="26" width="52" height="7" rx="3.5" fill="#f8fcfc" />
          <circle cx="48" cy="13" r="5.5" fill={penguin.accent} />
        </g>
      )}

      {penguin.accessory === 'earmuffs' && (
        <g>
          <path
            d="M21 40 C21 16, 75 16, 75 40"
            fill="none"
            stroke={penguin.accent}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <circle cx="20" cy="42" r="6.5" fill={penguin.accent} />
          <circle cx="76" cy="42" r="6.5" fill={penguin.accent} />
        </g>
      )}

      {penguin.accessory === 'bowtie' && (
        <g>
          <polygon points="36,56 48,61 36,66" fill={penguin.accent} />
          <polygon points="60,56 48,61 60,66" fill={penguin.accent} />
          <circle cx="48" cy="61" r="3.4" fill="#18303c" />
        </g>
      )}

      {penguin.accessory === 'glasses' && (
        <g fill="none" stroke={penguin.accent} strokeWidth="2.4">
          <circle cx={39 + eyeOffset} cy="43" r="6.2" />
          <circle cx={57 + eyeOffset} cy="43" r="6.2" />
          <line x1={45.2 + eyeOffset} y1="43" x2={50.8 + eyeOffset} y2="43" />
        </g>
      )}

      {penguin.accessory === 'crown' && (
        <g>
          <polygon
            points="33,23 37,11 44,19 48,9 52,19 59,11 63,23"
            fill="#f6be3b"
            stroke="#d9971a"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="48" cy="17" r="2" fill={penguin.accent} />
        </g>
      )}
    </svg>
  )
}

function Seagull2D() {
  return (
    <svg
      viewBox="0 0 110 72"
      className="pointer-events-none h-[58px] w-[88px] drop-shadow-[0_6px_10px_rgba(10,30,45,0.28)] sm:h-[68px] sm:w-[104px]"
      aria-hidden="true"
    >
      {/* Back wing */}
      <path
        d="M52 34 C66 10, 88 8, 102 18 C86 24, 72 30, 58 38 Z"
        fill="#dce7f2"
        stroke="#9bb0c7"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Body */}
      <ellipse cx="52" cy="40" rx="22" ry="11" fill="#ffffff" stroke="#b8cbe0" strokeWidth="2" />
      {/* Tail */}
      <polygon
        points="72,38 92,33 88,43"
        fill="#e4edf7"
        stroke="#9bb0c7"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Head */}
      <circle cx="30" cy="34" r="9.5" fill="#ffffff" stroke="#b8cbe0" strokeWidth="2" />
      {/* Beak */}
      <polygon
        points="21,34 8,37 21,40"
        fill="#f5a623"
        stroke="#c87b0c"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Eye */}
      <circle cx="27.5" cy="32.5" r="2" fill="#172436" />
      {/* Front wing */}
      <path
        d="M44 37 C54 6, 82 2, 98 10 C82 18, 66 28, 52 40 Z"
        fill="#ffffff"
        stroke="#9bb0c7"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Feet */}
      <path
        d="M46 50 L43 60 M54 50 L57 60"
        stroke="#f5a623"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

export type PendingTheft = {
  notificationId: string
  friendName: string
  penguinName: string
}

export function IcebergFullscreen({
  penguins,
  darkMode,
  onClose,
  pendingTheft = null,
  onTheftAnimationComplete,
}: {
  penguins: CollectionPenguin[]
  darkMode: boolean
  onClose: () => void
  pendingTheft?: PendingTheft | null
  onTheftAnimationComplete?: (notificationId: string) => void
}) {
  const [overflowOpen, setOverflowOpen] = useState(false)

  const visiblePenguins = penguins.slice(0, MAX_ICEBERG_PENGUINS)
  const remainingPenguins = penguins.slice(MAX_ICEBERG_PENGUINS)

  const targetTheftPenguin = pendingTheft
    ? (visiblePenguins.find(
        (penguin) => penguin.name.toLowerCase() === pendingTheft.penguinName.toLowerCase(),
      ) ??
      visiblePenguins[0] ??
      null)
    : null

  useEffect(() => {
    if (!pendingTheft || !targetTheftPenguin || !onTheftAnimationComplete) return
    const timer = window.setTimeout(() => {
      onTheftAnimationComplete(pendingTheft.notificationId)
    }, 2850)
    return () => window.clearTimeout(timer)
  }, [pendingTheft, targetTheftPenguin, onTheftAnimationComplete])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (overflowOpen) {
        setOverflowOpen(false)
      } else {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [overflowOpen, onClose])

  const ledges: CollectionPenguin[][] = []
  let cursor = 0
  for (const capacity of LEDGE_CAPACITIES) {
    const slice = visiblePenguins.slice(cursor, cursor + capacity)
    if (slice.length > 0) {
      ledges.push(slice)
    }
    cursor += capacity
  }

  const ledgeWidths = [
    'max-w-[280px] sm:max-w-[380px] md:max-w-[450px]',
    'max-w-[340px] sm:max-w-[490px] md:max-w-[590px]',
    'max-w-[420px] sm:max-w-[620px] md:max-w-[740px]',
    'max-w-[380px] sm:max-w-[560px] md:max-w-[670px]',
    'max-w-[350px] sm:max-w-[520px] md:max-w-[620px]',
  ]

  return (
    <div
      className={`relative flex min-h-dvh w-full flex-col justify-between overflow-x-hidden select-none ${
        darkMode
          ? 'bg-gradient-to-b from-[#0c1328] via-[#172449] to-[#1e355e] text-[#f2efff]'
          : 'bg-gradient-to-b from-[#e8f8fb] via-[#c7edf6] to-[#86d0e4] text-[#102d3b]'
      }`}
      role="region"
      aria-label="Full iceberg penguin collection"
    >
      {/* Static 2D polar background scenery */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Distant 2D glacial peaks */}
        <polygon
          points="0,610 180,390 355,610"
          fill={darkMode ? 'rgba(90, 108, 178, 0.22)' : 'rgba(255, 255, 255, 0.55)'}
        />
        <polygon
          points="180,610 385,330 590,610"
          fill={darkMode ? 'rgba(67, 86, 152, 0.28)' : 'rgba(176, 228, 241, 0.65)'}
        />
        <polygon
          points="880,610 1110,340 1320,610"
          fill={darkMode ? 'rgba(90, 108, 178, 0.22)' : 'rgba(255, 255, 255, 0.52)'}
        />
        <polygon
          points="1090,610 1295,400 1440,560 1440,610"
          fill={darkMode ? 'rgba(62, 82, 146, 0.32)' : 'rgba(154, 218, 235, 0.62)'}
        />

        {/* Main 2D sculpted iceberg silhouette behind the snow ledges */}
        <polygon
          points="515,150 725,96 925,155 1045,320 1145,535 1105,785 335,785 295,535 400,320"
          fill={darkMode ? '#283d6e' : '#f3fdff'}
        />
        <polygon
          points="725,96 925,155 1045,320 1145,535 1105,785 715,785 755,470 690,265"
          fill={darkMode ? '#1f3159' : '#cdeff7'}
        />
        <polygon
          points="400,320 560,295 690,265 755,470 530,515 295,535"
          fill={darkMode ? '#31497f' : '#e4f9fd'}
        />

        {/* Calm polar ocean band */}
        <rect x="0" y="742" width="1440" height="158" fill={darkMode ? '#0f1d3a' : '#2d93b2'} />
        {/* Underwater iceberg keel */}
        <polygon
          points="350,742 1090,742 980,875 720,894 465,872"
          fill={darkMode ? 'rgba(68, 105, 170, 0.34)' : 'rgba(155, 228, 245, 0.32)'}
        />
        <rect
          x="0"
          y="742"
          width="1440"
          height="6"
          fill={darkMode ? 'rgba(168, 157, 255, 0.35)' : 'rgba(247, 254, 255, 0.85)'}
        />
      </svg>

      {/* Minimal top bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-3 pb-1 sm:px-7 sm:pt-4">
        <button
          type="button"
          onClick={onClose}
          className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold shadow-sm ${
            darkMode
              ? 'border-[#4a5185] bg-[#192042]/90 text-[#f2efff]'
              : 'border-white/80 bg-white/88 text-[#102d3b]'
          }`}
        >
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
            <path d="m15 18-6-6 6-6" />
          </svg>
          Back
        </button>

        <div
          className={`rounded-2xl border px-4 py-1.5 text-center shadow-sm ${
            darkMode ? 'border-[#4a5185] bg-[#192042]/90' : 'border-white/80 bg-white/88'
          }`}
        >
          <h2 className="font-[Manrope] text-sm font-extrabold tracking-[-.02em] sm:text-base">
            Full Iceberg
          </h2>
          <p
            className={`text-[10px] font-semibold ${darkMode ? 'text-[#b5b4d4]' : 'text-[#587580]'}`}
          >
            Showing {visiblePenguins.length} of {penguins.length} penguins in your collection
          </p>
        </div>

        <div className="w-[72px] sm:w-[82px]" aria-hidden="true" />
      </header>

      {pendingTheft && targetTheftPenguin && (
        <div className="relative z-20 mx-auto mt-1 flex items-center justify-center px-4">
          <div
            role="status"
            className={`rounded-full border px-4 py-1.5 text-xs font-bold shadow-md ${
              darkMode
                ? 'border-[#7a4b6d] bg-[#2a1c3b]/95 text-[#ffd4e0]'
                : 'border-[#ffc9be] bg-[#fff3f0]/95 text-[#b93822]'
            }`}
          >
            {pendingTheft.friendName}&apos;s seagull is taking {targetTheftPenguin.name}!
          </div>
        </div>
      )}

      {/* 2D Iceberg stepped shelves with up to 20 static penguins */}
      <div className="relative z-10 mx-auto flex flex-1 w-full max-w-5xl flex-col items-center justify-center px-3 pb-11 pt-1 sm:px-6 sm:pb-12">
        {visiblePenguins.length === 0 ? (
          <div
            className={`rounded-3xl border px-8 py-10 text-center shadow-sm ${
              darkMode ? 'border-[#4a5185] bg-[#192042]/90' : 'border-white/80 bg-white/90'
            }`}
          >
            <p className="font-[Manrope] text-base font-extrabold">
              No penguins on your iceberg yet
            </p>
            <p className="mt-1 text-xs opacity-75">
              Complete focus sessions to grow your collection.
            </p>
          </div>
        ) : (
          <div className="flex w-full flex-col items-center gap-0.5 sm:gap-1.5">
            {ledges.map((ledgePenguins, ledgeIndex) => (
              <div
                key={ledgeIndex}
                className={`relative flex w-full flex-col items-center ${ledgeWidths[ledgeIndex] ?? ledgeWidths[2]}`}
              >
                <ul
                  className="relative z-10 flex w-full items-end justify-around px-2 sm:px-5"
                  aria-label={`Iceberg ledge ${ledgeIndex + 1}`}
                >
                  {ledgePenguins.map((penguin) => {
                    const isBeingStolen = targetTheftPenguin?.id === penguin.id
                    return (
                      <li
                        key={penguin.id}
                        className="relative flex flex-col items-center"
                        title={`${penguin.name} · ${penguin.role} (${penguin.daysOld}d old)`}
                      >
                        {isBeingStolen && (
                          <div className="animate-seagull-swoop pointer-events-none absolute -top-11 z-30">
                            <Seagull2D />
                          </div>
                        )}
                        <div
                          className={
                            isBeingStolen
                              ? 'animate-penguin-abducted flex flex-col items-center'
                              : 'flex flex-col items-center'
                          }
                        >
                          <StaticPenguin2D penguin={penguin} />
                          <span
                            className={`-mt-1 rounded-full px-2 py-0.5 text-[8.5px] font-bold leading-tight tracking-[-.01em] sm:text-[9.5px] ${
                              darkMode
                                ? 'bg-[#121936]/90 text-[#e8e4ff]'
                                : 'bg-white/92 text-[#123849] shadow-[0_2px_6px_rgba(16,45,59,.08)]'
                            }`}
                          >
                            {penguin.name}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>

                {/* Crisp 2D snow shelf beneath each row */}
                <div
                  className={`-mt-1.5 h-3 w-full rounded-full border-b-[3px] sm:h-3.5 ${
                    darkMode ? 'border-[#4b67a8] bg-[#364d86]' : 'border-[#7fd0e5] bg-[#f9feff]'
                  }`}
                  aria-hidden="true"
                />
              </div>
            ))}
          </div>
        )}

        {/* '...' button for remaining penguins when collection > 20 */}
        {remainingPenguins.length > 0 && (
          <div className="absolute right-4 bottom-2.5 z-20 flex items-center gap-2 sm:right-7 sm:bottom-3.5">
            <span
              className={`rounded-full px-3 py-1 text-[10.5px] font-bold shadow-sm ${
                darkMode ? 'bg-[#192042]/92 text-[#d7d3f7]' : 'bg-white/90 text-[#154559]'
              }`}
            >
              +{remainingPenguins.length} more
            </span>
            <button
              type="button"
              onClick={() => setOverflowOpen(true)}
              title={`View ${remainingPenguins.length} remaining penguins`}
              aria-haspopup="dialog"
              aria-expanded={overflowOpen}
              className={`grid h-10 min-w-[50px] place-items-center rounded-2xl border px-3.5 font-[Manrope] text-base font-extrabold tracking-widest shadow-md ${
                darkMode
                  ? 'border-[#6f67c9] bg-[#282454] text-white'
                  : 'border-white bg-[#102d3b] text-white'
              }`}
            >
              ...
            </button>
          </div>
        )}
      </div>

      {/* Remaining penguins list dialog (> 20) */}
      {overflowOpen && remainingPenguins.length > 0 && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-[#0b202b]/50 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOverflowOpen(false)
          }}
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="remaining-penguins-title"
            className={`flex max-h-[min(560px,82vh)] w-full max-w-lg flex-col rounded-[30px] border p-5 shadow-2xl sm:p-6 ${
              darkMode
                ? 'border-[#3c416b] bg-[#171b37] text-[#f2efff]'
                : 'border-white bg-[#fafdfe] text-[#102d3b]'
            }`}
          >
            <div
              className={`flex items-center justify-between gap-4 border-b pb-4 ${
                darkMode ? 'border-[#32375c]' : 'border-[#dcebed]'
              }`}
            >
              <div>
                <span
                  className={`text-[10px] font-extrabold uppercase tracking-[.12em] ${darkMode ? 'text-[#a89dff]' : 'text-[#147b99]'}`}
                >
                  Off-ice roster
                </span>
                <h3
                  id="remaining-penguins-title"
                  className="mt-0.5 font-[Manrope] text-xl font-extrabold tracking-[-.03em]"
                >
                  Remaining Penguins ({remainingPenguins.length})
                </h3>
                <p className={`mt-0.5 text-xs ${darkMode ? 'text-[#aaa9c7]' : 'text-[#69808a]'}`}>
                  Penguins #{MAX_ICEBERG_PENGUINS + 1}–#{penguins.length} in your collection
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverflowOpen(false)}
                aria-label="Close remaining penguins list"
                className={`grid size-10 shrink-0 place-items-center rounded-2xl border ${
                  darkMode
                    ? 'border-[#383c64] bg-[#25294d] text-[#d6d3f0]'
                    : 'border-[#dcebed] bg-[#eaf5f7] text-[#3f5f6b]'
                }`}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <ul
              className="mt-3 grid gap-2.5 overflow-y-auto pr-1"
              aria-label="Remaining penguins in your collection"
            >
              {remainingPenguins.map((penguin, index) => {
                const collectionNumber = MAX_ICEBERG_PENGUINS + index + 1
                return (
                  <li
                    key={penguin.id}
                    className={`flex items-center gap-3.5 rounded-2xl border px-3.5 py-2.5 ${
                      darkMode ? 'border-[#303559] bg-[#202546]' : 'border-[#e1eef0] bg-white'
                    }`}
                  >
                    <span
                      className={`w-8 text-center font-[Manrope] text-xs font-extrabold ${
                        darkMode ? 'text-[#a89dff]' : 'text-[#147b99]'
                      }`}
                    >
                      #{collectionNumber}
                    </span>
                    <StaticPenguin2D penguin={penguin} compact />
                    <div className="min-w-0 flex-1">
                      <strong className="block truncate font-[Manrope] text-sm font-extrabold">
                        {penguin.name}
                      </strong>
                      <span
                        className={`block truncate text-xs ${darkMode ? 'text-[#aaa9c7]' : 'text-[#69808a]'}`}
                      >
                        {penguin.role} · {penguin.daysOld} days old
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-xl px-2.5 py-1 font-[Manrope] text-xs font-extrabold ${
                        darkMode ? 'bg-[#21473f] text-[#b8efd8]' : 'bg-[#ddf6ec] text-[#177d65]'
                      }`}
                    >
                      +{penguin.pengiesRate}/2h
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      )}
    </div>
  )
}
