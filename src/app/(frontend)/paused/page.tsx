'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { getItem } from '@/lib/storage'

const DEFAULT_PAUSE_SECONDS = 20
const MIN_PAUSE_SECONDS = 1
const MAX_PAUSE_SECONDS = 300
const STORAGE_KEY = 'glacier_pause_seconds'

/** Validates the URL-fed pause length; null when absent or malformed. */
function parsePauseSeconds(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < MIN_PAUSE_SECONDS || parsed > MAX_PAUSE_SECONDS) {
    return null
  }
  return parsed
}

function parseNonNegativeNumber(value: string | null): number | null {
  if (value === null || value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function PausedScreenContent() {
  const searchParams = useSearchParams()
  const appName = searchParams.get('app')?.trim() || 'Instagram'
  const urlPauseSeconds = parsePauseSeconds(searchParams.get('pause'))
  const pengiesPerHour = parseNonNegativeNumber(searchParams.get('pengiesPerHour'))
  const penguinsRemaining = parseNonNegativeNumber(searchParams.get('penguinsRemaining'))
  const limitMinutes = searchParams.get('limit')
  const usedMinutes = searchParams.get('used')
  const confirmParams = new URLSearchParams()
  if (pengiesPerHour !== null) confirmParams.set('pengiesPerHour', String(pengiesPerHour))
  if (penguinsRemaining !== null && Number.isInteger(penguinsRemaining)) {
    confirmParams.set('penguinsRemaining', String(penguinsRemaining))
  }
  const confirmQuery = confirmParams.toString()
  const confirmHref =
    confirmQuery ? `/paused/confirm?${confirmQuery}` : '/paused/confirm'

  const [secondsLeft, setSecondsLeft] = useState<number>(urlPauseSeconds ?? DEFAULT_PAUSE_SECONDS)
  const [totalSeconds, setTotalSeconds] = useState<number>(urlPauseSeconds ?? DEFAULT_PAUSE_SECONDS)

  useEffect(() => {
    // The overlay WebView has no Capacitor bridge and a separate, empty
    // localStorage, so the countdown length must come from the URL when the
    // native watcher raised this pause (limits-plan finding 2). The storage
    // fallback only applies to dev/preview loads without URL params.
    if (urlPauseSeconds !== null) {
      setSecondsLeft(urlPauseSeconds)
      setTotalSeconds(urlPauseSeconds)
      return
    }
    let cancelled = false
    void (async () => {
      const saved = await getItem(STORAGE_KEY)
      if (cancelled || !saved) return
      const parsed = Number.parseInt(saved, 10)
      if (Number.isFinite(parsed) && parsed >= MIN_PAUSE_SECONDS && parsed <= MAX_PAUSE_SECONDS) {
        setSecondsLeft(parsed)
        setTotalSeconds(parsed)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [urlPauseSeconds])

  useEffect(() => {
    if (secondsLeft <= 0) return
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [secondsLeft])

  const progress = totalSeconds > 0 ? ((totalSeconds - secondsLeft) / totalSeconds) * 100 : 100

  const limitContext =
    limitMinutes !== null && usedMinutes !== null
      ? `You've used ${usedMinutes}m of your ${limitMinutes}m ${appName} limit`
      : null

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b1f2a] via-[#102c3b] to-[#0a1a24] px-6 py-12 text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_55%)]" />

      <section className="relative z-10 w-full max-w-sm rounded-[28px] border border-white/15 bg-white/10 p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-xl">
        <span className="inline-block rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-cyan-200">
          App Pauser
        </span>

        <h1 className="mt-5 font-[Manrope] text-3xl font-extrabold tracking-tight text-white">
          {appName} is paused
        </h1>

        {limitContext && (
          <p className="mt-3 text-xs font-semibold text-cyan-100/80">{limitContext}</p>
        )}

        {secondsLeft > 0 ? (
          <div className="mt-8 flex flex-col items-center">
            <div className="flex size-28 items-center justify-center rounded-full border-4 border-cyan-300/30 bg-white/5 shadow-inner">
              <span className="font-[Manrope] text-4xl font-extrabold tabular-nums text-cyan-200">
                {secondsLeft}s
              </span>
            </div>
            <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all duration-1000 ease-linear"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-4 text-xs text-cyan-100/75">Take a breath before continuing.</p>
          </div>
        ) : (
          <div className="mt-8">
            <p className="mb-5 text-sm text-cyan-100">
              Would you still like to use the app? A{' '}
              <strong className="font-extrabold text-white">penalty</strong> will be given.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Link
                href={confirmHref}
                className="rounded-2xl bg-cyan-400 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-cyan-300 active:scale-[0.98]"
              >
                YES
              </Link>
              <Link
                href="/paused/home"
                className="rounded-2xl border border-white/25 bg-white/10 px-5 py-3.5 font-[Manrope] text-sm font-extrabold text-white transition hover:bg-white/20 active:scale-[0.98]"
              >
                NO
              </Link>
            </div>
          </div>
        )}
      </section>
    </main>
  )
}

export default function PausedPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen w-full items-center justify-center bg-[#0b1f2a] text-white">
          <p className="font-[Manrope] text-sm font-bold text-cyan-200">Loading...</p>
        </main>
      }
    >
      <PausedScreenContent />
    </Suspense>
  )
}
