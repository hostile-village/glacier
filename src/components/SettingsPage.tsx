'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SocialData, SocialUser } from '@/lib/social-types'
import { loadOnboardingAnswers, saveOnboardingAnswers } from '@/lib/onboarding'
import AppPermissionControls from './AppPermissionControls'
import { STUDY_LENGTH_PRESETS } from '@/lib/local-profile'
import {
  DEFAULT_PAUSE_SECONDS,
  MAX_PAUSE_SECONDS,
  MIN_PAUSE_SECONDS,
  PAUSE_SECONDS_STEP,
  PAUSE_SECONDS_STORAGE_KEY,
  clearGlacierData,
  getItem,
  normalizePauseSeconds,
  setItem,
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
  onStudyLengthChange,
  studyLengthMinutes,
}: {
  data: SocialData
  onProfileChange: (updates: Partial<Pick<SocialUser, 'name' | 'username' | 'avatarColor'>>) => void
  onOpenAppLimits: () => void
  onStudyLengthChange: (minutes: number) => void
  studyLengthMinutes: number
}) {
  const [message, setMessage] = useState('')
  const [pauseSeconds, setPauseSeconds] = useState<number>(DEFAULT_PAUSE_SECONDS)
  const [draftPauseSeconds, setDraftPauseSeconds] = useState<number>(DEFAULT_PAUSE_SECONDS)
  const [friendControlEnabled, setFriendControlEnabled] = useState(false)
  const [friendControlSaving, setFriendControlSaving] = useState(false)
  const [savingPauseSeconds, setSavingPauseSeconds] = useState(false)
  const [confirmingPauseSeconds, setConfirmingPauseSeconds] = useState(false)
  const [settingsReady, setSettingsReady] = useState(false)
  const [clearingData, setClearingData] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [saved, answers] = await Promise.all([
          getItem(PAUSE_SECONDS_STORAGE_KEY),
          loadOnboardingAnswers(),
        ])
        if (cancelled) return
        setFriendControlEnabled(answers.friendControlEnabled)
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

  const updatePauseSeconds = (next: number) => {
    const clamped = normalizePauseSeconds(next)
    if (clamped < draftPauseSeconds) return
    setDraftPauseSeconds(clamped)
    if (!friendControlEnabled) {
      setPauseSeconds(clamped)
      void setItem(PAUSE_SECONDS_STORAGE_KEY, String(clamped))
    }
  }

  const changeFriendControl = async (enabled: boolean) => {
    if (!enabled) {
      if (friendControlEnabled) {
        setMessage('You need friend permission to turn off friend control.')
      }
      return
    }
    if (
      friendControlEnabled ||
      !window.confirm(
        'Turning on friend control means you won’t be able to turn it back off without friend permission. Continue?',
      )
    ) {
      return
    }

    setFriendControlSaving(true)
    setMessage('')
    try {
      const answers = await loadOnboardingAnswers()
      await saveOnboardingAnswers({ ...answers, friendControlEnabled: true })
      setFriendControlEnabled(true)
    } catch (error) {
      setMessage(
        `Friend control could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
      )
    } finally {
      setFriendControlSaving(false)
    }
  }

  const saveCountdown = async () => {
    if (draftPauseSeconds <= pauseSeconds) return
    setSavingPauseSeconds(true)
    setMessage('')
    try {
      await setItemStrict(PAUSE_SECONDS_STORAGE_KEY, String(draftPauseSeconds))
      setPauseSeconds(draftPauseSeconds)
      setConfirmingPauseSeconds(false)
    } catch (error) {
      setMessage(
        `Countdown duration could not be saved: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
      )
    } finally {
      setSavingPauseSeconds(false)
    }
  }

  const studyLengthIndex = Math.max(0, STUDY_LENGTH_PRESETS.indexOf(studyLengthMinutes))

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
                disabled={!settingsReady || friendControlSaving}
                onChange={(event) => void changeFriendControl(event.target.checked)}
                type="checkbox"
              />
            </label>
            <label className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-xl border border-[var(--line)] bg-[var(--ice)] px-4 py-3">
              <span>
                <strong className="block text-[11px]">Focus period time</strong>
                <small className="mt-1 block text-[9px] text-[var(--muted)]">
                  Minutes per focus session
                </small>
              </span>
              <span className="flex items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--card)]">
                <button
                  aria-label="Decrease focus period time"
                  className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                  disabled={studyLengthIndex === 0}
                  onClick={() => onStudyLengthChange(STUDY_LENGTH_PRESETS[studyLengthIndex - 1])}
                  type="button"
                >
                  ‹
                </button>
                <strong
                  aria-label={`${studyLengthMinutes} minutes`}
                  className="min-w-12 text-center text-xs"
                >
                  {studyLengthMinutes} mins
                </strong>
                <button
                  aria-label="Increase focus period time"
                  className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                  disabled={studyLengthIndex === STUDY_LENGTH_PRESETS.length - 1}
                  onClick={() => onStudyLengthChange(STUDY_LENGTH_PRESETS[studyLengthIndex + 1])}
                  type="button"
                >
                  ›
                </button>
              </span>
            </label>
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
                  disabled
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
                    confirmingPauseSeconds
                  }
                  onClick={() => updatePauseSeconds(draftPauseSeconds + PAUSE_SECONDS_STEP)}
                  type="button"
                >
                  ›
                </button>
              </span>
              <small className="col-span-2 text-[9px] text-[var(--muted)]">
                The timer can only be shortened during onboarding.
              </small>
              {friendControlEnabled &&
                draftPauseSeconds > pauseSeconds &&
                (confirmingPauseSeconds ? (
                  <div
                    aria-label="Confirm countdown change"
                    aria-modal="true"
                    className="col-span-2 grid gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
                    role="alertdialog"
                  >
                    <p className="text-xs font-semibold text-amber-950">
                      Are you sure? You won&apos;t be able to reverse this without friend
                      permission.
                    </p>
                    <div className="flex gap-2">
                      <button
                        className="rounded-lg bg-[#123f50] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                        disabled={savingPauseSeconds}
                        onClick={() => void saveCountdown()}
                        type="button"
                      >
                        {savingPauseSeconds ? 'Saving…' : 'Yes'}
                      </button>
                      <button
                        className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs font-bold text-[var(--ink)]"
                        disabled={savingPauseSeconds}
                        onClick={() => setConfirmingPauseSeconds(false)}
                        type="button"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    className="col-span-2 rounded-lg bg-[#123f50] px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                    disabled={savingPauseSeconds}
                    onClick={() => setConfirmingPauseSeconds(true)}
                    type="button"
                  >
                    Save
                  </button>
                ))}
            </label>
            <button
              className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-4 py-3 text-left text-xs font-bold text-[var(--blue-dark)] hover:opacity-80"
              onClick={onOpenAppLimits}
              type="button"
            >
              Edit app limits
            </button>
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
    </section>
  )
}
