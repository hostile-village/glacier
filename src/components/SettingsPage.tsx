'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import type { SocialData, SocialUser } from '@/lib/social-types'
import { loadOnboardingAnswers, saveOnboardingAnswers } from '@/lib/onboarding'
import {
  checkFriendControlDisableRequestStatus,
  checkPauseCountdownRequestStatus,
  clearPendingAccountabilityRequests,
  createFriendControlDisableRequest,
  createPauseCountdownRequestMessage,
  loadPendingFriendControlDisableRequest,
  loadPendingPauseCountdownRequest,
  savePendingFriendControlDisableRequest,
  savePendingPauseCountdownRequest,
  submitFriendControlDisableRequest,
  submitPauseCountdownRequest,
  type PendingFriendControlDisableRequest,
  type PendingPauseCountdownRequest,
} from '@/lib/app-limit-accountability'
import AppPermissionControls from './AppPermissionControls'
import DebugLogViewer from './DebugLogViewer'
import FriendControlDialog from './FriendControlDialog'
import {
  DEFAULT_PAUSE_SECONDS,
  MAX_PAUSE_SECONDS,
  MIN_PAUSE_SECONDS,
  PAUSE_SECONDS_STEP,
  PAUSE_SECONDS_STORAGE_KEY,
  clearGlacierData,
  getItem,
  normalizePauseSeconds,
  setItemStrict,
} from '@/lib/storage'

const avatarColors: Record<string, string> = {
  violet: 'from-violet-400 to-indigo-600',
  blue: 'from-cyan-400 to-blue-600',
  coral: 'from-orange-300 to-rose-500',
  green: 'from-emerald-300 to-teal-600',
  gold: 'from-amber-300 to-orange-500',
}

