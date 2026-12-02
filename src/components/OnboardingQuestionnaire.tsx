'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Capacitor } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'
import {
  loadOnboardingAnswers,
  markOnboardingCompleted,
  saveOnboardingAnswers,
} from '@/lib/onboarding'
import {
  DEFAULT_LOCAL_USER_STATE,
  loadLocalUserState,
  saveLocalUserStateStrict,
  STUDY_LENGTH_PRESETS,
  type FocusTask,
} from '@/lib/local-profile'
import {
  getAppCatalog,
  getWatcherStatus,
  getWeeklyUsageData,
  type WatcherStatus,
} from '@/lib/capacitor'
import AppPermissionControls from './AppPermissionControls'
import FriendControlDialog from './FriendControlDialog'
import {
  buildUsageSuggestions,
  formatMinutes,
  type AppUsageSuggestion,
  type CatalogApp,
} from '@/lib/usage'
import {
  checkFriendControlDisableRequestStatus,
  createFriendControlDisableRequest,
  loadPendingFriendControlDisableRequest,
  savePendingFriendControlDisableRequest,
  submitFriendControlDisableRequest,
  type PendingFriendControlDisableRequest,
} from '@/lib/app-limit-accountability'
import {
  DEFAULT_PAUSE_SECONDS,
  MAX_PAUSE_SECONDS,
  MIN_PAUSE_SECONDS,
  PAUSE_SECONDS_STEP,
  PAUSE_SECONDS_STORAGE_KEY,
  getItem,
  loadAppLimits,
  normalizePauseSeconds,
  saveAppLimitsStrict,
  setItemStrict,
  type AppLimits,
} from '@/lib/storage'

type Props = {
  step: 1 | 2 | 3 | 4
}

const DEFAULT_APP_LIMIT_MINUTES = 60

