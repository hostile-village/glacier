'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  loadOnboardingAnswers,
  markOnboardingCompleted,
  saveOnboardingAnswers,
} from '@/lib/onboarding'
import { getAppCatalog } from '@/lib/capacitor'
import type { CatalogApp } from '@/lib/usage'
import { loadAppLimits, saveAppLimitsStrict, type AppLimits } from '@/lib/storage'

type Props = {
  step: 1 | 2
}

const DEFAULT_APP_LIMIT_MINUTES = 60

export default function OnboardingQuestionnaire({ step }: Props) {
  const router = useRouter()
  const [apps, setApps] = useState<CatalogApp[]>([])
  const [limits, setLimits] = useState<AppLimits>({})
  const [focusGoal, setFocusGoal] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const [catalog, savedLimits, answers] = await Promise.all([
          step === 1 ? getAppCatalog() : Promise.resolve([]),
          loadAppLimits(),
          loadOnboardingAnswers(),
        ])
        if (!active) return
        setApps(catalog)
        setLimits(savedLimits)
        setFocusGoal(answers.focusGoal)
      } catch {
        if (active) {
          setError('Your saved answers could not be loaded. Please try again.')
          setLoadFailed(true)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [step])

  function setAppLimit(packageName: string, value: number | null) {
    setLimits((current) => ({ ...current, [packageName]: value }))
  }

  async function continueToNextStep() {
    setSaving(true)
    setError('')
    try {
      await saveAppLimitsStrict(limits)
      router.push('/onboarding-questions-cont')
    } catch {
      setError('Your app limits could not be saved. Please try again.')
      setSaving(false)
    }
  }

  async function finishOnboarding() {
    setSaving(true)
    setError('')
    try {
      await saveOnboardingAnswers({ focusGoal: focusGoal.trim() })
      await markOnboardingCompleted()
      router.push('/')
    } catch {
      setError('Your answers could not be saved. Please try again.')
      setSaving(false)
    }
  }

  const buttonClass =
    'rounded-xl bg-[#123f50] px-4 py-3.5 text-center text-xs font-extrabold text-white transition hover:bg-[#0d3341] disabled:cursor-not-allowed disabled:opacity-60'

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,#eefbfc,#dceff3_45%,#f8fbfb)] px-5 py-8 text-[#102d3b] sm:py-12">
      <section className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col rounded-[30px] border border-white/80 bg-white/90 p-7 shadow-[0_24px_70px_rgba(26,91,109,.16)] backdrop-blur-xl sm:p-9">
        <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 to-cyan-600 text-xl font-extrabold text-white">
          G
        </div>
        <div className="mt-10">
          <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-cyan-700">
            {step === 1 ? 'Welcome to Glacier · Step 1 of 2' : 'Step 2 of 2'}
          </p>
          <h1 className="mt-3 font-[Manrope] text-3xl font-extrabold leading-tight tracking-[-.045em]">
            {step === 1
              ? 'USER BEHAVIOUR & PRODUCTIVITY ASSESSMENT'
              : 'PERSONAL GOALS & CUSTOM TASKS'}
          </h1>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {step === 1
              ? 'Choose the apps you want to set daily limits for. You can change these limits later.'
              : 'What is one focus goal you would like Glacier to help you work toward?'}
          </p>
        </div>

        {loading ? (
          <p className="mt-8 text-sm text-slate-600" role="status">
            Loading your saved answers…
          </p>
        ) : step === 1 ? (
          <div className="mt-7 space-y-3">
            {apps.map((app) => {
              const value = limits[app.packageName]
              const isLimited = typeof value === 'number'
              return (
                <div
                  className="rounded-2xl border border-slate-200 bg-white p-4"
                  key={app.packageName}
                >
                  <label className="flex items-center gap-3 text-sm font-bold">
                    <input
                      checked={isLimited}
                      disabled={app.whitelisted}
                      onChange={(event) =>
                        setAppLimit(
                          app.packageName,
                          event.target.checked ? (value ?? DEFAULT_APP_LIMIT_MINUTES) : null,
                        )
                      }
                      type="checkbox"
                    />
                    <span>{app.label}</span>
                  </label>
                  {app.whitelisted ? (
                    <p className="ml-7 mt-2 text-xs text-slate-500">
                      This app is protected and cannot be limited.
                    </p>
                  ) : isLimited ? (
                    <label className="ml-7 mt-3 flex items-center justify-between gap-3 text-xs font-semibold text-slate-600">
                      Daily limit
                      <span className="flex items-center gap-2">
                        <input
                          aria-label={`${app.label} daily limit in minutes`}
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm text-[#102d3b]"
                          max={240}
                          min={5}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value)
                            if (Number.isInteger(nextValue) && nextValue >= 5 && nextValue <= 240) {
                              setAppLimit(app.packageName, nextValue)
                            }
                          }}
                          step={5}
                          type="number"
                          value={value}
                        />
                        minutes
                      </span>
                    </label>
                  ) : null}
                </div>
              )
            })}
            {apps.length === 0 && (
              <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                No apps are available to configure right now. You can set limits later in Glacier.
              </p>
            )}
          </div>
        ) : (
          <label className="mt-7 block text-xs font-bold text-slate-600">
            My focus goal
            <textarea
              className="mt-2 min-h-28 w-full resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm font-normal text-[#102d3b] outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
              onChange={(event) => setFocusGoal(event.target.value)}
              placeholder="For example, make steady progress on my studies"
              value={focusGoal}
            />
          </label>
        )}

        {error && (
          <p className="mt-4 text-sm font-semibold text-red-700" role="alert">
            {error}
          </p>
        )}
        {loadFailed && (
          <button
            className="text-xs font-bold text-cyan-800 underline"
            onClick={() => window.location.reload()}
            type="button"
          >
            Retry loading saved answers
          </button>
        )}

        <div className="mt-auto flex flex-col gap-3 pt-8">
          {step === 1 ? (
            <button
              className={buttonClass}
              disabled={loading || saving || loadFailed}
              onClick={() => void continueToNextStep()}
              type="button"
            >
              {saving ? 'Saving…' : 'Continue'}
            </button>
          ) : (
            <button
              className={buttonClass}
              disabled={loading || saving || loadFailed}
              onClick={() => void finishOnboarding()}
              type="button"
            >
              {saving ? 'Saving…' : 'Continue to Glacier'}
            </button>
          )}
        </div>
      </section>
    </main>
  )
}