function Avatar({ user, small = false }: { user: SocialUser; small?: boolean }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${avatarColors[user.avatarColor] ?? avatarColors.violet} font-[Manrope] font-extrabold text-white shadow-sm ${small ? 'size-10 text-xs' : 'size-12 text-sm'}`}
    >
      {user.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()}
    </span>
  )
}

export function WeeklyLeaderboard({ data }: { data: SocialData }) {
  const rankedPlayers = [data.currentUser, ...data.friends].sort(
    (first, second) => second.leaderboardScore - first.leaderboardScore,
  )

  return (
    <section className="home-leaderboard rounded-[26px] border border-[var(--line)] bg-[var(--card)] p-5 shadow-[0_9px_28px_rgba(34,100,117,.07)]">
      <div className="mb-4 flex items-end justify-between border-b border-[var(--line)] pb-4">
        <div>
          <span className="eyebrow">Weekly leaderboard</span>
          <h3 className="mt-1 font-[Manrope] text-lg font-extrabold">
            Your focus circle (dummy data)
          </h3>
        </div>
        <span className="text-[10px] text-[var(--muted)]">{data.friends.length} friends</span>
      </div>
      <div className="grid">
        {rankedPlayers.map((player, index) => {
          const rank = index + 1
          const isCurrentUser = player.id === data.currentUser.id
          return (
            <article
              className={`grid grid-cols-[32px_auto_1fr_auto] items-center gap-3 border-b border-[var(--line)] px-1 py-3 last:border-0 ${isCurrentUser ? 'rounded-xl bg-[var(--ice)]' : ''}`}
              key={player.id}
            >
              <span
                className={`font-[Manrope] text-xs font-extrabold ${rank <= 3 ? 'text-violet-500' : 'text-[var(--muted)]'}`}
              >
                #{rank}
              </span>
              <Avatar user={player} />
              <div>
                <strong className="block text-xs">
                  {player.name}
                  {isCurrentUser && (
                    <span className="ml-1 text-[9px] text-[var(--muted)]">(You)</span>
                  )}
                </strong>
                <small className="mt-1 block text-[9px] text-[var(--muted)]">
                  @{player.username}
                </small>
              </div>
              <div className="text-right">
                <strong className="block font-[Manrope] text-sm">
                  {player.leaderboardScore.toLocaleString()}
                </strong>
                <small className="text-[8px] uppercase tracking-wider text-[var(--muted)]">
                  focus pts
                </small>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function SettingsPage({
  data,
  onProfileChange,
  onOpenAppLimits,
}: {
  data: SocialData
  onProfileChange: (updates: Partial<Pick<SocialUser, 'name' | 'username' | 'avatarColor'>>) => void
  onOpenAppLimits: () => void
}) {
  const [message, setMessage] = useState('')
  const [pauseSeconds, setPauseSeconds] = useState<number>(DEFAULT_PAUSE_SECONDS)
  const [draftPauseSeconds, setDraftPauseSeconds] = useState<number>(DEFAULT_PAUSE_SECONDS)
  const [friendControlEnabled, setFriendControlEnabled] = useState(false)
  const [friendControlSaving, setFriendControlSaving] = useState(false)
  const [friendControlDialog, setFriendControlDialog] = useState<'enable' | 'disable' | null>(null)
  const [friendControlRequestState, setFriendControlRequestState] = useState<
    'submitting' | 'submitted' | 'approved' | 'rejected' | 'error' | undefined
  >()
  const [friendControlRequestError, setFriendControlRequestError] = useState('')
  const [savingPauseSeconds, setSavingPauseSeconds] = useState(false)
  const [pendingFriendControlRequest, setPendingFriendControlRequest] =
    useState<PendingFriendControlDisableRequest | null>(null)
  const [pendingCountdownRequest, setPendingCountdownRequest] =
    useState<PendingPauseCountdownRequest | null>(null)
  const [countdownStatusCheck, setCountdownStatusCheck] = useState(0)
  const [friendControlStatusCheck, setFriendControlStatusCheck] = useState(0)
  const [settingsReady, setSettingsReady] = useState(false)
  const [clearingData, setClearingData] = useState(false)
  const [clearingRequests, setClearingRequests] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [saved, answers, pendingRequest, pendingFriendRequest] = await Promise.all([
          getItem(PAUSE_SECONDS_STORAGE_KEY),
          loadOnboardingAnswers(),
          loadPendingPauseCountdownRequest(),
          loadPendingFriendControlDisableRequest(),
        ])
        if (cancelled) return
        setFriendControlEnabled(answers.friendControlEnabled)
        setPendingCountdownRequest(pendingRequest)
        setPendingFriendControlRequest(pendingFriendRequest)
        if (pendingFriendRequest) setFriendControlRequestState('submitted')
        if (saved) {
          const parsed = Number.parseInt(saved, 10)
          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= MAX_PAUSE_SECONDS) {
            const normalized = normalizePauseSeconds(parsed)
            setPauseSeconds(normalized)
            setDraftPauseSeconds(normalized)
          }
        }
        setSettingsReady(true)
      } catch (error) {
        if (!cancelled) {
          setMessage(
            `Settings could not be loaded: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
          )
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!settingsReady || !pendingCountdownRequest) return
    let cancelled = false
    const pollCountdownRequest = async () => {
      const result = await checkPauseCountdownRequestStatus(pendingCountdownRequest)
      if (cancelled) return
      if (result.status === 'pending') {
        const lastStatusError = result.errorCode ?? null
        if (pendingCountdownRequest.lastStatusError !== lastStatusError) {
          const updated = { ...pendingCountdownRequest, lastStatusError }
          try {
            await savePendingPauseCountdownRequest(updated)
            if (!cancelled) setPendingCountdownRequest(updated)
          } catch (error) {
            if (!cancelled) {
              setMessage(
                `Countdown status error could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
              )
            }
          }
        }
        return
      }
      if (result.status === 'approved') {
        try {
          await setItemStrict(
            PAUSE_SECONDS_STORAGE_KEY,
            String(pendingCountdownRequest.targetPauseSeconds),
          )
          await savePendingPauseCountdownRequest(null)
          setPauseSeconds(pendingCountdownRequest.targetPauseSeconds)
          setDraftPauseSeconds(pendingCountdownRequest.targetPauseSeconds)
          setPendingCountdownRequest(null)
          setMessage('Countdown duration approved and applied.')
        } catch (error) {
          setMessage(
            `Approved countdown duration could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
          )
        }
      } else if (result.status === 'rejected') {
        try {
          await savePendingPauseCountdownRequest(null)
          setPendingCountdownRequest(null)
          setDraftPauseSeconds(pauseSeconds)
          setMessage('Countdown change rejected. The current duration remains.')
        } catch (error) {
          setMessage(
            `Countdown request could not be cleared: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
          )
        }
      }
    }

    void pollCountdownRequest()
    const interval = window.setInterval(() => void pollCountdownRequest(), 15_000)
    const app = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void pollCountdownRequest()
    })
    return () => {
      cancelled = true
      window.clearInterval(interval)
      app?.then((listener) => listener.remove())
    }
  }, [settingsReady, pendingCountdownRequest, pauseSeconds, countdownStatusCheck])

  useEffect(() => {
    if (!settingsReady || !pendingFriendControlRequest) return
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
              setMessage(
                `Friend-control status error could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
              )
            }
          }
        }
        return
      }

      if (result.status === 'approved') {
        try {
          const answers = await loadOnboardingAnswers()
          await saveOnboardingAnswers({ ...answers, friendControlEnabled: false })
          await savePendingFriendControlDisableRequest(null)
          if (cancelled) return
          setFriendControlEnabled(false)
          setPendingFriendControlRequest(null)
          setFriendControlRequestState('approved')
          setFriendControlRequestError('')
          setMessage('Friend-control disable approved and applied.')
        } catch (error) {
          setMessage(
            `Approved friend-control change could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
          )
        }
      } else {
        try {
          await savePendingFriendControlDisableRequest(null)
          if (cancelled) return
          setPendingFriendControlRequest(null)
          setFriendControlRequestState('rejected')
          setFriendControlRequestError('')
          setMessage('Friend-control disable request rejected. Friend control remains on.')
        } catch (error) {
          setMessage(
            `Friend-control request could not be cleared: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
          )
        }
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
  }, [settingsReady, pendingFriendControlRequest, friendControlStatusCheck])

  const updatePauseSeconds = (next: number) => {
    if (!settingsReady || savingPauseSeconds || pendingCountdownRequest) return
    const clamped = normalizePauseSeconds(next)
    if (clamped === draftPauseSeconds) return
    setDraftPauseSeconds(clamped)
    if (!friendControlEnabled) {
      void persistCountdown(clamped)
    }
  }

  const persistCountdown = async (seconds: number) => {
    setSavingPauseSeconds(true)
    setMessage('')
    try {
      await setItemStrict(PAUSE_SECONDS_STORAGE_KEY, String(seconds))
      setPauseSeconds(seconds)
      setDraftPauseSeconds(seconds)
    } catch (error) {
      setDraftPauseSeconds(pauseSeconds)
      setMessage(
        `Countdown duration could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
      )
    } finally {
      setSavingPauseSeconds(false)
    }
  }

  const changeFriendControl = (enabled: boolean) => {
    if (!enabled) {
      if (friendControlEnabled) {
        setFriendControlDialog('disable')
        void requestFriendControlDisable()
      }
      return
    }
    if (!friendControlEnabled) setFriendControlDialog('enable')
  }

  const requestFriendControlDisable = async () => {
    if (friendControlSaving) return
    setFriendControlSaving(true)
    setMessage('')
    setFriendControlRequestState('submitting')
    setFriendControlRequestError('')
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
      setMessage('Permission request sent. Friend control remains on while your friend reviews it.')
    } catch (error) {
      const requestError =
        error instanceof Error ? error.message : 'The permission request could not be sent.'
      setFriendControlRequestError(requestError)
      setFriendControlRequestState('error')
      setMessage(`Friend control request could not be submitted: ${requestError}`)
    } finally {
      setFriendControlSaving(false)
    }
  }

  const enableFriendControl = async () => {
    setFriendControlSaving(true)
    setMessage('')
    try {
      const answers = await loadOnboardingAnswers()
      await saveOnboardingAnswers({ ...answers, friendControlEnabled: true })
      setFriendControlEnabled(true)
      setFriendControlDialog(null)
    } catch (error) {
      setMessage(
        `Friend control could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
      )
    } finally {
      setFriendControlSaving(false)
    }
  }

  const saveCountdown = async () => {
    if (
      !friendControlEnabled ||
      draftPauseSeconds === pauseSeconds ||
      savingPauseSeconds ||
      pendingCountdownRequest
    ) {
      return
    }
    setSavingPauseSeconds(true)
    setMessage('')
    try {
      if (draftPauseSeconds > pauseSeconds) {
        await setItemStrict(PAUSE_SECONDS_STORAGE_KEY, String(draftPauseSeconds))
        setPauseSeconds(draftPauseSeconds)
        return
      }

      const request: PendingPauseCountdownRequest = {
        requestType: 'pause_countdown',
        currentPauseSeconds: pauseSeconds,
        targetPauseSeconds: draftPauseSeconds,
        message: createPauseCountdownRequestMessage(pauseSeconds, draftPauseSeconds),
        submittedAt: Date.now(),
        lastStatusError: null,
        submissionAttempts: 0,
        lastSubmissionError: null,
      }
      await savePendingPauseCountdownRequest(request)
      setPendingCountdownRequest(request)
      await sendCountdownRequest(request)
    } catch (error) {
      setMessage(
        `Countdown change could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
      )
    } finally {
      setSavingPauseSeconds(false)
    }
  }

  const sendCountdownRequest = async (request: PendingPauseCountdownRequest) => {
    try {
      await submitPauseCountdownRequest(request, (submissionState) => {
        setPendingCountdownRequest((current) => {
          if (!current) return current
          const updated = { ...current, ...submissionState }
          void savePendingPauseCountdownRequest(updated)
          return updated
        })
      })
      setMessage('Request submitted. Pending friend approval.')
    } catch (error) {
      setMessage(
        `Countdown approval request could not be submitted: ${error instanceof Error ? error.message : 'Unknown network error.'}`,
      )
    }
  }

  const retryCountdownRequest = async () => {
    if (!pendingCountdownRequest || savingPauseSeconds) return
    setSavingPauseSeconds(true)
    setMessage('')
    try {
      await sendCountdownRequest(pendingCountdownRequest)
    } finally {
      setSavingPauseSeconds(false)
    }
  }

  const handleClearData = async () => {
    if (
      !window.confirm(
        'Clear all Glacier data on this device? This removes your profile, progress, preferences, and settings, then returns to onboarding.',
      )
    ) {
      return
    }

    setClearingData(true)
    setMessage('')
    try {
      await clearGlacierData()
      document.cookie = 'glacier_theme=; path=/; max-age=0; SameSite=Lax'
      window.location.assign('/')
    } catch (error) {
      setMessage(
        `Could not clear app data: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
      )
      setClearingData(false)
    }
  }

  const handleClearRequestBacklog = async () => {
    if (
      !window.confirm(
        'Clear all pending accountability requests saved on this device? This only removes the local requests; it does not cancel requests already sent.',
      )
    ) {
      return
    }

    setClearingRequests(true)
    setMessage('')
    try {
      await clearPendingAccountabilityRequests()
      setPendingCountdownRequest(null)
      setPendingFriendControlRequest(null)
      setFriendControlRequestState(undefined)
      setMessage('Pending accountability requests cleared from this device.')
    } catch (error) {
      setMessage(
        `Could not clear pending requests: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
      )
    } finally {
      setClearingRequests(false)
    }
  }

  return (
    <section className="grid gap-4 pb-4">
      <div className="flex items-end justify-between gap-5 px-1 pb-1 pt-5">
        <div>
          <h2 className="font-[Manrope] text-3xl font-extrabold tracking-[-.04em]">Profile</h2>
        </div>
      </div>

      {message && (
        <p
          className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 py-3 text-xs font-semibold text-[var(--blue-dark)]"
          role="status"
        >
          {message}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[.65fr]">
        <div className="grid content-start gap-4">
          <section className="rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
            <div className="mb-4 flex items-center gap-3">
              <Avatar user={data.currentUser} />
              <div>
                <span className="eyebrow">Local profile</span>
                <h3 className="mt-1 font-[Manrope] text-base font-extrabold">
                  {data.currentUser.name}
                </h3>
              </div>
            </div>
            <div className="grid gap-3">
              <label className="grid gap-1.5 text-[11px] font-bold">
                Display name
                <input
                  className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-2.5 text-xs font-normal outline-none focus:border-cyan-500"
                  maxLength={60}
                  onChange={(event) => onProfileChange({ name: event.target.value })}
                  value={data.currentUser.name}
                />
              </label>
              <label className="grid gap-1.5 text-[11px] font-bold">
                Username
                <input
                  className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-2.5 text-xs font-normal lowercase outline-none focus:border-cyan-500"
                  enterKeyHint="done"
                  maxLength={40}
                  onChange={(event) =>
                    onProfileChange({ username: event.target.value.toLowerCase() })
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      event.currentTarget.blur()
                    }
                  }}
                  value={data.currentUser.username}
                />
              </label>
              <div className="grid gap-1.5 text-[11px] font-bold">
                <span>Avatar color</span>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(avatarColors).map(([colorKey, gradient]) => (
                    <button
                      aria-label={`Select ${colorKey} avatar color`}
                      className={`size-8 rounded-xl bg-gradient-to-br ${gradient} transition ${data.currentUser.avatarColor === colorKey ? 'ring-2 ring-[var(--ink)] ring-offset-2' : 'opacity-75 hover:opacity-100'}`}
                      key={colorKey}
                      onClick={() => onProfileChange({ avatarColor: colorKey })}
                      type="button"
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
          <section className="rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <span className="eyebrow">Find your people</span>
                <h3 className="mt-1 font-[Manrope] text-base font-extrabold">
                  Add friends (dummy data)
                </h3>
              </div>
              <Link
                href="/friend-list"
                className="rounded-lg bg-sky-100 px-3 py-2 text-[10px] font-extrabold text-sky-800 transition-colors hover:bg-sky-200"
              >
                View List
              </Link>
            </div>
            <div className="grid gap-2">
              {data.suggestions.length === 0 ? (
                <p className="text-[10px] leading-5 text-[var(--muted)]">
                  No new suggestions right now.
                </p>
              ) : (
                data.suggestions.map((person) => (
                  <div
                    className="flex items-center gap-3 rounded-2xl border border-[var(--line)] p-2.5"
                    key={person.id}
                  >
                    <Avatar user={person} small />
                    <div className="min-w-0 flex-1">
                      <strong className="block truncate text-[11px]">{person.name}</strong>
                      <small className="text-[8px] text-[var(--muted)]">@{person.username}</small>
                    </div>
                    <button
                      className="rounded-lg bg-[#173f50] px-2.5 py-2 text-[9px] font-bold text-white"
                      type="button"
                      onClick={() => setMessage('Friends list is static in this prototype.')}
                    >
                      Add
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {data.friendRequests.length > 0 && (
            <section className="rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
              <h3 className="mb-3 font-[Manrope] text-sm font-extrabold">Friend requests</h3>
              <div className="grid gap-3">
                {data.friendRequests.map((request) => (
                  <div className="flex items-center gap-3" key={request.id}>
                    <Avatar user={request.requester} small />
                    <div className="min-w-0 flex-1">
                      <strong className="block truncate text-[10px]">
                        {request.requester.name}
                      </strong>
                      <small className="text-[8px] text-[var(--muted)]">
                        Wants to compete with you
                      </small>
                    </div>
                    <button
                      className="rounded-lg bg-emerald-100 px-2 py-1.5 text-[8px] font-extrabold text-emerald-700"
                      onClick={() => setMessage('Friends list is static in this prototype.')}
                      type="button"
                    >
                      Accept
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          <section className="grid gap-3 rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
            <div>
              <span className="eyebrow">Manage your setup</span>
              <h3 className="mt-1 font-[Manrope] text-base font-extrabold">App settings</h3>
            </div>
            <label className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-xl border border-[var(--line)] bg-[var(--ice)] px-4 py-3">
              <span>
                <strong className="block text-[11px]">Friend-controlled restrictions</strong>
                <small className="mt-1 block text-[9px] text-[var(--muted)]">
                  Require friend approval to raise or remove app limits or disable focus pauses.
                  This can’t be turned off without friend permission.
                </small>
              </span>
              <input
                aria-label="Require friend approval to relax restrictions"
                checked={friendControlEnabled}
                disabled={
                  !settingsReady || friendControlSaving || Boolean(pendingFriendControlRequest)
                }
                onChange={(event) => void changeFriendControl(event.target.checked)}
                type="checkbox"
              />
            </label>
            {pendingFriendControlRequest && (
              <div className="grid gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-950">
                  Friend-control disable request is awaiting approval.
                  {pendingFriendControlRequest.lastStatusError
                    ? ` Last status check failed: ${pendingFriendControlRequest.lastStatusError}.`
                    : ''}
                </p>
                <button
                  className="justify-self-start rounded-lg border border-amber-500 px-3 py-1.5 text-[10px] font-bold text-amber-950"
                  onClick={() => setFriendControlStatusCheck((count) => count + 1)}
                  type="button"
                >
                  Check status now
                </button>
              </div>
            )}
            <label className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-xl border border-[var(--line)] bg-[var(--ice)] px-4 py-3">
              <span>
                <strong className="block text-[11px]">Countdown Duration</strong>
                <small className="mt-1 block text-[9px] text-[var(--muted)]">
                  Seconds before YES / NO appears
                </small>
              </span>
              <span className="flex items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--card)]">
                <button
                  aria-label="Decrease Pause Seconds"
                  className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                  disabled={
                    !settingsReady ||
                    draftPauseSeconds <= MIN_PAUSE_SECONDS ||
                    savingPauseSeconds ||
                    Boolean(pendingCountdownRequest)
                  }
                  onClick={() => updatePauseSeconds(draftPauseSeconds - PAUSE_SECONDS_STEP)}
                  type="button"
                >
                  ‹
                </button>
                <strong
                  aria-label={`${draftPauseSeconds} seconds`}
                  className="min-w-12 text-center text-xs"
                >
                  {draftPauseSeconds}s
                </strong>
                <button
                  aria-label="Increase Pause Seconds"
                  className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                  disabled={
                    !settingsReady ||
                    draftPauseSeconds >= MAX_PAUSE_SECONDS ||
                    savingPauseSeconds ||
                    Boolean(pendingCountdownRequest)
                  }
                  onClick={() => updatePauseSeconds(draftPauseSeconds + PAUSE_SECONDS_STEP)}
                  type="button"
                >
                  ›
                </button>
              </span>
              <small className="col-span-2 text-[9px] text-[var(--muted)]">
                {friendControlEnabled
                  ? 'Shortening this timer requires friend approval.'
                  : 'You can shorten or lengthen this timer while friend-controlled restrictions are off.'}
              </small>
              {friendControlEnabled && draftPauseSeconds !== pauseSeconds && (
                <button
                  className="col-span-2 rounded-lg bg-[#123f50] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                  disabled={savingPauseSeconds || Boolean(pendingCountdownRequest)}
                  onClick={() => void saveCountdown()}
                  type="button"
                >
                  {savingPauseSeconds
                    ? 'Saving…'
                    : draftPauseSeconds < pauseSeconds
                      ? 'Request friend approval'
                      : 'Save'}
                </button>
              )}
              {pendingCountdownRequest && (
                <div
                  className="col-span-2 grid gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3"
                  role="status"
                >
                  <p className="text-xs font-semibold text-amber-950">
                    Countdown reduction to {pendingCountdownRequest.targetPauseSeconds}s is awaiting
                    friend approval.
                  </p>
                  {pendingCountdownRequest.lastSubmissionError && (
                    <>
                      <small className="text-[10px] text-amber-900">
                        The approval server could not be reached. Your current timer remains
                        unchanged.
                      </small>
                      <button
                        className="justify-self-start rounded-lg border border-amber-500 px-3 py-1.5 text-[10px] font-bold text-amber-950 disabled:opacity-50"
                        disabled={savingPauseSeconds}
                        onClick={() => void retryCountdownRequest()}
                        type="button"
                      >
                        Retry request
                      </button>
                    </>
                  )}
                  {pendingCountdownRequest.lastStatusError && (
                    <small className="text-[10px] text-amber-900">
                      Status check failed: {pendingCountdownRequest.lastStatusError}.
                    </small>
                  )}
                  <button
                    className="justify-self-start rounded-lg border border-amber-500 px-3 py-1.5 text-[10px] font-bold text-amber-950"
                    onClick={() => setCountdownStatusCheck((count) => count + 1)}
                    type="button"
                  >
                    Check status now
                  </button>
                </div>
              )}
            </label>
            <button
              className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-4 py-3 text-left text-xs font-bold text-[var(--blue-dark)] hover:opacity-80"
              onClick={onOpenAppLimits}
              type="button"
            >
              Edit app limits
            </button>
            <DebugLogViewer />
            <section className="grid gap-3 rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
              <div>
                <span className="eyebrow">Accountability requests</span>
                <h3 className="mt-1 font-[Manrope] text-base font-extrabold">
                  Clear request backlog
                </h3>
                <p className="mt-1 text-[10px] leading-5 text-[var(--muted)]">
                  Remove pending requests saved on this device. Requests already sent are not
                  cancelled.
                </p>
              </div>
              <button
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                disabled={clearingRequests}
                onClick={() => void handleClearRequestBacklog()}
                type="button"
              >
                {clearingRequests ? 'Clearing request backlog…' : 'Clear pending requests'}
              </button>
            </section>
            <button
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
              disabled={clearingData}
              onClick={() => void handleClearData()}
              type="button"
            >
              {clearingData
                ? 'Clearing app preferences…'
                : 'Clear app preferences and return to onboarding'}
            </button>
          </section>
          <section className="grid gap-3 rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
            <div>
              <h3 className="font-[Manrope] text-base font-extrabold">Manage app permissions</h3>
            </div>
            <div className="grid gap-3">
              <AppPermissionControls />
            </div>
          </section>
        </div>
      </div>
      {friendControlDialog && (
        <FriendControlDialog
          mode={friendControlDialog}
          onClose={() => setFriendControlDialog(null)}
          onConfirmEnable={() => void enableFriendControl()}
          onCheckStatus={() => setFriendControlStatusCheck((count) => count + 1)}
          onRetryRequest={() => void requestFriendControlDisable()}
          requestError={friendControlRequestError}
          requestState={friendControlRequestState}
        />
      )}
    </section>
  )
}
