'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  MY_PENGUIN_COLLECTION,
  StaticPenguin2D,
  type CollectionPenguin,
} from '@/components/IcebergFullscreen'
import { loadPenguinCollection } from '@/lib/penguins'

export default function PauseConfirmationPage() {
  const [selectedPenguin, setSelectedPenguin] = useState<CollectionPenguin | null>(null)
  const [pengiesPerHour, setPengiesPerHour] = useState<number | null>(null)
  const [penguinsRemaining, setPenguinsRemaining] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    void loadPenguinCollection(MY_PENGUIN_COLLECTION).then((penguins) => {
      if (cancelled) return
      const penguin = penguins[0] ?? null
      const params = new URLSearchParams(window.location.search)
      const rateParam = params.get('pengiesPerHour')
      const countParam = params.get('penguinsRemaining')
      const urlRate = rateParam?.trim() ? Number(rateParam) : Number.NaN
      const urlCount = countParam?.trim() ? Number(countParam) : Number.NaN

      setSelectedPenguin(penguin)
      setPengiesPerHour(
        Number.isFinite(urlRate) && urlRate >= 0
          ? urlRate
          : penguin
            ? penguin.pengiesRate / 2
            : null,
      )
      setPenguinsRemaining(
        Number.isInteger(urlCount) && urlCount >= 0
          ? urlCount
          : penguins.length > 0
            ? penguins.length - 1
            : null,
      )
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f2a] via-[#102c3b] to-[#0a1a24] px-6 py-12 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%)]" />

      <section className="relative z-10 w-full max-w-sm rounded-[28px] border border-white/15 bg-white/10 p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <span className="inline-block rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-200">
          App Pauser
        </span>

        <h1 className="mt-5 font-[Manrope] text-xl font-extrabold leading-snug tracking-tight text-white">
          {selectedPenguin
            ? `Proceeding will cause ${selectedPenguin.name} to fall off the island. Continue?`
            : 'Proceeding will cause one of your penguins to fall off the island. Continue?'}
        </h1>

        {(pengiesPerHour !== null || penguinsRemaining !== null) && (
          <div className="mt-4 grid grid-cols-2 gap-3 text-left">
            {pengiesPerHour !== null && (
              <p className="rounded-xl border border-white/10 bg-slate-950/30 p-3 text-xs text-cyan-100">
                Produces{' '}
                <strong className="text-white">
                  {pengiesPerHour.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                </strong>{' '}
                pengbucks/hour
              </p>
            )}
            {penguinsRemaining !== null && (
              <p className="rounded-xl border border-white/10 bg-slate-950/30 p-3 text-xs text-cyan-100">
                <strong className="text-white">{penguinsRemaining}</strong>{' '}
                {penguinsRemaining === 1 ? 'penguin' : 'penguins'} left on your island
              </p>
            )}
          </div>
        )}

        {selectedPenguin ? (
          <div className="mt-6 rounded-2xl border border-white/15 bg-slate-950/40 p-4 shadow-inner">
            <div className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-cyan-200/20 bg-gradient-to-b from-sky-900/60 via-cyan-950/75 to-slate-950/90">
              <div className="pointer-events-none absolute inset-x-10 bottom-3 h-4 rounded-full bg-cyan-200/20 blur-[2px]" />
              <StaticPenguin2D penguin={selectedPenguin} className="relative z-10 h-28 w-24" />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 px-1 text-left">
              <p className="truncate font-[Manrope] text-base font-extrabold text-white">
                {selectedPenguin.name}
              </p>
              <span className="shrink-0 rounded-full border border-cyan-300/25 bg-cyan-400/10 px-2.5 py-0.5 text-xs font-bold text-cyan-100">
                {selectedPenguin.daysOld} {selectedPenguin.daysOld === 1 ? 'day' : 'days'} old
              </span>
            </div>
          </div>
        ) : (
          <div
            className="mt-6 h-[228px] w-full rounded-2xl border border-white/10 bg-slate-950/25"
            aria-hidden="true"
          />
        )}

        <div className="mt-8 grid grid-cols-2 gap-3">
          <Link
            href="/paused/penalty"
            className="rounded-2xl bg-cyan-400 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-300 active:scale-[0.98]"
          >
            YES
          </Link>
          <Link
            href="/"
            className="rounded-2xl border border-white/25 bg-white/10 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-white transition hover:bg-white/20 active:scale-[0.98]"
          >
            NO
          </Link>
        </div>
      </section>
    </main>
  )
}
