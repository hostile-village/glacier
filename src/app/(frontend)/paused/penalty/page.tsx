'use client'

import { useEffect, useRef, useState } from 'react'
import { MY_PENGUIN_COLLECTION } from '@/components/IcebergFullscreen'
import { removePenguinFromIsland } from '@/lib/penguins'

export default function PausePenaltyPage() {
  const [fallenPenguinName, setFallenPenguinName] = useState<string | null>(null)
  const penaltyApplied = useRef(false)

  useEffect(() => {
    if (penaltyApplied.current) return
    penaltyApplied.current = true
    let cancelled = false
    void (async () => {
      const fallenPenguin = window.AndroidOverlay
        ? { name: window.AndroidOverlay.applyPenalty(JSON.stringify(MY_PENGUIN_COLLECTION)) }
        : await removePenguinFromIsland(MY_PENGUIN_COLLECTION)
      if (!cancelled) setFallenPenguinName(fallenPenguin?.name ?? null)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f2a] via-[#102c3b] to-[#0a1a24] px-6 py-12 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%)]" />

      <section className="relative z-10 w-full max-w-sm rounded-[28px] border border-white/15 bg-white/10 p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <p className="font-[Manrope] text-xl font-extrabold tracking-tight text-white">
          {fallenPenguinName
            ? `${fallenPenguinName} fell off the island.`
            : 'A penguin fell off the island.'}
        </p>
        <button
          onClick={() => window.location.replace('/')}
          data-overlay-dismiss="continue"
          className="mt-8 w-full rounded-2xl bg-cyan-400 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-300 active:scale-[0.98]"
          type="button"
        >
          Continue
        </button>
      </section>
    </main>
  )
}
