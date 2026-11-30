'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Capacitor } from '@capacitor/core'
import {
  loadOnboardingAnswers,
  markOnboardingCompleted,
  saveOnboardingAnswers,
} from '@/lib/onboarding'
import { loadLocalUserState, saveLocalUserStateStrict, type FocusTask } from '@/lib/local-profile'
import {
  getAppCatalog,
  getWatcherStatus,
  requestBatteryOptimizationExemption,
} from '@/lib/capacitor'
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
  const [minuteInputs, setMinuteInputs] = useState<Record<string, string>>({})
  const [appSearch, setAppSearch] = useState('')
  const [focusTasks, setFocusTasks] = useState<FocusTask[]>([])
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [nextTaskId, setNextTaskId] = useState(1)
  const [batteryOptimizationOffRequested, setBatteryOptimizationOffRequested] = useState(false)
  const [batteryOptimizationExempt, setBatteryOptimizationExempt] = useState(false)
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
        setBatteryOptimizationOffRequested(answers.batteryOptimizationOffRequested)
        if (step === 2) {
          const localState = await loadLocalUserState()
          if (!active) return
          setFocusTasks(localState.focusTasks)
          setNextTaskId(localState.nextTaskId)
          const status = await getWatcherStatus()
          if (active) {
            setBatteryOptimizationExempt(status.batteryOptimizationExempt)
            if (status.batteryOptimizationExempt) {
              setBatteryOptimizationOffRequested(true)
            }
          }
        }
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

  useEffect(() => {
    if (step !== 2 || !Capacitor.isNativePlatform()) return

    const refreshBatteryStatus = () => {
      void getWatcherStatus().then((status) => {
        setBatteryOptimizationExempt(status.batteryOptimizationExempt)
        if (status.batteryOptimizationExempt) {
          setBatteryOptimizationOffRequested(true)
        }
      })
    }
    refreshBatteryStatus()
    document.addEventListener('visibilitychange', refreshBatteryStatus)
    return () => document.removeEventListener('visibilitychange', refreshBatteryStatus)
  }, [step])

  function setAppLimit(packageName: string, value: number | null) {
    setLimits((current) => ({ ...current, [packageName]: value }))
    setMinuteInputs((current) => {
      if (value === null) {
        const nextInputs = { ...current }
        delete nextInputs[packageName]
        return nextInputs
      }
      return { ...current, [packageName]: String(value) }
    })
  }

  function addFocusTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = newTaskTitle.trim()
    if (!title) return
    setFocusTasks((tasks) => [
      ...tasks,
      { id: nextTaskId, title, estimateMinutes: null, dueDate: '', spentMinutes: 0 },
    ])
    setNextTaskId((id) => id + 1)
    setNewTaskTitle('')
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
      const localState = await loadLocalUserState()
      await saveLocalUserStateStrict({
        ...localState,
        focusTasks,
        nextTaskId: Math.max(localState.nextTaskId, nextTaskId),
      })
      await saveOnboardingAnswers({ batteryOptimizationOffRequested })
      await markOnboardingCompleted()
      router.push('/')
    } catch {
      setError('Your answers could not be saved. Please try again.')
      setSaving(false)
    }
  }

  async function openBatteryOptimizationSettings() {
    setError('')
    if (!Capacitor.isNativePlatform()) {
      setError('Battery optimization settings are available on the Android app.')
      return
    }
    const opened = await requestBatteryOptimizationExemption()
    if (opened) {
      setBatteryOptimizationOffRequested(true)
    } else {
      setError('Could not open battery optimization settings on this device.')
    }
  }

  const buttonClass =
    'rounded-xl bg-[#123f50] px-4 py-3.5 text-center text-xs font-extrabold text-white transition hover:bg-[#0d3341] disabled:cursor-not-allowed disabled:opacity-60'
  const normalizedAppSearch = appSearch.trim().toLowerCase()
  const filteredApps = apps.filter(
    (app) =>
      app.label.toLowerCase().includes(normalizedAppSearch) ||
      app.packageName.toLowerCase().includes(normalizedAppSearch),
  )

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
              ? 'User Behaviour & Productivity Assessment'
              : 'PERSONAL GOALS & CUSTOM TASKS'}
          </h1>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {step === 1
              ? 'Choose the apps you want to set daily limits for. You can change these limits later.'
              : 'Add tasks you would like to work on during your focus sessions. You can change them later.'}
          </p>
        </div>

        {loading ? (
          <p className="mt-8 text-sm text-slate-600" role="status">
            Loading your saved answers…
          </p>
        ) : step === 1 ? (
          <div className="mt-7 space-y-3">
            {apps.length > 0 && (
              <input
                aria-label="Search apps"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#102d3b] outline-none placeholder:text-slate-400 focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                onChange={(event) => setAppSearch(event.target.value)}
                placeholder="Search apps"
                type="search"
                value={appSearch}
              />
            )}
            {filteredApps.map((app) => {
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
                          inputMode="numeric"
                          maxLength={3}
                          onChange={(event) => {
                            const nextInput = event.target.value
                            if (!/^\d*$/.test(nextInput)) return
                            setMinuteInputs((current) => ({
                              ...current,
                              [app.packageName]: nextInput,
                            }))
                            const nextValue = Number(nextInput)
                            if (nextInput && nextValue >= 5 && nextValue <= 240) {
                              setLimits((current) => ({
                                ...current,
                                [app.packageName]: nextValue,
                              }))
                            }
                          }}
                          onBlur={(event) => {
                            const nextValue = Number(event.target.value)
                            if (nextValue >= 5 && nextValue <= 240) return
                            setMinuteInputs((current) => ({
                              ...current,
                              [app.packageName]: String(
                                limits[app.packageName] ?? DEFAULT_APP_LIMIT_MINUTES,
                              ),
                            }))
                          }}
                          type="text"
                          value={minuteInputs[app.packageName] ?? String(value)}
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
            {apps.length > 0 && filteredApps.length === 0 && (
              <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                No apps match your search.
              </p>
            )}
          </div>
        ) : (
          <div className="mt-7 space-y-5">
            <section className="task-manager-card">
              <div className="focus-card-heading">
                <h3>Focus tasks</h3>
                <span className="selected-count">{focusTasks.length} tasks</span>
              </div>
              <p className="card-description">
                Add tasks to shape your focus sessions. You can edit them later in Focus.
              </p>
              <form className="task-add-form" onSubmit={addFocusTask}>
                <label>
                  <span className="sr-only">New focus task</span>
                  <input
                    maxLength={100}
                    onChange={(event) => setNewTaskTitle(event.target.value)}
                    placeholder="Add a task for this session"
                    value={newTaskTitle}
                  />
                </label>
                <button disabled={!newTaskTitle.trim()} type="submit">
                  Add task
                </button>
              </form>
              <div className="focus-task-list">
                {focusTasks.length === 0 ? (
                  <p className="focus-task-empty">
                    No tasks yet. Add one above to shape your session.
                  </p>
                ) : (
                  focusTasks.map((task, index) => (
                    <article className="focus-task-row" key={task.id}>
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <div className="focus-task-copy">
                        <strong>{task.title}</strong>
                        <small>
                          {task.estimateMinutes ? `${task.estimateMinutes} min` : 'No estimate'} ·{' '}
                          {task.dueDate ? `Due ${task.dueDate}` : 'No due date'}
                        </small>
                      </div>
                      <button
                        aria-label={`Remove ${task.title}`}
                        className="focus-task-remove"
                        onClick={() =>
                          setFocusTasks((tasks) => tasks.filter((item) => item.id !== task.id))
                        }
                        type="button"
                      >
                        Remove
                      </button>
                    </article>
                  ))
                )}
              </div>
            </section>

            <fieldset className="rounded-2xl border border-slate-200 bg-white p-4">
              <legend className="px-1 text-xs font-bold text-slate-600">
                Battery optimization
              </legend>
              <p className="text-sm leading-5 text-slate-700">
                Would you like to turn off battery optimization for Glacier so Android keeps the app
                watcher running reliably?
              </p>
              {batteryOptimizationExempt ? (
                <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                  Battery optimization is off for Glacier.
                </p>
              ) : (
                <div className="mt-3 flex flex-col gap-2">
                  <button
                    className="rounded-xl bg-[#123f50] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#0d3341]"
                    onClick={() => void openBatteryOptimizationSettings()}
                    type="button"
                  >
                    Yes, open Android battery settings
                  </button>
                  <button
                    className="rounded-xl border border-slate-300 px-4 py-3 text-xs font-extrabold text-slate-600"
                    onClick={() => setBatteryOptimizationOffRequested(false)}
                    type="button"
                  >
                    Not now
                  </button>
                </div>
              )}
            </fieldset>
          </div>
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
