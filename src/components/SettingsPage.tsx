'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  getWatcherStatus,
  requestBatteryOptimizationExemption,
  startWatcher,
} from '@/lib/capacitor'
import type { SocialData, SocialUser } from '@/lib/social-types'
import { getItem, setItem } from '@/lib/storage'

const avatarColors: Record<string, string> = {
  violet: 'from-violet-400 to-indigo-600',
  blue: 'from-cyan-400 to-blue-600',
  coral: 'from-orange-300 to-rose-500',
  green: 'from-emerald-300 to-teal-600',
  gold: 'from-amber-300 to-orange-500',
}

const studyLengthPresets = [15, 30, 45, 60, 75, 90, 105, 120]
const pausableApps = ['Instagram', 'TikTok', 'X', 'Discord', 'Reddit', 'Snapchat']
const DEFAULT_PAUSE_SECONDS = 2
const PAUSE_SECONDS_STORAGE_KEY = 'glacier_pause_seconds'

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
          <h3 className="mt-1 font-[Manrope] text-lg font-extrabold">Your focus circle</h3>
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
  dailyStudyHours,
  data,
  onDailyStudyHoursChange,
  onPausedAppsChange,
  onProfileChange,
  onStudyLengthChange,
  pausedApps,
  studyLengthMinutes,
}: {
  dailyStudyHours: number
  data: SocialData
  onDailyStudyHoursChange: (hours: number) => void
  onPausedAppsChange: (apps: Set<string>) => void
  onProfileChange: (updates: Partial<Pick<SocialUser, 'name' | 'username' | 'avatarColor'>>) => void
  onStudyLengthChange: (minutes: number) => void
  pausedApps: Set<string>
  studyLengthMinutes: number
}) {
  const [message, setMessage] = useState('')
  const [pauseSeconds, setPauseSeconds] = useState<number>(DEFAULT_PAUSE_SECONDS)

  const native = Capacitor.isNativePlatform()
  const [watcherRunning, setWatcherRunning] = useState(false)
  const [batteryExempt, setBatteryExempt] = useState<boolean | null>(null)

  useEffect(() => {
    if (!native) return
    let cancelled = false
    const refresh = () => {
      void getWatcherStatus().then((status) => {
        if (cancelled) return
        setWatcherRunning(status.running)
        setBatteryExempt(status.batteryOptimizationExempt)
      })
    }
    refresh()
    // The system battery dialog or settings screen pauses this WebView;
    // re-check when the user comes back so the card reflects their choice.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [native])

  const onStartWatcher = () => {
    void startWatcher().then((started) => {
      if (started) {
        setWatcherRunning(true)
      } else {
        setMessage('Could not start the app watcher.')
      }
    })
  }

  const onRequestBatteryExemption = () => {
    void requestBatteryOptimizationExemption().then((opened) => {
      if (!opened) setMessage('Could not open battery settings on this device.')
    })
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const saved = await getItem(PAUSE_SECONDS_STORAGE_KEY)
      if (cancelled || !saved) return
      const parsed = Number.parseInt(saved, 10)
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 300) {
        setPauseSeconds(parsed)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const updatePauseSeconds = (next: number) => {
    const clamped = Math.max(5, Math.min(300, next))
    setPauseSeconds(clamped)
    void setItem(PAUSE_SECONDS_STORAGE_KEY, String(clamped))
  }

  const studyLengthIndex = Math.max(0, studyLengthPresets.indexOf(studyLengthMinutes))

  return (
    <section className="grid gap-4 pb-4">
      <div className="flex items-end justify-between gap-5 px-1 pb-1 pt-5">
        <div>
          <h2 className="font-[Manrope] text-3xl font-extrabold tracking-[-.04em]">Profile</h2>
        </div>
      </div>

      {message && (
        <p className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-4 py-3 text-xs font-semibold text-[var(--blue-dark)]">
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
                  onChange={(event) => onProfileChange({ name: event.target.value || 'Name' })}
                  value={data.currentUser.name}
                />
              </label>
              <label className="grid gap-1.5 text-[11px] font-bold">
                Username
                <input
                  className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-2.5 text-xs font-normal lowercase outline-none focus:border-cyan-500"
                  maxLength={40}
                  onChange={(event) =>
                    onProfileChange({ username: (event.target.value || 'name').toLowerCase() })
                  }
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
            <div className="mb-4">
              <span className="eyebrow">Study preferences</span>
              <h3 className="mt-1 font-[Manrope] text-base font-extrabold">Focus plan</h3>
            </div>
            <div className="grid gap-3">
              <label className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-2xl border border-[var(--line)] px-4 py-3">
                <span>
                  <strong className="block text-[11px]">Daily Study Hours</strong>
                  <small className="mt-1 block text-[9px] text-[var(--muted)]">
                    Your daily focus target
                  </small>
                </span>
                <span className="flex items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--ice)]">
                  <button
                    aria-label="Decrease Daily Study Hours"
                    className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                    disabled={dailyStudyHours <= 4}
                    onClick={() => onDailyStudyHoursChange(dailyStudyHours - 1)}
                    type="button"
                  >
                    ‹
                  </button>
                  <strong
                    aria-label={`${dailyStudyHours} daily study hours`}
                    className="min-w-7 text-center text-xs"
                  >
                    {dailyStudyHours}
                  </strong>
                  <button
                    aria-label="Increase Daily Study Hours"
                    className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                    disabled={dailyStudyHours >= 16}
                    onClick={() => onDailyStudyHoursChange(dailyStudyHours + 1)}
                    type="button"
                  >
                    ›
                  </button>
                </span>
              </label>
              <label className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-2xl border border-[var(--line)] px-4 py-3">
                <span>
                  <strong className="block text-[11px]">Study Length</strong>
                  <small className="mt-1 block text-[9px] text-[var(--muted)]">
                    Minutes per focus session
                  </small>
                </span>
                <span className="flex items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--ice)]">
                  <button
                    aria-label="Decrease Study Length"
                    className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                    disabled={studyLengthIndex === 0}
                    onClick={() => onStudyLengthChange(studyLengthPresets[studyLengthIndex - 1])}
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
                    aria-label="Increase Study Length"
                    className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                    disabled={studyLengthIndex === studyLengthPresets.length - 1}
                    onClick={() => onStudyLengthChange(studyLengthPresets[studyLengthIndex + 1])}
                    type="button"
                  >
                    ›
                  </button>
                </span>
              </label>
            </div>
          </section>
          <section className="rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
            <div className="mb-4">
              <span className="eyebrow">Focus protection</span>
              <h3 className="mt-1 font-[Manrope] text-base font-extrabold">
                Pause apps during Focus
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {pausableApps.map((app) => {
                const selected = pausedApps.has(app)
                return (
                  <label
                    className={`pause-app-option flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-[10px] font-bold ${selected ? 'selected border-cyan-300 bg-cyan-50 text-cyan-800' : 'border-[var(--line)] bg-[var(--ice)] text-[var(--muted)]'}`}
                    key={app}
                  >
                    <input
                      checked={selected}
                      className="size-3.5 accent-cyan-600"
                      onChange={() =>
                        onPausedAppsChange(
                          new Set(
                            selected
                              ? [...pausedApps].filter((name) => name !== app)
                              : [...pausedApps, app],
                          ),
                        )
                      }
                      type="checkbox"
                    />
                    {app}
                  </label>
                )
              })}
            </div>
          </section>
          <section className="rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <span className="eyebrow">App pauser</span>
                <h3 className="mt-1 font-[Manrope] text-base font-extrabold">Pause screen timer</h3>
              </div>
              <Link
                href="/paused"
                className="rounded-lg border border-[var(--line)] bg-[var(--ice)] px-2.5 py-1.5 text-[10px] font-bold text-[var(--blue-dark)] hover:opacity-80"
              >
                Preview /paused
              </Link>
            </div>
            <label className="grid grid-cols-[1fr_auto] items-center gap-4 rounded-2xl border border-[var(--line)] px-4 py-3">
              <span>
                <strong className="block text-[11px]">Countdown Duration</strong>
                <small className="mt-1 block text-[9px] text-[var(--muted)]">
                  Seconds before YES / NO appears
                </small>
              </span>
              <span className="flex items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--ice)]">
                <button
                  aria-label="Decrease Pause Seconds"
                  className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                  disabled={pauseSeconds <= 5}
                  onClick={() => updatePauseSeconds(pauseSeconds - 5)}
                  type="button"
                >
                  ‹
                </button>
                <strong
                  aria-label={`${pauseSeconds} seconds`}
                  className="min-w-12 text-center text-xs"
                >
                  {pauseSeconds}s
                </strong>
                <button
                  aria-label="Increase Pause Seconds"
                  className="grid size-8 place-items-center text-base font-bold text-[var(--muted)] disabled:opacity-35"
                  disabled={pauseSeconds >= 300}
                  onClick={() => updatePauseSeconds(pauseSeconds + 5)}
                  type="button"
                >
                  ›
                </button>
              </span>
            </label>
          </section>
          {native && (
            <section className="rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
              <div className="mb-4">
                <span className="eyebrow">App pauser</span>
                <h3 className="mt-1 font-[Manrope] text-base font-extrabold">
                  Keep the pauser running
                </h3>
              </div>
              <div className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--line)] px-4 py-3">
                  <span>
                    <strong className="block text-[11px]">App watcher</strong>
                    <small className="mt-1 block text-[9px] leading-4 text-[var(--muted)]">
                      Watches apps opening and shows the pause screen. Restarts itself after a
                      reboot.
                    </small>
                  </span>
                  {watcherRunning ? (
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-[9px] font-extrabold text-emerald-700">
                      Running
                    </span>
                  ) : (
                    <button
                      className="rounded-lg bg-[#173f50] px-2.5 py-1.5 text-[9px] font-bold text-white"
                      onClick={onStartWatcher}
                      type="button"
                    >
                      Start watcher
                    </button>
                  )}
                </div>
                <div className="rounded-2xl border border-[var(--line)] px-4 py-3">
                  <strong className="block text-[11px]">Battery optimization</strong>
                  <small className="mt-1 block text-[9px] leading-4 text-[var(--muted)]">
                    Phones save battery by killing background apps. Exempting Glacier stops the
                    system from killing the watcher.
                  </small>
                  <div className="mt-3">
                    {batteryExempt === null ? (
                      <span className="text-[9px] text-[var(--muted)]">Checking…</span>
                    ) : batteryExempt ? (
                      <span className="block rounded-lg bg-emerald-100 px-2.5 py-1.5 text-[9px] font-extrabold text-emerald-700">
                        Exempt — the system won't kill the watcher
                      </span>
                    ) : (
                      <button
                        className="w-full rounded-xl bg-[#173f50] px-3 py-2 text-[10px] font-bold text-white"
                        onClick={onRequestBatteryExemption}
                        type="button"
                      >
                        Allow background running
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}
          <section className="rounded-[24px] border border-[var(--line)] bg-[var(--card)] p-5">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <span className="eyebrow">Find your people</span>
                <h3 className="mt-1 font-[Manrope] text-base font-extrabold">Add friends</h3>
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
        </div>
      </div>
    </section>
  )
}