export default function OnboardingQuestionnaire({ step }: Props) {
  const router = useRouter()
  const [apps, setApps] = useState<CatalogApp[]>([])
  const [suggestions, setSuggestions] = useState<AppUsageSuggestion[]>([])
  const [limits, setLimits] = useState<AppLimits>({})
  const [limitsConfirmationOpen, setLimitsConfirmationOpen] = useState(false)
  const [minuteInputs, setMinuteInputs] = useState<Record<string, string>>({})
  const [appSearch, setAppSearch] = useState('')
  const [focusTasks, setFocusTasks] = useState<FocusTask[]>([])
  const [studyLengthMinutes, setStudyLengthMinutes] = useState(
    DEFAULT_LOCAL_USER_STATE.studyLengthMinutes,
  )
  const [pauseSeconds, setPauseSeconds] = useState(DEFAULT_PAUSE_SECONDS)
  const [savedPauseSeconds, setSavedPauseSeconds] = useState(DEFAULT_PAUSE_SECONDS)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [nextTaskId, setNextTaskId] = useState(1)
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)
  const [editingTaskTitle, setEditingTaskTitle] = useState('')
  const [editingTaskEstimate, setEditingTaskEstimate] = useState('')
  const [editingTaskDueDate, setEditingTaskDueDate] = useState('')
  const [batteryOptimizationOffRequested, setBatteryOptimizationOffRequested] = useState(false)
  const [blockAllAppsInFocusMode, setBlockAllAppsInFocusMode] = useState(false)
  const [friendControlEnabled, setFriendControlEnabled] = useState(false)
  const [friendControlDialog, setFriendControlDialog] = useState<'enable' | 'disable' | null>(null)
  const [friendControlRequestState, setFriendControlRequestState] = useState<
    'submitting' | 'submitted' | 'approved' | 'rejected' | 'error' | undefined
  >()
  const [friendControlRequestError, setFriendControlRequestError] = useState('')
  const [pendingFriendControlRequest, setPendingFriendControlRequest] =
    useState<PendingFriendControlDisableRequest | null>(null)
  const [friendControlStatusCheck, setFriendControlStatusCheck] = useState(0)
  const [watcherStatus, setWatcherStatus] = useState<WatcherStatus>({
    running: false,
    overlayPermission: false,
    usageAccess: false,
    batteryOptimizationExempt: false,
  })
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [usageAccessUnavailable, setUsageAccessUnavailable] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savingCountdown, setSavingCountdown] = useState(false)
  const [confirmingCountdownSave, setConfirmingCountdownSave] = useState(false)
  const [error, setError] = useState('')
  const native = Capacitor.isNativePlatform()
  const watcherPermissionsGranted = watcherStatus.overlayPermission && watcherStatus.usageAccess

  useEffect(() => {
    let active = true

    async function load() {
      try {
        if (native && step > 1) {
          const status = await getWatcherStatus()
          if (!active) return
          if (!status.running || !status.overlayPermission || !status.usageAccess) {
            router.replace('/onboarding-questions')
            return
          }
        }

        const [catalog, savedLimits, answers, pendingFriendRequest] = await Promise.all([
          step === 2 || step === 3 ? getAppCatalog() : Promise.resolve([]),
          loadAppLimits(),
          loadOnboardingAnswers(),
          loadPendingFriendControlDisableRequest(),
        ])
        if (!active) return
        setApps(catalog)
        setLimits(savedLimits)
        setBatteryOptimizationOffRequested(answers.batteryOptimizationOffRequested)
        setBlockAllAppsInFocusMode(answers.blockAllAppsInFocusMode)
        setFriendControlEnabled(answers.friendControlEnabled)
        setPendingFriendControlRequest(pendingFriendRequest)
        if (pendingFriendRequest) {
          setFriendControlRequestState('submitted')
          setFriendControlRequestError(pendingFriendRequest.lastStatusError ?? '')
        }
        if (step === 2) {
          const weeklyUsage = await getWeeklyUsageData()
          if (!active) return
          if (native && !weeklyUsage.granted) {
            setUsageAccessUnavailable(true)
            return
          }
          const nextSuggestions = buildUsageSuggestions(weeklyUsage.apps, catalog)
          if (nextSuggestions.length === 0) {
            router.replace('/onboarding-apps')
            return
          }
          setSuggestions(nextSuggestions)
          setLimits((current) => ({
            ...current,
            ...Object.fromEntries(
              nextSuggestions.map((suggestion) => [
                suggestion.packageName,
                suggestion.suggestedDailyLimitMinutes,
              ]),
            ),
          }))
          setMinuteInputs((current) => ({
            ...current,
            ...Object.fromEntries(
              nextSuggestions.map((suggestion) => [
                suggestion.packageName,
                String(suggestion.suggestedDailyLimitMinutes),
              ]),
            ),
          }))
        } else if (step === 4) {
          const [localState, savedPauseSeconds] = await Promise.all([
            loadLocalUserState(),
            getItem(PAUSE_SECONDS_STORAGE_KEY),
          ])
          if (!active) return
          setFocusTasks(localState.focusTasks)
          setNextTaskId(localState.nextTaskId)
          setStudyLengthMinutes(localState.studyLengthMinutes)
          if (savedPauseSeconds) {
            const parsed = Number.parseInt(savedPauseSeconds, 10)
            if (Number.isFinite(parsed) && parsed >= 1 && parsed <= MAX_PAUSE_SECONDS) {
              const normalized = normalizePauseSeconds(parsed)
              setPauseSeconds(normalized)
              setSavedPauseSeconds(normalized)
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
  }, [native, router, step])

  useEffect(() => {
    if (!pendingFriendControlRequest) return
    let cancelled = false
    const pollFriendControlRequest = async () => {
      const result = await checkFriendControlDisableRequestStatus(pendingFriendControlRequest)
      if (cancelled) return
      if (result.status === 'pending') {
        const lastStatusError = result.errorCode ?? null
        if (pendingFriendControlRequest.lastStatusError !== lastStatusError) {
          const updated = { ...pendingFriendControlRequest, lastStatusError }
          try {
            await savePendingFriendControlDisableRequest(updated)
            if (!cancelled) {
              setPendingFriendControlRequest(updated)
              setFriendControlRequestError(lastStatusError ?? '')
            }
          } catch (error) {
            if (!cancelled) {
              setFriendControlRequestError(
                `Status error could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
              )
            }
          }
        }
        return
      }

      try {
        await savePendingFriendControlDisableRequest(null)
        if (cancelled) return
        setPendingFriendControlRequest(null)
        if (result.status === 'approved') {
          setFriendControlEnabled(false)
          setFriendControlRequestState('approved')
          setFriendControlRequestError('')
          setError('Friend-control disable approved.')
        } else {
          setFriendControlRequestState('rejected')
          setFriendControlRequestError('')
          setError('Friend-control disable request rejected. Friend control remains on.')
        }
      } catch (error) {
        setError(
          `Friend-control request could not be cleared: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
        )
      }
    }

    void pollFriendControlRequest()
    const interval = window.setInterval(() => void pollFriendControlRequest(), 15_000)
    const app = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void pollFriendControlRequest()
    })
    return () => {
      cancelled = true
      window.clearInterval(interval)
      app?.then((listener) => listener.remove())
    }
  }, [pendingFriendControlRequest, friendControlStatusCheck])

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
    setEditingTaskId(nextTaskId)
    setEditingTaskTitle(title)
    setEditingTaskEstimate('')
    setEditingTaskDueDate('')
    setFocusTasks((tasks) => [
      ...tasks,
      { id: nextTaskId, title, estimateMinutes: null, dueDate: '', spentMinutes: 0 },
    ])
    setNextTaskId((id) => id + 1)
    setNewTaskTitle('')
  }

  function saveFocusTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = editingTaskTitle.trim()
    const estimateMinutes = editingTaskEstimate ? Number(editingTaskEstimate) : null
    if (editingTaskId === null || !title) return
    if (
      estimateMinutes !== null &&
      (!Number.isInteger(estimateMinutes) || estimateMinutes < 1 || estimateMinutes > 999)
    ) {
      return
    }
    setFocusTasks((tasks) =>
      tasks.map((task) =>
        task.id === editingTaskId
          ? { ...task, title, estimateMinutes, dueDate: editingTaskDueDate }
          : task,
      ),
    )
    setEditingTaskId(null)
    setEditingTaskTitle('')
    setEditingTaskEstimate('')
    setEditingTaskDueDate('')
  }

  function removeFocusTask(task: FocusTask) {
    setFocusTasks((tasks) => tasks.filter((item) => item.id !== task.id))
    if (editingTaskId === task.id) {
      setEditingTaskId(null)
      setEditingTaskTitle('')
      setEditingTaskEstimate('')
      setEditingTaskDueDate('')
    }
  }

  async function continueToNextStep(confirmedLimits = false) {
    if (step === 2 || step === 3) {
      const hasLimits = Object.values(limits).some((limit) => typeof limit === 'number')
      if (hasLimits && !confirmedLimits) {
        setLimitsConfirmationOpen(true)
        return
      }
    }

    setSaving(true)
    setError('')
    try {
      if (step === 1) {
        if (native) {
          const status = await getWatcherStatus()
          if (!status.running || !status.overlayPermission || !status.usageAccess) {
            setError('Enable both watcher permissions and start the app watcher before continuing.')
            setSaving(false)
            return
          }
        }
        await saveOnboardingAnswers({
          batteryOptimizationOffRequested,
          blockAllAppsInFocusMode,
          friendControlEnabled,
        })
        router.replace('/onboarding-suggestions')
        return
      }

      if (step === 2 || step === 3) {
        await saveAppLimitsStrict(limits)
        router.replace(step === 2 ? '/onboarding-apps' : '/onboarding-questions-cont')
      }
    } catch {
      setError(
        step === 1
          ? 'Your onboarding settings could not be saved. Please try again.'
          : 'Your app limits could not be saved. Please try again.',
      )
      setSaving(false)
    }
  }

  async function finishOnboarding() {
    if (native) {
      const status = await getWatcherStatus()
      if (!status.running || !status.overlayPermission || !status.usageAccess) {
        setError('Enable both watcher permissions and start the app watcher before continuing.')
        router.replace('/onboarding-questions')
        return
      }
    }
    setSaving(true)
    setError('')
    try {
      const localState = await loadLocalUserState()
      await saveLocalUserStateStrict({
        ...localState,
        studyLengthMinutes,
        focusTasks,
        nextTaskId: Math.max(localState.nextTaskId, nextTaskId),
      })
      const countdownToSave =
        friendControlEnabled && pauseSeconds > savedPauseSeconds ? savedPauseSeconds : pauseSeconds
      await setItemStrict(PAUSE_SECONDS_STORAGE_KEY, String(countdownToSave))
      await saveOnboardingAnswers({
        batteryOptimizationOffRequested,
        blockAllAppsInFocusMode,
        friendControlEnabled,
      })
      await markOnboardingCompleted()
      router.replace('/')
    } catch {
      setError('Your answers could not be saved. Please try again.')
      setSaving(false)
    }
  }

  async function requestFriendControlDisable() {
    setFriendControlRequestState('submitting')
    setFriendControlRequestError('')
    setError('')
    try {
      const request: PendingFriendControlDisableRequest = pendingFriendControlRequest ?? {
        ...createFriendControlDisableRequest(),
        submittedAt: Date.now(),
        lastStatusError: null,
      }
      await savePendingFriendControlDisableRequest(request)
      setPendingFriendControlRequest(request)
      await submitFriendControlDisableRequest(request)
      setFriendControlRequestState('submitted')
      setFriendControlRequestError('')
    } catch (requestError) {
      const message =
        requestError instanceof Error ? requestError.message : 'The permission request failed.'
      setFriendControlRequestError(message)
      setError(`Friend control request could not be submitted: ${message}`)
      setFriendControlRequestState('error')
    }
  }

  async function saveCountdown() {
    if (!friendControlEnabled || pauseSeconds <= savedPauseSeconds) return
    setSavingCountdown(true)
    setError('')
    try {
      await setItemStrict(PAUSE_SECONDS_STORAGE_KEY, String(pauseSeconds))
      setSavedPauseSeconds(pauseSeconds)
      setConfirmingCountdownSave(false)
    } catch {
      setError('Your countdown duration could not be saved. Please try again.')
    } finally {
      setSavingCountdown(false)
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
  const appsByPackage = new Map(apps.map((app) => [app.packageName, app]))
  const visibleApps =
    step === 2
      ? suggestions.flatMap((suggestion) => {
          const app = appsByPackage.get(suggestion.packageName)
          return app ? [app] : []
        })
      : [...filteredApps].sort(
          (a, b) => b.todayMinutes - a.todayMinutes || a.label.localeCompare(b.label),
        )
  const studyLengthIndex = Math.max(0, STUDY_LENGTH_PRESETS.indexOf(studyLengthMinutes))
  const continueButton =
    step < 4 ? (
      <button
        className={buttonClass}
        disabled={
          loading ||
          saving ||
          loadFailed ||
          (step === 1 && native && (!watcherStatus.running || !watcherPermissionsGranted)) ||
          (step === 2 && usageAccessUnavailable)
        }
        onClick={() => void continueToNextStep()}
        type="button"
      >
        {saving ? 'Saving…' : step === 2 ? 'Continue to all apps' : 'Continue'}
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
    )

  return (
    <main className="min-h-screen bg-white px-5 py-8 text-[#102d3b] sm:py-12">
      <section className="mx-auto flex min-h-[calc(100vh-4rem)] w-full flex-col sm:min-h-[calc(100vh-6rem)]">
        <div className="flex items-center justify-between">
          <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-cyan-300 to-cyan-600 text-xl font-extrabold text-white">
            G
          </div>
          {step === 3 && continueButton}
        </div>
        <div className="mt-10">
          <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-cyan-700">
            {step === 1 ? 'Welcome to Glacier · Step 1 of 4' : `Step ${step} of 4`}
          </p>
          <h1 className="mt-3 font-[Manrope] text-3xl font-extrabold leading-tight tracking-[-.045em]">
            {step === 1
              ? 'Set up Glacier’s app watcher'
              : step === 2
                ? 'some suggestions...'
                : step === 3
                  ? 'User Behaviour & Productivity Assessment'
                  : 'PERSONAL GOALS & CUSTOM TASKS'}
          </h1>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            {step === 1
              ? 'Allow two permissions and start the watcher.'
              : step === 2
                ? 'These apps stood out in your past week. Suggested daily limits are half your average daily usage.'
                : step === 3
                  ? 'Choose the apps you want to set daily limits for. You can change these limits later.'
                  : 'Set your focus session and pause lengths, then add tasks you would like to work on. You can change these later.'}
          </p>
        </div>

        {loading ? (
          <p className="mt-8 text-sm text-slate-600" role="status">
            Loading your saved answers…
          </p>
        ) : step === 1 ? (
          <div className="mt-7 space-y-5">
            <AppPermissionControls
              onBatteryOptimizationPreferenceChange={setBatteryOptimizationOffRequested}
              onWatcherStatusChange={setWatcherStatus}
            />
            <fieldset className="rounded-2xl border border-slate-200 bg-white p-4">
              <legend className="px-1 text-xs font-bold text-slate-600">Friend control</legend>
              <label className="flex items-start gap-3 text-sm font-semibold text-slate-700">
                <input
                  checked={friendControlEnabled}
                  disabled={Boolean(pendingFriendControlRequest)}
                  onChange={(event) => {
                    if (event.target.checked) {
                      setFriendControlDialog('enable')
                      return
                    }
                    if (friendControlEnabled) {
                      setFriendControlDialog('disable')
                      void requestFriendControlDisable()
                    }
                  }}
                  type="checkbox"
                />
                <span>
                  <strong className="block">Require friend approval to relax restrictions</strong>
                  <small className="mt-1 block text-xs font-normal text-slate-500">
                    This setting can’t be turned off without friend permission.
                  </small>
                </span>
              </label>
              {pendingFriendControlRequest && (
                <div
                  className="mt-3 grid gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
                  role="status"
                >
                  <p>
                    Friend-control disable request is awaiting approval.
                    {pendingFriendControlRequest.lastStatusError
                      ? ` Status check failed: ${pendingFriendControlRequest.lastStatusError}.`
                      : ''}
                  </p>
                  <button
                    className="justify-self-start font-bold underline"
                    onClick={() => setFriendControlStatusCheck((count) => count + 1)}
                    type="button"
                  >
                    Check status now
                  </button>
                </div>
              )}
            </fieldset>
          </div>
        ) : step === 2 || step === 3 ? (
          <div className="mt-7 space-y-3">
            {usageAccessUnavailable ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                Usage data is unavailable. Return to permissions, enable Usage access, and start the
                app watcher before continuing.
                <button
                  className="mt-3 block font-bold underline"
                  onClick={() => router.replace('/onboarding-questions')}
                  type="button"
                >
                  Back to permissions
                </button>
              </div>
            ) : null}
            {friendControlEnabled &&
              Object.values(limits).some((limit) => typeof limit === 'number') && (
                <p className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
                  To raise or remove a limit later, you’ll need permission from a friend outside
                  Glacier. Review your choices before continuing.
                </p>
              )}
            {step === 3 && apps.length > 0 && (
              <input
                aria-label="Search apps"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#102d3b] outline-none placeholder:text-slate-400 focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                onChange={(event) => setAppSearch(event.target.value)}
                placeholder="Search apps"
                type="search"
                value={appSearch}
              />
            )}
            {visibleApps.map((app) => {
              const value = limits[app.packageName]
              const isLimited = typeof value === 'number'
              const suggestion = suggestions.find((item) => item.packageName === app.packageName)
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
                  {suggestion && (
                    <p className="ml-7 mt-2 text-xs leading-5 text-slate-500">
                      {formatMinutes(suggestion.weeklyMinutes)} this week · Suggested daily limit:{' '}
                      {suggestion.suggestedDailyLimitMinutes} minutes
                    </p>
                  )}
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
            {!usageAccessUnavailable && apps.length === 0 && (
              <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                No apps are available to configure right now. You can set limits later in Glacier.
              </p>
            )}
            {!usageAccessUnavailable && apps.length > 0 && visibleApps.length === 0 && (
              <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                {step === 2 ? 'No suggestions to show.' : 'No apps match your search.'}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-7 space-y-5">
            <fieldset className="rounded-2xl border border-slate-200 bg-white p-4">
              <legend className="px-1 text-xs font-bold text-slate-600">Focus mode</legend>
              <p className="text-sm leading-5 text-slate-700">
                do you want all apps (except whitelisted ones) to be blocked by default when you're
                in focus mode?
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                When enabled, opening any non-whitelisted app during a Focus session brings up
                Glacier’s pause screen.
              </p>
              <div className="mt-3 flex gap-4">
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <input
                    checked={blockAllAppsInFocusMode}
                    name="block-all-apps-in-focus-mode"
                    onChange={() => setBlockAllAppsInFocusMode(true)}
                    type="radio"
                  />
                  Yes
                </label>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <input
                    checked={!blockAllAppsInFocusMode}
                    name="block-all-apps-in-focus-mode"
                    onChange={() => setBlockAllAppsInFocusMode(false)}
                    type="radio"
                  />
                  No
                </label>
              </div>
            </fieldset>
            <fieldset className="rounded-2xl border border-slate-200 bg-white p-4">
              <legend className="px-1 text-xs font-bold text-slate-600">Study preferences</legend>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span>
                    <strong className="block text-sm">Study Length</strong>
                    <small className="text-xs text-slate-500">Minutes per focus session</small>
                  </span>
                  <span className="flex items-center overflow-hidden rounded-lg border border-slate-300">
                    <button
                      aria-label="Decrease Study Length"
                      className="grid size-9 place-items-center text-base font-bold disabled:opacity-35"
                      disabled={studyLengthIndex === 0}
                      onClick={() =>
                        setStudyLengthMinutes(STUDY_LENGTH_PRESETS[studyLengthIndex - 1])
                      }
                      type="button"
                    >
                      ‹
                    </button>
                    <strong
                      aria-label={`${studyLengthMinutes} minutes`}
                      className="min-w-16 text-center text-xs"
                    >
                      {studyLengthMinutes} mins
                    </strong>
                    <button
                      aria-label="Increase Study Length"
                      className="grid size-9 place-items-center text-base font-bold disabled:opacity-35"
                      disabled={studyLengthIndex === STUDY_LENGTH_PRESETS.length - 1}
                      onClick={() =>
                        setStudyLengthMinutes(STUDY_LENGTH_PRESETS[studyLengthIndex + 1])
                      }
                      type="button"
                    >
                      ›
                    </button>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span>
                    <strong className="block text-sm">Countdown Duration</strong>
                    <small className="text-xs text-slate-500">
                      Seconds before YES / NO appears
                    </small>
                  </span>
                  <span className="flex items-center overflow-hidden rounded-lg border border-slate-300">
                    <button
                      aria-label="Decrease Pause Seconds"
                      className="grid size-9 place-items-center text-base font-bold disabled:opacity-35"
                      disabled={pauseSeconds <= MIN_PAUSE_SECONDS || savingCountdown}
                      onClick={() =>
                        setPauseSeconds(
                          Math.max(MIN_PAUSE_SECONDS, pauseSeconds - PAUSE_SECONDS_STEP),
                        )
                      }
                      type="button"
                    >
                      ‹
                    </button>
                    <strong
                      aria-label={`${pauseSeconds} seconds`}
                      className="min-w-16 text-center text-xs"
                    >
                      {pauseSeconds}s
                    </strong>
                    <button
                      aria-label="Increase Pause Seconds"
                      className="grid size-9 place-items-center text-base font-bold disabled:opacity-35"
                      disabled={
                        pauseSeconds >= MAX_PAUSE_SECONDS ||
                        savingCountdown ||
                        confirmingCountdownSave
                      }
                      onClick={() =>
                        setPauseSeconds(
                          Math.min(MAX_PAUSE_SECONDS, pauseSeconds + PAUSE_SECONDS_STEP),
                        )
                      }
                      type="button"
                    >
                      ›
                    </button>
                  </span>
                </div>
                {friendControlEnabled &&
                  pauseSeconds > savedPauseSeconds &&
                  (confirmingCountdownSave ? (
                    <div
                      aria-label="Confirm countdown change"
                      aria-modal="true"
                      className="grid gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
                      role="alertdialog"
                    >
                      <p className="text-sm font-semibold text-amber-950">
                        Are you sure? You won&apos;t be able to reverse this without friend
                        permission.
                      </p>
                      <div className="flex gap-2">
                        <button
                          className="rounded-lg bg-[#123f50] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                          disabled={savingCountdown}
                          onClick={() => void saveCountdown()}
                          type="button"
                        >
                          {savingCountdown ? 'Saving…' : 'Yes'}
                        </button>
                        <button
                          className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                          disabled={savingCountdown}
                          onClick={() => setConfirmingCountdownSave(false)}
                          type="button"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      className="w-full rounded-xl bg-[#123f50] px-4 py-3 text-xs font-extrabold text-white disabled:opacity-50"
                      onClick={() => setConfirmingCountdownSave(true)}
                      type="button"
                    >
                      Save
                    </button>
                  ))}
              </div>
            </fieldset>

            <section className="task-manager-card">
              <div className="focus-card-heading">
                <h3>Focus tasks</h3>
                <span className="selected-count">{focusTasks.length} tasks</span>
              </div>
              <p className="card-description">
                Add tasks for later. Set an estimate and due date now, or edit them in Focus.
              </p>
              <form className="task-add-form" onSubmit={addFocusTask}>
                <label>
                  <span className="sr-only">New focus task</span>
                  <input
                    maxLength={100}
                    onChange={(event) => setNewTaskTitle(event.target.value)}
                    placeholder="Add a task for later"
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
                  focusTasks.map((task) =>
                    editingTaskId === task.id ? (
                      <form className="focus-task-edit" key={task.id} onSubmit={saveFocusTask}>
                        <label className="task-title-field">
                          <span className="sr-only">Edit task</span>
                          <input
                            autoFocus
                            maxLength={100}
                            onChange={(event) => setEditingTaskTitle(event.target.value)}
                            value={editingTaskTitle}
                          />
                        </label>
                        <div className="task-edit-details">
                          <label>
                            <span>Time estimate</span>
                            <span className="time-estimate-input">
                              <input
                                aria-label="Time estimate in minutes"
                                inputMode="numeric"
                                max="999"
                                min="1"
                                onChange={(event) => setEditingTaskEstimate(event.target.value)}
                                placeholder="0"
                                type="number"
                                value={editingTaskEstimate}
                              />
                              <b>min</b>
                            </span>
                          </label>
                          <label>
                            <span>Due date</span>
                            <input
                              onChange={(event) => setEditingTaskDueDate(event.target.value)}
                              type="date"
                              value={editingTaskDueDate}
                            />
                          </label>
                        </div>
                        <div className="task-edit-actions">
                          <button disabled={!editingTaskTitle.trim()} type="submit">
                            Save
                          </button>
                          <button
                            onClick={() => {
                              setEditingTaskId(null)
                              setEditingTaskTitle('')
                              setEditingTaskEstimate('')
                              setEditingTaskDueDate('')
                            }}
                            type="button"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <article className="focus-task-row" key={task.id}>
                        <span>{String(task.id).padStart(2, '0')}</span>
                        <div className="focus-task-copy">
                          <strong>{task.title}</strong>
                          <small className="focus-task-meta">
                            {task.estimateMinutes ? `${task.estimateMinutes} min` : 'No estimate'} ·{' '}
                            {task.dueDate ? `Due ${task.dueDate}` : 'No due date'}
                          </small>
                          <span className="task-plan-progress">
                            <i
                              aria-label={`${task.spentMinutes} of ${(task.estimateMinutes ?? 10) + task.spentMinutes} minutes complete`}
                              role="progressbar"
                              style={
                                {
                                  '--task-plan-progress': `${(task.spentMinutes / ((task.estimateMinutes ?? 10) + task.spentMinutes)) * 100}%`,
                                } as React.CSSProperties
                              }
                            />
                          </span>
                        </div>
                        <div className="focus-task-actions">
                          <button
                            aria-label={`Edit ${task.title}`}
                            onClick={() => {
                              setEditingTaskId(task.id)
                              setEditingTaskTitle(task.title)
                              setEditingTaskEstimate(task.estimateMinutes?.toString() ?? '')
                              setEditingTaskDueDate(task.dueDate)
                            }}
                            title="Edit task"
                            type="button"
                          >
                            <svg
                              aria-hidden="true"
                              fill="none"
                              height="16"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.9"
                              viewBox="0 0 24 24"
                              width="16"
                            >
                              <path d="m4 16.5-.8 4.3 4.3-.8L20 7.5 16.5 4 4 16.5Z" />
                              <path d="m14.5 6 3.5 3.5" />
                            </svg>
                          </button>
                          <button
                            aria-label={`Remove ${task.title}`}
                            className="focus-task-remove"
                            onClick={() => removeFocusTask(task)}
                            title="Remove task"
                            type="button"
                          >
                            <svg
                              aria-hidden="true"
                              fill="none"
                              height="16"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.9"
                              viewBox="0 0 24 24"
                              width="16"
                            >
                              <path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6" />
                              <path d="M10 10v7M14 10v7" />
                            </svg>
                          </button>
                        </div>
                      </article>
                    ),
                  )
                )}
              </div>
            </section>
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

        {step !== 3 && <div className="mt-auto flex flex-col gap-3 pt-8">{continueButton}</div>}
      </section>
      {friendControlDialog && (
        <FriendControlDialog
          mode={friendControlDialog}
          onClose={() => setFriendControlDialog(null)}
          onConfirmEnable={() => {
            setFriendControlEnabled(true)
            setFriendControlDialog(null)
          }}
          onCheckStatus={() => setFriendControlStatusCheck((count) => count + 1)}
          onRetryRequest={() => void requestFriendControlDisable()}
          requestError={friendControlRequestError}
          requestState={friendControlRequestState}
        />
      )}
      {limitsConfirmationOpen && (
        <div
          className="fixed inset-0 z-[160] grid place-items-center bg-[#102d3b]/55 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLimitsConfirmationOpen(false)
          }}
          role="presentation"
        >
          <section
            aria-describedby="app-limits-confirmation-message"
            aria-labelledby="app-limits-confirmation-title"
            aria-modal="true"
            className="w-full max-w-md rounded-[28px] border border-white/80 bg-white p-6 text-[#102d3b] shadow-[0_30px_90px_rgba(16,45,59,.28)]"
            role="alertdialog"
          >
            <div className="grid gap-4 text-center">
              <svg
                aria-hidden="true"
                className="mx-auto size-12 text-red-600"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
              >
                <path d="M10.3 3.9 1.8 18.2A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z" />
                <path d="M12 9v4m0 4h.01" />
              </svg>
              <h2
                className="font-[Manrope] text-xl font-extrabold tracking-[-.03em]"
                id="app-limits-confirmation-title"
              >
                Confirm your app limits
              </h2>
              <p
                className="text-xl font-extrabold leading-snug"
                id="app-limits-confirmation-message"
              >
                {friendControlEnabled
                  ? "You will not be able to undo this decision without your friend's approval."
                  : 'Save these app limits?'}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <button
                  className="rounded-xl bg-red-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-red-700 disabled:opacity-60"
                  disabled={saving}
                  onClick={() => {
                    setLimitsConfirmationOpen(false)
                    void continueToNextStep(true)
                  }}
                  type="button"
                >
                  Yes
                </button>
                <button
                  className="rounded-xl bg-slate-200 px-4 py-3 text-sm font-extrabold text-slate-700 transition hover:bg-slate-300 disabled:opacity-60"
                  disabled={saving}
                  onClick={() => setLimitsConfirmationOpen(false)}
                  type="button"
                >
                  No
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
