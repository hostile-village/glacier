'use client'

import { useEffect, useState } from 'react'
import { MY_PENGUIN_COLLECTION } from '@/components/IcebergFullscreen'

export default function PausePenaltyPage() {
  const [penguinName, setPenguinName] = useState<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const fromQuery = params.get('penguin')?.trim()
    if (fromQuery) {
      setPenguinName(fromQuery)
      return
    }

    if (MY_PENGUIN_COLLECTION.length > 0) {
      const randomIndex = Math.floor(Math.random() * MY_PENGUIN_COLLECTION.length)
      setPenguinName(MY_PENGUIN_COLLECTION[randomIndex]?.name ?? MY_PENGUIN_COLLECTION[0].name)
    }
  }, [])

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f2a] via-[#102c3b] to-[#0a1a24] px-6 py-12 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%)]" />

      <section className="relative z-10 w-full max-w-sm rounded-[28px] border border-white/15 bg-white/10 p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <p className="font-[Manrope] text-xl font-extrabold tracking-tight text-white">
          {penguinName ? `${penguinName} fell off the island` : 'A penguin fell off the island'}
        </p>
        <button
          className="mt-8 w-full rounded-2xl bg-cyan-400 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-300 active:scale-[0.98]"
          type="button"
        >
          Continue
        </button>
      </section>
    </main>
  )
}
