'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { SettingsPage, WeeklyLeaderboard } from './SettingsPage'
import { ColonyViewer } from './ColonyViewer'
import { IcebergFullscreen, MY_PENGUIN_COLLECTION } from './IcebergFullscreen'
import type { CollectionPenguin } from './IcebergFullscreen'
import { NotificationsPopover, type AppNotification } from './NotificationsPopover'
import { ThreeGlacierScene } from './ThreeGlacierScene'
import {
  DEFAULT_CURRENT_USER,
  INITIAL_FOCUS_TASKS,
  STUDY_LENGTH_PRESETS,
  loadLocalUserState,
  saveLocalUserState,
  type FocusTask,
} from '@/lib/local-profile'
import { loadColonyState, saveColonyState } from '@/lib/colony-state'
import type { FriendView, SocialData, SocialUser } from '@/lib/social-types'
import { getItem, setItem } from '@/lib/storage'
import { loadPenguinCollection, savePenguinCollection } from '@/lib/penguins'
import { loadOnboardingAnswers } from '@/lib/onboarding'
import {
  EMPTY_FOCUS_REWARD_PROGRESS,
  MINUTES_PER_FOCUS_REWARD,
  SECONDS_PER_FOCUS_REWARD,
  loadFocusRewardProgress,
  recordFocusWork,
  saveFocusRewardProgress,
  type FocusRewardProgress,
} from '@/lib/focus-rewards'
import {
  MAX_APP_LIMIT_MINUTES,
  MIN_APP_LIMIT_MINUTES,
  clampLimitMinutes,
  loadAppLimits,
  loadFocusPauseApps,
  saveAppLimits,
  saveFocusPauseApps,
  setFocusSessionActive,
  type FocusPauseApps,
} from '@/lib/storage'
import {
  LimitRequestError,
  NETWORK_ERROR_MESSAGE,
  checkLimitRequestStatus,
  checkFocusPauseRequestStatus,
  checkTaskRewardRequestStatus,
  createLimitRequestMessage,
  createFocusPauseRequestMessage,
  formatLimitTarget,
  isWeakenedLimit,
  loadPendingLimitRequests,
  loadPendingFocusPauseRequests,
  loadPendingTaskRewardRequest,
  savePendingLimitRequests,
  savePendingFocusPauseRequests,
  savePendingTaskRewardRequest,
  submitLimitRequest,
  submitFocusPauseRequest,
  type PendingFocusPauseRequest,
  type PendingFocusPauseRequests,
  type PendingLimitRequest,
  type PendingLimitRequests,
  type PendingTaskRewardRequest,
} from '@/lib/app-limit-accountability'
import {
  cancelFocusTimerNotification,
  completeFocusTimerNotification,
  getAppCatalog,
  getUsageData,
  getWhitelist,
  openUsageAccessSettings,
  requestFocusTimerNotificationPermission,
  startFocusTimerNotification,
  updateFocusTimerNotification,
} from '@/lib/capacitor'
import { EMPTY_WHITELIST, isWhitelisted, toWhitelist, type Whitelist } from '@/lib/whitelist'
import {
  buildUsageList,
  colorForPackage,
  formatMinutes,
  markForLabel,
  type CatalogApp,
  type UsageRow,
  type UsageSummary,
  TOP_ROWS,
  buildFocusPauseAppList,
} from '@/lib/usage'
import { Capacitor } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'

type IconName =
  | 'home'
  | 'phone'
  | 'check'
  | 'checkmark'
  | 'timer'
  | 'user'
  | 'gift'
  | 'medal'
  | 'target'
  | 'chart'
  | 'snowflake'
  | 'flame'
  | 'bell'
  | 'chevron'
  | 'lock'
  | 'calendar'
  | 'shield'
  | 'arrow-down'
  | 'plus'
  | 'pause'
  | 'play'
  | 'reset'
  | 'moon'
  | 'sun'
  | 'list'
  | 'save'
  | 'trash'
  | 'pencil'
  | 'x'
  | 'penguin'

function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    home: (
      <>
        <path d="m3 11 9-8 9 8" />
        <path d="M5 10v10h14V10M9 20v-6h6v6" />
      </>
    ),
    phone: (
      <>
        <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
        <path d="M10 18.5h4" />
      </>
    ),
    check: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="m8 12 2.7 2.7L16.5 9" />
      </>
    ),
    checkmark: <path d="m5.5 12.5 4 4L18.5 7.5" />,
    timer: (
      <>
        <circle cx="12" cy="13" r="8.5" />
        <path d="M12 9v5l3 2M9 2h6M12 2v2" />
      </>
    ),
    reset: <path d="M20 11a8 8 0 1 0 1.7 5M20 4v7h-7" />,
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
      </>
    ),
    gift: (
      <>
        <rect x="3" y="9" width="18" height="12" rx="2" />
        <path d="M12 9v12M3 13h18M12 9c-4 0-6-1.2-6-3 0-1.3 1-2 2.2-2C10.5 4 12 9 12 9Zm0 0c4 0 6-1.2 6-3 0-1.3-1-2-2.2-2C13.5 4 12 9 12 9Z" />
      </>
    ),
    medal: (
      <>
        <circle cx="12" cy="10" r="6" />
        <path d="m8 15-1 7 5-3 5 3-1-7M12 7l.8 1.7 1.9.3-1.4 1.3.3 1.9-1.6-.9-1.6.9.3-1.9L9.3 9l1.9-.3Z" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" />
        <path d="m15 9 5-5M17 4h3v3" />
      </>
    ),
    chart: (
      <>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20V7" />
      </>
    ),
    snowflake: (
      <>
        <path d="M12 2v20M4 7l16 10M4 17 20 7M9 4l3 3 3-3M9 20l3-3 3 3" />
      </>
    ),
    flame: (
      <path d="M13.2 2c.5 4-2.7 5.3-1.7 8.5.8-1 1.3-2 1.3-3.2 3.5 2.4 5 5 4 8.4A5.2 5.2 0 0 1 12 20c-3.6 0-6-2.5-5.5-6 .4-2.8 2.2-4.8 4.3-7.2.1 2.1.8 3.2 1.4 3.8C11.8 7.5 14.6 6 13.2 2Z" />
    ),
    bell: (
      <>
        <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" />
      </>
    ),
    chevron: <path d="m9 5 7 7-7 7" />,
    lock: (
      <>
        <rect x="5" y="10" width="14" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M8 3v4M16 3v4M3 10h18M9.5 14.5l1.5 1.5 3.5-4" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 5 6v5c0 4.6 2.7 8.1 7 10 4.3-1.9 7-5.4 7-10V6l-7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    'arrow-down': (
      <>
        <path d="M12 4v15M6 13l6 6 6-6" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    pause: (
      <>
        <path d="M9 5v14M15 5v14" />
      </>
    ),
    play: <path d="m8 5 11 7-11 7V5Z" />,
    moon: <path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z" />,
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" />
      </>
    ),
    list: <path d="M5 6h14M5 12h14M5 18h14" />,
    save: (
      <>
        <path d="M5 3h12l4 4v14H3V3h2Z" />
        <path d="M7 3v6h10V3M7 21v-8h10v8" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6" />
        <path d="M10 10v7M14 10v7" />
      </>
    ),
    pencil: (
      <>
        <path d="m4 16.5-.8 4.3 4.3-.8L20 7.5 16.5 4 4 16.5Z" />
        <path d="m14.5 6 3.5 3.5" />
      </>
    ),
    x: <path d="m6 6 12 12M18 6 6 18" />,
    penguin: (
      <>
        <path d="M12 3c-3.7 0-6 3.6-6 8.4C6 17.1 8.3 21 12 21s6-3.9 6-9.6C18 6.6 15.7 3 12 3Z" />
        <path d="M12 8.5c-2.2 0-3.7 2.8-3.7 6.2 0 2.7 1.5 5.1 3.7 5.1s3.7-2.4 3.7-5.1c0-3.4-1.5-6.2-3.7-6.2Z" />
        <path d="m10.7 8.7 1.3 1 1.3-1M8.5 20.2 6.8 22M15.5 20.2l1.7 1.8" />
      </>
    ),
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

function Penguin() {
  return (
    <div className="penguin-wrap" aria-hidden="true">
      <span className="spark spark-one" />
      <span className="spark spark-two" />
      <div className="penguin">
        <div className="penguin-body">
          <span className="penguin-face" />
          <span className="eye eye-left" />
          <span className="eye eye-right" />
          <span className="beak" />
          <span className="belly" />
          <span className="foot foot-left" />
          <span className="foot foot-right" />
        </div>
        <div className="scarf">
          <span />
        </div>
      </div>
      <div className="ice-platform" />
    </div>
  )
}

const penguinSilhouettePath =
  'M70 8C45 8 31 33 32 65C17 78 8 101 16 115C22 125 32 123 41 115C41 139 47 157 57 168L47 176H67L70 166L74 176H94L84 168C95 156 101 139 100 115C109 123 119 125 125 115C133 101 124 78 108 65C109 33 95 8 70 8Z'

function FocusRewardCard({
  progress,
  persistenceError,
  onRetryReward,
}: {
  progress: FocusRewardProgress
  persistenceError: string | null
  onRetryReward: () => void
}) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const secondsTowardReward = progress.totalSeconds % SECONDS_PER_FOCUS_REWARD
  const minutesTowardReward = Math.floor(secondsTowardReward / 60)
  const minutesUntilReward = Math.ceil((SECONDS_PER_FOCUS_REWARD - secondsTowardReward) / 60)
  const earnedPenguins = Math.floor(progress.totalSeconds / SECONDS_PER_FOCUS_REWARD)
  const totalFocusMinutes = Math.floor(progress.totalSeconds / 60)
  const fillHeight = Math.min(
    180,
    Math.max(0, secondsTowardReward * (180 / SECONDS_PER_FOCUS_REWARD)),
  )

  return (
    <div className="mt-6 border-t border-[var(--line)] pt-6">
      <h4 className="mb-4 font-[Manrope] text-base font-extrabold text-[var(--ink)]">Rewards</h4>
      <div className="grid grid-cols-[96px_1fr] items-center gap-5 rounded-[24px] border border-[var(--line)] bg-[var(--ice)] px-5 py-4 text-[var(--blue-dark)]">
        <svg
          aria-label={`${minutesTowardReward} of ${MINUTES_PER_FOCUS_REWARD} focus minutes toward a penguin`}
          className="h-32 w-24 shrink-0"
          role="img"
          viewBox="0 0 140 180"
        >
          <defs>
            <clipPath id="task-penguin-clip">
              <path d={penguinSilhouettePath} />
            </clipPath>
          </defs>
          <path d={penguinSilhouettePath} fill="var(--ice)" />
          <rect
            className="fill-cyan-500"
            clipPath="url(#task-penguin-clip)"
            height={fillHeight}
            width="140"
            x="0"
            y={180 - fillHeight}
          />
          <path
            d={penguinSilhouettePath}
            fill="none"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="4"
          />
        </svg>
        <div>
          <p className="font-[Manrope] text-base font-extrabold leading-6 text-[var(--ink)]">
            {minutesUntilReward} min
          </p>
          <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
            of work until your next penguin
          </p>
          <button
            className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-extrabold text-[var(--ink)]"
            onClick={() => setDetailsOpen(true)}
            type="button"
          >
            View details
          </button>
        </div>
      </div>
      {persistenceError && (
        <p className="mt-3 text-xs font-semibold text-red-700" role="alert">
          Reward progress could not be saved: {persistenceError}
          <button
            className="ml-2 underline underline-offset-2"
            onClick={onRetryReward}
            type="button"
          >
            Retry
          </button>
        </p>
      )}
      {detailsOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[150] grid place-items-center bg-[#102d3b]/45 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setDetailsOpen(false)
            }}
            role="presentation"
          >
            <section
              aria-labelledby="focus-reward-details-title"
              aria-modal="true"
              className="w-full max-w-md rounded-[28px] border border-white/80 bg-[var(--card)] p-6 text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)]"
              role="dialog"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    className="font-[Manrope] text-xl font-extrabold tracking-[-.03em]"
                    id="focus-reward-details-title"
                  >
                    Focus reward progress
                  </h2>
                  <p className="mt-2 text-sm leading-5 text-[var(--muted)]">
                    Every 60 minutes of focus earns a penguin. Work adds up across sessions.
                  </p>
                </div>
                <button
                  aria-label="Close focus reward details"
                  className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold text-[var(--muted)]"
                  onClick={() => setDetailsOpen(false)}
                  type="button"
                >
                  Close
                </button>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[var(--ice)] p-4">
                  <strong className="block font-[Manrope] text-lg font-extrabold">
                    {totalFocusMinutes}
                  </strong>
                  <span className="text-xs font-semibold text-[var(--muted)]">focus minutes</span>
                </div>
                <div className="rounded-2xl bg-[var(--ice)] p-4">
                  <strong className="block font-[Manrope] text-lg font-extrabold">
                    {earnedPenguins}
                  </strong>
                  <span className="text-xs font-semibold text-[var(--muted)]">penguins earned</span>
                </div>
              </div>
              <h3 className="mt-6 font-[Manrope] text-sm font-extrabold">Past focus sessions</h3>
              {progress.sessions.length === 0 ? (
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Your completed focus time will appear here.
                </p>
              ) : (
                <ul className="mt-3 max-h-60 space-y-2 overflow-y-auto">
                  {[...progress.sessions].reverse().map((session) => (
                    <li
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-3 py-2 text-sm"
                      key={session.id}
                    >
                      <span className="text-[var(--muted)]">
                        {new Date(session.startedAt).toLocaleString()}
                      </span>
                      <strong className="shrink-0">
                        {Math.floor(session.seconds / 60)} min
                        {session.seconds % 60 > 0 ? ` ${session.seconds % 60} sec` : ''}
                      </strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>,
          document.body,
        )}
    </div>
  )
}

const friendAvatarClasses: Record<string, string> = {
  violet: 'from-violet-400 to-indigo-600',
  blue: 'from-cyan-400 to-blue-600',
  coral: 'from-orange-300 to-rose-500',
  green: 'from-emerald-300 to-teal-600',
  gold: 'from-amber-300 to-orange-500',
}

function YoinkFriendPage({
  darkMode,
  friends,
  onBack,
  onYoinkSuccess,
}: {
  darkMode: boolean
  friends: FriendView[]
  onBack: () => void
  onYoinkSuccess: () => void
}) {
  const [step, setStep] = useState<'friends' | 'glacier'>('friends')
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null)
  const selectedFriend = friends.find((friend) => friend.id === selectedFriendId)

  if (step === 'glacier' && selectedFriend) {
    return (
      <ThreeGlacierScene
        darkMode={darkMode}
        friendName={selectedFriend.name}
        fullScreen
        onExit={() => setStep('friends')}
        onYoinkSuccess={onYoinkSuccess}
      />
    )
  }

  return (
    <section className="grid gap-5 pb-28 pt-5">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <button
            className="mb-5 inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-extrabold text-[var(--blue-dark)] transition hover:-translate-y-0.5"
            onClick={() => {
              if (step === 'glacier') {
                setStep('friends')
              } else {
                onBack()
              }
            }}
            type="button"
          >
            <span className="rotate-180">
              <Icon name="chevron" size={14} />
            </span>
            {step === 'glacier' ? 'Back to friends' : 'Back home'}
          </button>
          <span className="eyebrow block">Penguin mischief</span>
          <h2 className="mt-1 font-[Manrope] text-4xl font-extrabold tracking-[-.045em]">
            {step === 'glacier' && selectedFriend
              ? `${selectedFriend.name}’s penguins`
              : 'Yoink a Friend'}
          </h2>
          <p className="mt-2 max-w-xl text-sm text-[var(--muted)]">
            {step === 'glacier'
              ? 'The bird has landed. Explore the glacier and choose your target.'
              : 'test feature - not linked to real users'}
          </p>
        </div>
        <span className="rounded-full bg-[#fff0d8] px-4 py-2 text-xs font-extrabold text-[#9a641b]">
          {step === 'glacier' ? 'Friend glacier' : 'Friends overview'}
        </span>
      </header>

      {step === 'friends' ? (
        <>
          <section className="mx-auto w-full max-w-2xl rounded-[28px] border border-[var(--line)] bg-[var(--card)] p-5 shadow-[0_12px_35px_rgba(34,100,117,.08)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <span className="eyebrow">Your circle</span>
                <h3 className="mt-1 font-[Manrope] text-lg font-extrabold">Friends</h3>
              </div>
              <span className="text-xs font-bold text-[var(--muted)]">
                {friends.length} friends
              </span>
            </div>
            <div className="grid gap-3">
              {friends.map((friend) => {
                const selected = friend.id === selectedFriendId
                const initials = friend.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()

                return (
                  <article
                    className={`overflow-hidden rounded-2xl border transition duration-300 ${
                      selected
                        ? 'border-cyan-400 bg-cyan-50 shadow-[0_8px_20px_rgba(29,138,164,.12)]'
                        : 'border-[var(--line)] bg-[var(--ice)]'
                    }`}
                    key={friend.id}
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2">
                      <button
                        aria-expanded={selected}
                        className="flex min-w-0 items-center gap-3 rounded-xl p-1 text-left"
                        onClick={() => setSelectedFriendId(selected ? null : friend.id)}
                        type="button"
                      >
                        <span
                          className={`grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${friendAvatarClasses[friend.avatarColor] ?? friendAvatarClasses.violet} font-[Manrope] text-xs font-extrabold text-white shadow-sm`}
                        >
                          {initials}
                        </span>
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-sm">{friend.name}</strong>
                          <small className="mt-1 block truncate text-[10px] text-[var(--muted)]">
                            @{friend.username}
                          </small>
                        </span>
                        <span
                          className={`text-[var(--muted)] transition-transform duration-300 ${
                            selected ? 'rotate-90' : ''
                          }`}
                        >
                          <Icon name="chevron" size={14} />
                        </span>
                      </button>
                      <button
                        className="rounded-xl bg-[var(--blue-dark)] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                        onClick={() => {
                          setSelectedFriendId(friend.id)
                          setStep('glacier')
                        }}
                        type="button"
                      >
                        Select
                      </button>
                    </div>

                    <div
                      aria-hidden={!selected}
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                        selected ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div
                          className={`border-t border-cyan-200/70 px-3 pb-3 pt-3 transition-transform duration-300 ease-out ${
                            selected ? 'translate-y-0' : 'translate-y-4'
                          }`}
                        >
                          <dl className="grid grid-cols-3 gap-2">
                            {[
                              ['Rank', `#${friend.rank}`],
                              ['Streak', `${6 + friend.rank * 2} days`],
                              ['Penguins', '8 available'],
                            ].map(([label, value]) => (
                              <div className="rounded-xl bg-white/65 p-2.5" key={label}>
                                <dt className="text-[8px] font-bold uppercase tracking-[.08em] text-[var(--muted)]">
                                  {label}
                                </dt>
                                <dd className="mt-1 font-[Manrope] text-xs font-extrabold">
                                  {value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {[
                              `${friend.leaderboardScore.toLocaleString()} focus points`,
                              `${6 + friend.rank * 2}-day streak`,
                              `Ranked #${friend.rank}`,
                            ].map((achievement) => (
                              <span
                                className="inline-flex items-center gap-1.5 rounded-full bg-white/65 px-2.5 py-1.5 text-[9px] font-bold"
                                key={achievement}
                              >
                                <Icon name="medal" size={12} />
                                {achievement}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        </>
      ) : null}
    </section>
  )
}

const navItems: { label: string; icon: IconName }[] = [
  { label: 'Home', icon: 'home' },
  { label: 'Screen Time', icon: 'phone' },
  { label: 'Tasks', icon: 'check' },
  { label: 'Focus', icon: 'timer' },
  { label: 'Tasks', icon: 'list' },
]

const PENGIES_PAYOUT = 186
const PENGIES_INTERVAL = 2 * 60 * 60 * 1000

const DAILY_LIMIT_MINUTES = 390

type ScheduledFocusTask = FocusTask & { scheduledMinutes: number }

const taskMinutes = (task: FocusTask) => task.estimateMinutes ?? 10
const totalTaskMinutes = (task: FocusTask) => task.spentMinutes + taskMinutes(task)

const dueDatePriority = (dueDate: string, today: Date) => {
  if (!dueDate) return 0
  const due = new Date(`${dueDate}T00:00:00`)
  const daysUntilDue = Math.ceil((due.getTime() - today.getTime()) / 86_400_000)
  if (daysUntilDue <= 0) return 60
  if (daysUntilDue === 1) return 50
  if (daysUntilDue <= 3) return 40
  if (daysUntilDue <= 7) return 25
  return 10
}

const prioritizeFocusTasks = (tasks: FocusTask[]) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  return [...tasks].sort((a, b) => {
    const aPriority = Math.min(taskMinutes(a), 60) + dueDatePriority(a.dueDate, today)
    const bPriority = Math.min(taskMinutes(b), 60) + dueDatePriority(b.dueDate, today)
    return bPriority - aPriority || a.id - b.id
  })
}

const createFocusPlan = (
  tasks: FocusTask[],
  sessionLengthMinutes: number,
): ScheduledFocusTask[] => {
  let minutesRemaining = sessionLengthMinutes

  return tasks.map((task) => {
    const scheduledMinutes = Math.min(taskMinutes(task), Math.max(minutesRemaining, 0))
    minutesRemaining -= scheduledMinutes
    return { ...task, scheduledMinutes }
  })
}

function FocusPage({
  focusTasks,
  completedTasks,
  onCompletedTasksChange,
  focusRewardProgress,
  rewardProgressReady,
  rewardPersistenceError,
  onFocusWorkLogged,
  onRetryReward,
  taskRewardRequest,
  taskRewardProcessingError,
  onRetryTaskRewardStatus,
  nextTaskId,
  onFocusTasksChange,
  onNextTaskIdChange,
  onSessionChange,
  onOpenAppLimits,
  onOpenNotificationSettings,
  onSessionLengthChange,
  sessionActive,
  sessionLengthMinutes,
  isVisible,
}: {
  focusTasks: FocusTask[]
  completedTasks: Set<number>
  onCompletedTasksChange: Dispatch<SetStateAction<Set<number>>>
  focusRewardProgress: FocusRewardProgress
  rewardProgressReady: boolean
  rewardPersistenceError: string | null
  onFocusWorkLogged: (sessionId: string, startedAt: number, seconds: number) => void
  onRetryReward: () => void
  taskRewardRequest: PendingTaskRewardRequest | null
  taskRewardProcessingError: string | null
  onRetryTaskRewardStatus: () => void
  nextTaskId: number
  onFocusTasksChange: Dispatch<SetStateAction<FocusTask[]>>
  onNextTaskIdChange: Dispatch<SetStateAction<number>>
  onSessionChange: (active: boolean) => void
  onOpenAppLimits: () => void
  onOpenNotificationSettings: () => void
  onSessionLengthChange: (minutes: number) => void
  sessionActive: boolean
  sessionLengthMinutes: number
  isVisible: boolean
}) {
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [isRunning, setIsRunning] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)
  const [editingTaskTitle, setEditingTaskTitle] = useState('')
  const [editingTaskEstimate, setEditingTaskEstimate] = useState('')
  const [editingTaskDueDate, setEditingTaskDueDate] = useState('')
  const [taskToRemove, setTaskToRemove] = useState<FocusTask | null>(null)
  const [isSessionActive, setIsSessionActive] = useState(sessionActive)
  const [sessionTasks, setSessionTasks] = useState<ScheduledFocusTask[]>([])
  const [progressedSessionTasks, setProgressedSessionTasks] = useState<Set<number>>(() => new Set())
  const [sessionDurationMinutes, setSessionDurationMinutes] = useState(25)
  const [focusPauseApps, setFocusPauseApps] = useState<FocusPauseApps>({})
  const [focusPauseCatalog, setFocusPauseCatalog] = useState<CatalogApp[]>([])
  const [blockAllAppsInFocusMode, setBlockAllAppsInFocusMode] = useState(false)
  const [focusPauseAppsLoaded, setFocusPauseAppsLoaded] = useState(false)
  const [focusPauseAppsError, setFocusPauseAppsError] = useState<string | null>(null)
  const [focusPausePopupOpen, setFocusPausePopupOpen] = useState(false)
  const [focusNotificationReady, setFocusNotificationReady] = useState(false)
  const [focusNotificationError, setFocusNotificationError] = useState<string | null>(null)
  const sessionId = useRef<string | null>(null)
  const sessionStartedAt = useRef(0)
  const sessionLoggedSeconds = useRef(0)
  const timerAudioContext = useRef<AudioContext | null>(null)
  const remainingMinutes = Math.ceil(Math.max(0, secondsLeft) / 60)
  const completedAllSessionTasks =
    sessionTasks.length > 0 && sessionTasks.every((task) => progressedSessionTasks.has(task.id))
  const sessionLengthIndex = Math.max(0, STUDY_LENGTH_PRESETS.indexOf(sessionLengthMinutes))
  const activeFocusTasks = (isSessionActive ? sessionTasks : focusTasks).filter(
    (task) => !completedTasks.has(task.id),
  )
  const completedFocusTasks = focusTasks.filter((task) => completedTasks.has(task.id))
  const appsPausedDuringFocus = useMemo(
    () => buildFocusPauseAppList(focusPauseApps, focusPauseCatalog, blockAllAppsInFocusMode),
    [blockAllAppsInFocusMode, focusPauseApps, focusPauseCatalog],
  )
  const renderFocusNotificationError = () => {
    if (!focusNotificationError) return null
    const permissionMessage = 'Allow notifications to receive focus timer alerts.'
    const isPermissionMessage = focusNotificationError === permissionMessage
    return (
      <div
        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        role="alert"
      >
        {!isPermissionMessage && <p>{focusNotificationError}</p>}
        <button
          className="mt-1 inline-flex rounded-lg border border-cyan-700 bg-white px-3 py-2 font-extrabold text-cyan-800 underline decoration-cyan-400 underline-offset-2 transition-colors hover:bg-cyan-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
          onClick={onOpenNotificationSettings}
          type="button"
        >
          {isPermissionMessage ? permissionMessage : 'Open notification settings'}
        </button>
      </div>
    )
  }

  useEffect(() => {
    if (!isVisible) {
      setFocusPausePopupOpen(false)
      return
    }

    let cancelled = false
    setFocusPauseAppsLoaded(false)
    setFocusPauseAppsError(null)
    void Promise.all([loadFocusPauseApps(), getAppCatalog(), loadOnboardingAnswers()])
      .then(([apps, catalog, onboardingAnswers]) => {
        if (cancelled) return
        setFocusPauseApps(apps)
        setFocusPauseCatalog(catalog)
        setBlockAllAppsInFocusMode(onboardingAnswers.blockAllAppsInFocusMode)
        setFocusPauseAppsLoaded(true)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setFocusPauseAppsError(
          error instanceof Error ? error.message : 'Focus-paused apps could not be loaded.',
        )
        setFocusPauseAppsLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [isVisible])

  const resetFocusSession = () => {
    const elapsedSeconds = Math.min(
      sessionDurationMinutes * 60,
      Math.max(0, sessionDurationMinutes * 60 - secondsLeft),
    )
    const unloggedSeconds = elapsedSeconds - sessionLoggedSeconds.current
    if (sessionId.current && unloggedSeconds > 0) {
      onFocusWorkLogged(sessionId.current, sessionStartedAt.current, unloggedSeconds)
    }
    sessionId.current = null
    sessionLoggedSeconds.current = 0
    setIsRunning(false)
    setIsSessionActive(false)
    setSecondsLeft(25 * 60)
    setSessionDurationMinutes(25)
    setFocusNotificationReady(false)
    setSessionTasks([])
    setProgressedSessionTasks(new Set())
    onSessionChange(false)
  }

  useEffect(() => {
    if (sessionActive) {
      setIsSessionActive(true)
      setIsRunning(true)
    }
  }, [sessionActive])

  useEffect(() => {
    if (!isSessionActive || !isRunning) return
    const interval = window.setInterval(
      () => setSecondsLeft((value) => Math.max(0, value - 1)),
      1000,
    )
    return () => window.clearInterval(interval)
  }, [isRunning, isSessionActive])

  useEffect(() => {
    if (!isSessionActive) {
      setFocusNotificationReady(false)
      void cancelFocusTimerNotification().catch((error: unknown) => {
        console.error('Could not clear the focus timer notification.', error)
      })
      return
    }

    setFocusNotificationError(null)
    let cancelled = false
    void startFocusTimerNotification(remainingMinutes, sessionDurationMinutes)
      .then(() => {
        if (!cancelled) setFocusNotificationReady(true)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setFocusNotificationError(
          error instanceof Error ? error.message : 'Focus timer notifications are unavailable.',
        )
      })
    return () => {
      cancelled = true
    }
  }, [isSessionActive])

  useEffect(() => {
    if (!isSessionActive || !focusNotificationReady) return
    void updateFocusTimerNotification(remainingMinutes, sessionDurationMinutes).catch(
      (error: unknown) => {
        setFocusNotificationReady(false)
        setFocusNotificationError(
          error instanceof Error ? error.message : 'Focus timer notifications are unavailable.',
        )
      },
    )
  }, [focusNotificationReady, isSessionActive, remainingMinutes, sessionDurationMinutes])

  useEffect(() => {
    if (!isSessionActive || !sessionId.current) return
    const elapsedSeconds = Math.min(
      sessionDurationMinutes * 60,
      Math.max(0, sessionDurationMinutes * 60 - secondsLeft),
    )
    const unloggedSeconds = elapsedSeconds - sessionLoggedSeconds.current
    if (unloggedSeconds >= 60) {
      sessionLoggedSeconds.current = elapsedSeconds
      onFocusWorkLogged(sessionId.current, sessionStartedAt.current, unloggedSeconds)
    }
  }, [isSessionActive, onFocusWorkLogged, secondsLeft, sessionDurationMinutes])

  useEffect(() => {
    if (isSessionActive && (secondsLeft <= 0 || completedAllSessionTasks)) {
      void completeFocusTimerNotification().catch((error: unknown) => {
        setFocusNotificationError(
          error instanceof Error ? error.message : 'The focus completion alert could not be sent.',
        )
      })
      if (!Capacitor.isNativePlatform()) playFocusTimerSound()
      resetFocusSession()
    }
  }, [completedAllSessionTasks, isSessionActive, resetFocusSession, secondsLeft])

  useEffect(
    () => () => {
      void timerAudioContext.current?.close()
    },
    [],
  )

  const playFocusTimerSound = () => {
    if (Capacitor.isNativePlatform() || typeof window === 'undefined') return
    const AudioContextConstructor = window.AudioContext
    if (!AudioContextConstructor) return

    const audioContext =
      timerAudioContext.current ?? (timerAudioContext.current = new AudioContextConstructor())
    const oscillator = audioContext.createOscillator()
    const volume = audioContext.createGain()
    const now = audioContext.currentTime
    oscillator.frequency.value = 880
    volume.gain.setValueAtTime(0.001, now)
    volume.gain.exponentialRampToValueAtTime(0.2, now + 0.03)
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.55)
    oscillator.connect(volume)
    volume.connect(audioContext.destination)
    oscillator.start(now)
    oscillator.stop(now + 0.56)
  }

  const addFocusTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = newTaskTitle.trim()
    if (!title) return
    setEditingTaskId(nextTaskId)
    setEditingTaskTitle(title)
    setEditingTaskEstimate('')
    setEditingTaskDueDate('')
    onFocusTasksChange((tasks) => [
      ...tasks,
      { id: nextTaskId, title, estimateMinutes: null, dueDate: '', spentMinutes: 0 },
    ])
    onNextTaskIdChange((id) => id + 1)
    setNewTaskTitle('')
  }

  const saveFocusTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = editingTaskTitle.trim()
    const estimateMinutes = editingTaskEstimate ? Number(editingTaskEstimate) : null
    if (editingTaskId === null || !title) return
    if (
      estimateMinutes !== null &&
      (!Number.isInteger(estimateMinutes) || estimateMinutes < 1 || estimateMinutes > 999)
    )
      return
    onFocusTasksChange((tasks) =>
      tasks.map((task) =>
        task.id === editingTaskId
          ? { ...task, title, estimateMinutes, dueDate: editingTaskDueDate }
          : task,
      ),
    )
    if (isSessionActive) {
      setSessionTasks((tasks) =>
        tasks.map((task) =>
          task.id === editingTaskId
            ? { ...task, title, estimateMinutes, dueDate: editingTaskDueDate }
            : task,
        ),
      )
    }
    setEditingTaskId(null)
    setEditingTaskTitle('')
    setEditingTaskEstimate('')
    setEditingTaskDueDate('')
  }

  const cancelFocusTaskEdit = () => {
    setEditingTaskId(null)
    setEditingTaskTitle('')
    setEditingTaskEstimate('')
    setEditingTaskDueDate('')
  }

  const startFocusSession = () => {
    const plan = createFocusPlan(
      prioritizeFocusTasks(focusTasks.filter((task) => !completedTasks.has(task.id))),
      Math.min(120, Math.max(15, sessionLengthMinutes)),
    ).filter((task) => task.scheduledMinutes > 0)
    const duration = plan.reduce((total, task) => total + task.scheduledMinutes, 0)

    setSessionTasks(plan)
    setProgressedSessionTasks(new Set())
    setSessionDurationMinutes(duration)
    setSecondsLeft(duration * 60)
    sessionId.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`
    sessionStartedAt.current = Date.now()
    sessionLoggedSeconds.current = 0
    void requestFocusTimerNotificationPermission().catch((error: unknown) => {
      setFocusNotificationError(
        error instanceof Error ? error.message : 'Focus timer notifications are unavailable.',
      )
    })
    if (!Capacitor.isNativePlatform() && typeof window !== 'undefined' && window.AudioContext) {
      const audioContext =
        timerAudioContext.current ?? (timerAudioContext.current = new window.AudioContext())
      void audioContext.resume().catch((error: unknown) => {
        console.error('Could not enable the focus timer sound.', error)
      })
    }
    setIsRunning(true)
    setIsSessionActive(true)
    onSessionChange(true)
  }

  const toggleSessionTask = (task: ScheduledFocusTask) => {
    const isProgressed = progressedSessionTasks.has(task.id)
    setProgressedSessionTasks((current) => {
      const next = new Set(current)
      if (isProgressed) next.delete(task.id)
      else next.add(task.id)
      return next
    })
    onCompletedTasksChange((current) => {
      const next = new Set(current)
      if (isProgressed) next.delete(task.id)
      else next.add(task.id)
      return next
    })
  }

  const toggleFocusTaskCompletion = (task: FocusTask | ScheduledFocusTask) => {
    const scheduledTask = sessionTasks.find((item) => item.id === task.id)
    if (isSessionActive && scheduledTask) {
      toggleSessionTask(scheduledTask)
      return
    }

    onCompletedTasksChange((current) => {
      const next = new Set(current)
      if (next.has(task.id)) next.delete(task.id)
      else next.add(task.id)
      return next
    })
  }

  const renderTaskRow = (task: FocusTask | ScheduledFocusTask) => {
    const isCompleted = completedTasks.has(task.id)
    const scheduledMinutes = 'scheduledMinutes' in task ? task.scheduledMinutes : null
    const taskTimeLabel =
      scheduledMinutes !== null
        ? `${scheduledMinutes} min focus time`
        : task.estimateMinutes && task.estimateMinutes > 0
          ? `${task.estimateMinutes} min`
          : 'No estimate'

    if (editingTaskId === task.id) {
      return (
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
            <button
              aria-label="Save task changes"
              className="task-edit-save"
              disabled={!editingTaskTitle.trim()}
              title="Save changes"
              type="submit"
            >
              <Icon name="save" size={18} />
            </button>
            <button
              aria-label="Cancel editing task"
              className="task-edit-cancel"
              onClick={cancelFocusTaskEdit}
              title="Cancel"
              type="button"
            >
              <Icon name="x" size={18} />
            </button>
          </div>
        </form>
      )
    }

    return (
      <article className={`focus-task-row${isCompleted ? ' completed' : ''}`} key={task.id}>
        <span>{String(task.id).padStart(2, '0')}</span>
        <div className="focus-task-copy">
          <strong>{task.title}</strong>
          <small>
            {taskTimeLabel} · {task.dueDate ? `Due ${task.dueDate}` : 'No due date'}
          </small>
          <span className="task-plan-progress">
            <i
              aria-label={
                isCompleted
                  ? `${task.title} completed`
                  : `${task.spentMinutes} of ${totalTaskMinutes(task)} minutes complete`
              }
              role="progressbar"
              style={
                {
                  '--task-plan-progress': isCompleted
                    ? '100%'
                    : `${(task.spentMinutes / totalTaskMinutes(task)) * 100}%`,
                } as React.CSSProperties
              }
            />
          </span>
        </div>
        <div className="focus-task-actions">
          <button
            aria-label={`Mark ${task.title} as ${isCompleted ? 'not done' : 'done'}`}
            className="task-action-complete"
            onClick={() => toggleFocusTaskCompletion(task)}
            title={isCompleted ? 'Mark as not done' : 'Mark as done'}
            type="button"
          >
            <Icon name="checkmark" size={17} />
          </button>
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
            <Icon name="pencil" size={16} />
          </button>
          <button
            aria-label={`Remove ${task.title}`}
            className="focus-task-remove"
            onClick={() => setTaskToRemove(task)}
            title="Remove task"
            type="button"
          >
            <Icon name="trash" size={16} />
          </button>
        </div>
      </article>
    )
  }

  const removeFocusTask = (task: FocusTask) => {
    onFocusTasksChange((tasks) => tasks.filter((item) => item.id !== task.id))
    onCompletedTasksChange((current) => {
      const next = new Set(current)
      next.delete(task.id)
      return next
    })

    const remainingSessionTasks = sessionTasks.filter((item) => item.id !== task.id)
    if (isSessionActive && remainingSessionTasks.length !== sessionTasks.length) {
      const elapsedSeconds = Math.max(0, sessionDurationMinutes * 60 - secondsLeft)
      const nextDuration = remainingSessionTasks.reduce(
        (total, item) => total + item.scheduledMinutes,
        0,
      )
      setSessionTasks(remainingSessionTasks)
      setSessionDurationMinutes(nextDuration)
      setSecondsLeft(Math.max(0, nextDuration * 60 - elapsedSeconds))
      setProgressedSessionTasks((current) => {
        const next = new Set(current)
        next.delete(task.id)
        return next
      })
    }
  }

  const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
  return (
    <section className="focus-page">
      <div className="focus-heading">
        <h2>Focus</h2>
        {!isSessionActive && (
          <div className="focus-action-row">
            <div
              aria-label="Focus session duration"
              className="focus-duration-control"
              role="group"
            >
              <button
                aria-label="Decrease focus duration"
                disabled={sessionLengthIndex === 0}
                onClick={() => onSessionLengthChange(STUDY_LENGTH_PRESETS[sessionLengthIndex - 1])}
                type="button"
              >
                ‹
              </button>
              <span className="focus-duration-value">{sessionLengthMinutes} min</span>
              <button
                aria-label="Increase focus duration"
                disabled={sessionLengthIndex === STUDY_LENGTH_PRESETS.length - 1}
                onClick={() => onSessionLengthChange(STUDY_LENGTH_PRESETS[sessionLengthIndex + 1])}
                type="button"
              >
                ›
              </button>
            </div>
            <button
              className="start-focus-button focus-page-start"
              disabled={!rewardProgressReady}
              onClick={startFocusSession}
              type="button"
            >
              <Icon name="play" size={19} />
              Start focus
            </button>
          </div>
        )}
      </div>

      <div className={`focus-layout${isSessionActive ? ' session-active' : ' session-ready'}`}>
        {isSessionActive && (
          <div className="flex flex-col gap-[18px]">
            <section className="timer-card session-active">
              <div className="focus-active-session">
                <div className="timer-card-top">
                  <span className="timer-status">
                    <i className={isRunning ? 'live' : ''} />
                    {secondsLeft <= 0 ? 'Focus session complete' : 'Focus session in progress'}
                  </span>
                  <button
                    aria-label="Reset focus session"
                    className="session-reset-button"
                    onClick={resetFocusSession}
                    title="Return to focus setup"
                    type="button"
                  >
                    <Icon name="reset" size={15} />
                  </button>
                </div>
                <p
                  className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2 text-center text-sm font-bold text-cyan-900"
                  role="status"
                  aria-live="polite"
                >
                  {remainingMinutes} minutes remaining / {sessionDurationMinutes} total minutes
                </p>
                {renderFocusNotificationError()}
                <div
                  className="focus-dial"
                  style={
                    {
                      '--timer-progress': `${Math.max(((sessionDurationMinutes * 60 - secondsLeft) / (sessionDurationMinutes * 60)) * 100, 2)}%`,
                    } as React.CSSProperties
                  }
                >
                  <div className="focus-dial-inner">
                    <span>Focus time</span>
                    <strong>{formattedTime}</strong>
                    <small>
                      {sessionTasks.length} planned tasks · {sessionDurationMinutes} min planned
                    </small>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {!isSessionActive && renderFocusNotificationError()}

        <section className="task-manager-card">
          <div className="focus-card-heading">
            <div>
              <h3>Focus tasks</h3>
            </div>
            <span className="selected-count">{activeFocusTasks.length} tasks</span>
          </div>
          <p className="card-description">
            {isSessionActive
              ? `Task time is scheduled in order, up to a ${sessionLengthMinutes}-minute focus session.`
              : 'Set each task time to preview its planned focus progress.'}
          </p>
          {!isSessionActive && (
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
          )}
          <div className="focus-task-list">
            {activeFocusTasks.length === 0 ? (
              <p className="focus-task-empty">
                {focusTasks.length === 0
                  ? 'No tasks yet. Add one above to shape your session.'
                  : 'No active tasks. Add a task or move one back from Completed tasks.'}
              </p>
            ) : (
              activeFocusTasks.map((task) => renderTaskRow(task))
            )}
          </div>
          <section aria-labelledby="completed-focus-tasks-title" className="completed-focus-tasks">
            <div className="focus-card-heading">
              <h3 id="completed-focus-tasks-title">Completed tasks</h3>
              <span className="selected-count">{completedFocusTasks.length} tasks</span>
            </div>
            {completedFocusTasks.length === 0 ? (
              <p className="focus-task-empty">Tasks you mark as done will appear here.</p>
            ) : (
              <div className="focus-task-list">
                {completedFocusTasks.map((task) => renderTaskRow(task))}
              </div>
            )}
          </section>
          <button
            className="mt-5 w-full rounded-[20px] border border-cyan-200 bg-cyan-50 px-5 py-4 text-left text-sm font-extrabold text-cyan-900 shadow-[0_8px_24px_rgba(34,100,117,0.06)] transition-colors hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700"
            onClick={() => setFocusPausePopupOpen(true)}
            type="button"
          >
            {isSessionActive ? 'View paused apps' : 'View apps that will be paused'}
          </button>
          <FocusRewardCard
            progress={focusRewardProgress}
            persistenceError={rewardPersistenceError}
            onRetryReward={onRetryReward}
          />
        </section>
        {(taskRewardRequest || taskRewardProcessingError) && (
          <div
            className="col-span-full rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            role="status"
          >
            {taskRewardRequest
              ? taskRewardRequest.status === 'approved' && taskRewardRequest.rewarded
                ? 'You got a penguin!'
                : taskRewardRequest.status === 'rejected'
                  ? 'Your five-task reward request was rejected.'
                  : taskRewardRequest.status === 'approved'
                    ? 'Your reward was approved and is being saved.'
                    : 'Your five-task reward request is awaiting approval.'
              : 'Task reward status is unavailable.'}
            {taskRewardRequest?.lastStatusError && (
              <span className="ml-2">
                Status check failed: {taskRewardRequest.lastStatusError}.
              </span>
            )}
            {taskRewardProcessingError && <span className="ml-2">{taskRewardProcessingError}</span>}
            {taskRewardRequest?.status === 'pending' && (
              <button
                className="ml-2 underline underline-offset-2"
                onClick={onRetryTaskRewardStatus}
                type="button"
              >
                Check status now
              </button>
            )}
          </div>
        )}
        <p className="col-span-full flex flex-wrap items-center justify-center gap-2 text-center text-[11px] font-semibold text-[var(--muted)]">
          Choose which apps to pause during Focus.
          <button
            className="font-[Manrope] font-extrabold text-cyan-700 underline decoration-cyan-400/60 underline-offset-2"
            onClick={onOpenAppLimits}
            type="button"
          >
            Edit app limits
          </button>
        </p>
      </div>
      {focusPausePopupOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] grid place-items-center bg-[#102d3b]/45 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setFocusPausePopupOpen(false)
            }}
            role="presentation"
          >
            <section
              aria-labelledby="focus-paused-apps-title"
              aria-modal="true"
              className="w-full max-w-sm rounded-[28px] border border-white/80 bg-[var(--card)] p-6 text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)]"
              role="dialog"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    className="font-[Manrope] text-xl font-extrabold tracking-[-.03em]"
                    id="focus-paused-apps-title"
                  >
                    {isSessionActive ? 'Apps paused during Focus' : 'Apps that will be paused'}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {blockAllAppsInFocusMode
                      ? isSessionActive
                        ? 'All apps except whitelisted apps pause while your focus session is active.'
                        : 'All apps except whitelisted apps will pause during a focus session.'
                      : isSessionActive
                        ? 'These apps are set to pause while your focus session is active.'
                        : 'These apps will pause during a focus session.'}
                  </p>
                </div>
                <button
                  aria-label="Close paused apps"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold text-[var(--muted)] transition-colors hover:bg-[var(--ice)]"
                  onClick={() => setFocusPausePopupOpen(false)}
                  type="button"
                >
                  ✕
                </button>
              </div>
              {focusPauseAppsError ? (
                <p className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  Could not load the paused app list: {focusPauseAppsError}
                </p>
              ) : !focusPauseAppsLoaded ? (
                <p className="mt-5 text-sm text-[var(--muted)]">Loading paused apps…</p>
              ) : appsPausedDuringFocus.length === 0 ? (
                <p className="mt-5 rounded-xl bg-[var(--ice)] px-4 py-3 text-sm text-[var(--muted)]">
                  {blockAllAppsInFocusMode
                    ? 'No apps are available to pause.'
                    : 'No apps are currently selected for Focus pausing.'}
                </p>
              ) : (
                <ul className="mt-5 flex max-h-72 flex-col gap-2 overflow-y-auto">
                  {appsPausedDuringFocus.map((app) => (
                    <li
                      className="flex items-center gap-3 rounded-xl bg-[var(--ice)] px-4 py-3 text-sm font-bold"
                      key={app.packageName}
                    >
                      <span
                        aria-hidden="true"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cyan-100 text-xs font-extrabold text-cyan-800"
                      >
                        {markForLabel(app.label)}
                      </span>
                      {app.label}
                    </li>
                  ))}
                </ul>
              )}
              <button
                className="mt-5 w-full rounded-xl bg-cyan-700 px-4 py-3 text-sm font-extrabold text-white transition-colors hover:bg-cyan-800"
                onClick={() => setFocusPausePopupOpen(false)}
                type="button"
              >
                Close
              </button>
            </section>
          </div>,
          document.body,
        )}
      {taskToRemove &&
        createPortal(
          <div
            className="fixed inset-0 z-[140] grid place-items-center bg-[#102d3b]/45 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setTaskToRemove(null)
            }}
            role="presentation"
          >
            <section
              aria-describedby="remove-focus-task-description"
              aria-labelledby="remove-focus-task-title"
              aria-modal="true"
              className="w-full max-w-sm rounded-[28px] border border-white/80 bg-[var(--card)] p-6 text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)]"
              role="dialog"
            >
              <h2
                className="font-[Manrope] text-xl font-extrabold tracking-[-.03em]"
                id="remove-focus-task-title"
              >
                Are you sure?
              </h2>
              <p
                className="mt-2 break-words text-sm text-[var(--muted)]"
                id="remove-focus-task-description"
              >
                Remove “{taskToRemove.title}” from your focus tasks?
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  className="rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold text-[var(--muted)]"
                  onClick={() => setTaskToRemove(null)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-bold text-red-700"
                  onClick={() => {
                    removeFocusTask(taskToRemove)
                    setTaskToRemove(null)
                  }}
                  type="button"
                >
                  Remove task
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </section>
  )
}

// The catalog the limit editor renders comes from native queryIntentActivities
// (getAppCatalog), with an obviously-fake preview fallback off-device — no
// hardcoded app list. Limits start empty ("No limit" for every app); the map
// fills only from explicit edits (decisions 4/8 of the limits plan).

/** Starting point when the user first enables a daily limit for an app. */
const ENABLE_LIMIT_START_MINUTES = 30

function formatLimitDuration(minutes: number | null) {
  if (minutes === null) return 'No limit'
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}

function UsageContent({
  darkMode,
  whitelist,
  openEditorRequest,
  onEditorRequestHandled,
}: {
  darkMode: boolean
  whitelist: Whitelist
  openEditorRequest: number
  onEditorRequestHandled: (request: number) => void
}) {
  const [limitsModalOpen, setLimitsModalOpen] = useState(false)
  const [limitSearchQuery, setLimitSearchQuery] = useState('')
  const [selectedLimitPackage, setSelectedLimitPackage] = useState<string | null>(null)
  const [draftLimit, setDraftLimit] = useState<{
    packageName: string
    minutes: number | null
  } | null>(null)
  const [catalog, setCatalog] = useState<CatalogApp[]>([])
  const [appLimits, setAppLimits] = useState<Record<string, number | null>>({})
  const [pendingLimitRequests, setPendingLimitRequests] = useState<PendingLimitRequests>({})
  const [focusPauseApps, setFocusPauseApps] = useState<Record<string, boolean>>({})
  const [pendingFocusPauseRequests, setPendingFocusPauseRequests] =
    useState<PendingFocusPauseRequests>({})
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const lastManualStatusCheckRef = useRef(0)
  const [capNative, setCapNative] = useState(false)
  const [summary, setSummary] = useState<UsageSummary | null>(null)

  useEffect(() => {
    setCapNative(Capacitor.isNativePlatform())
  }, [])

  // Hydrate the persisted limits and the native app catalog once on mount.
  // The editor starts from what's stored; the catalog is the device's launcher
  // list (decision 13).
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [limits, apps, pendingRequests, pauseApps, pendingPauseRequests] = await Promise.all([
        loadAppLimits(),
        getAppCatalog(),
        loadPendingLimitRequests(),
        loadFocusPauseApps(),
        loadPendingFocusPauseRequests(),
      ])
      if (cancelled) return
      setAppLimits(limits)
      setCatalog(apps)
      setPendingLimitRequests(pendingRequests)
      setFocusPauseApps(pauseApps)
      setPendingFocusPauseRequests(pendingPauseRequests)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (openEditorRequest <= 0) return
    setLimitsModalOpen(true)
    onEditorRequestHandled(openEditorRequest)
  }, [openEditorRequest, onEditorRequestHandled])

  useEffect(() => {
    if (!capNative) return
    let cancelled = false
    const load = async () => {
      try {
        const data = await getUsageData()
        if (!cancelled) setSummary(data)
      } catch {
        if (!cancelled) setSummary({ granted: false, totalMinutes: 0, totalAppCount: 0, apps: [] })
      }
    }
    load()
    const app = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) load()
    })
    return () => {
      cancelled = true
      app?.then((l) => l.remove())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capNative])

  const granted = summary?.granted ?? false
  const hasApps = (summary?.apps.length ?? 0) > 0
  const liveRows: UsageRow[] = summary ? buildUsageList(summary.apps, catalog) : []
  const totalAppCount = summary?.totalAppCount ?? 0
  const displayTotalMinutes = summary?.totalMinutes ?? 0
  const moreCount = Math.max(0, totalAppCount - TOP_ROWS)

  const showToast = (message: string, tone: 'success' | 'error') => {
    setToast({ message, tone })
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    const duration = message.includes('NETWORK_ERROR') ? 10_000 : 4000
    toastTimerRef.current = window.setTimeout(() => setToast(null), duration)
  }

  const updateAppLimit = (packageName: string, nextMinutes: number | null) => {
    if (pendingLimitRequests[packageName]) return
    setDraftLimit({
      packageName,
      minutes: nextMinutes === null ? null : clampLimitMinutes(nextMinutes),
    })
  }

  const applyAppLimit = async (packageName: string, nextMinutes: number | null) => {
    if (pendingLimitRequests[packageName]) return
    const currentMinutes = appLimits[packageName] ?? null
    const next = {
      ...appLimits,
      [packageName]: nextMinutes,
    }
    const target = next[packageName]

    if (!isWeakenedLimit(currentMinutes, target)) {
      setAppLimits(next)
      void saveAppLimits(next)
      return
    }

    let friendControlEnabled: boolean
    try {
      friendControlEnabled = (await loadOnboardingAnswers()).friendControlEnabled
    } catch (error) {
      showToast(
        `Could not check friend-control settings: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
        'error',
      )
      return
    }

    if (!friendControlEnabled) {
      setAppLimits(next)
      void saveAppLimits(next)
      return
    }

    const app = catalog.find((item) => item.packageName === packageName)
    const request: PendingLimitRequest = {
      packageName,
      appName: app?.label ?? packageName,
      currentLimit: currentMinutes,
      targetLimit: target,
      message: createLimitRequestMessage(app?.label ?? packageName, currentMinutes, target),
      submittedAt: Date.now(),
      lastStatusError: null,
      submissionAttempts: 0,
      lastSubmissionError: null,
    }

    setPendingLimitRequests((previous) => {
      const updated = { ...previous, [packageName]: request }
      void savePendingLimitRequests(updated)
      return updated
    })

    void submitLimitRequest(request, (submissionState) => {
      setPendingLimitRequests((previous) => {
        const current = previous[packageName]
        if (!current) return previous
        const updatedRequest = { ...current, ...submissionState }
        const updated = { ...previous, [packageName]: updatedRequest }
        void savePendingLimitRequests(updated)
        return updated
      })
    })
      .then(() => {
        showToast('Request submitted. Pending friend approval.', 'success')
      })
      .catch((error: unknown) => {
        if (error instanceof LimitRequestError) {
          showToast(`${error.code} — ${error.message}`, 'error')
        } else {
          showToast(`NETWORK_ERROR — ${NETWORK_ERROR_MESSAGE}`, 'error')
        }
      })
  }

  const updateFocusPause = async (packageName: string, enabled: boolean) => {
    if (pendingFocusPauseRequests[packageName]) return
    if (enabled) {
      const next = { ...focusPauseApps, [packageName]: true }
      setFocusPauseApps(next)
      void saveFocusPauseApps(next)
      return
    }
    if (!focusPauseApps[packageName]) return

    let friendControlEnabled: boolean
    try {
      friendControlEnabled = (await loadOnboardingAnswers()).friendControlEnabled
    } catch (error) {
      showToast(
        `Could not check friend-control settings: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
        'error',
      )
      return
    }

    if (!friendControlEnabled) {
      const next = { ...focusPauseApps, [packageName]: false }
      setFocusPauseApps(next)
      void saveFocusPauseApps(next)
      return
    }

    const app = catalog.find((item) => item.packageName === packageName)
    const request: PendingFocusPauseRequest = {
      packageName,
      appName: app?.label ?? packageName,
      requestType: 'focus_pause',
      currentPauseEnabled: true,
      targetPauseEnabled: false,
      message: createFocusPauseRequestMessage(app?.label ?? packageName),
      submittedAt: Date.now(),
      lastStatusError: null,
      submissionAttempts: 0,
      lastSubmissionError: null,
    }
    setPendingFocusPauseRequests((previous) => {
      const updated = { ...previous, [packageName]: request }
      void savePendingFocusPauseRequests(updated)
      return updated
    })

    void submitFocusPauseRequest(request, (submissionState) => {
      setPendingFocusPauseRequests((previous) => {
        const current = previous[packageName]
        if (!current) return previous
        const updatedRequest = { ...current, ...submissionState }
        const updated = { ...previous, [packageName]: updatedRequest }
        void savePendingFocusPauseRequests(updated)
        return updated
      })
    })
      .then(() => {
        showToast('Focus-pause disable request submitted. Pending friend approval.', 'success')
      })
      .catch((error: unknown) => {
        if (error instanceof LimitRequestError) {
          showToast(`${error.code} — ${error.message}`, 'error')
        } else {
          showToast(`NETWORK_ERROR — ${NETWORK_ERROR_MESSAGE}`, 'error')
        }
      })
  }

  const commitSelectedLimit = () => {
    if (selectedLimitPackage && draftLimit?.packageName === selectedLimitPackage) {
      applyAppLimit(selectedLimitPackage, draftLimit.minutes)
    }
    setDraftLimit(null)
    setSelectedLimitPackage(null)
  }

  const cancelSelectedLimit = () => {
    setDraftLimit(null)
    setSelectedLimitPackage(null)
  }

  const pollPendingRequests = async (manual = false) => {
    if (manual) {
      const now = Date.now()
      if (now - lastManualStatusCheckRef.current < 1000) return
      lastManualStatusCheckRef.current = now
    }
    if (Object.keys(pendingLimitRequests).length === 0) return

    const entries = await Promise.all(
      Object.values(pendingLimitRequests).map(async (request) => ({
        request,
        result: await checkLimitRequestStatus(request),
      })),
    )
    const nextRequests = { ...pendingLimitRequests }
    let approvedCount = 0
    let rejectedCount = 0

    for (const { request, result } of entries) {
      if (result.status === 'approved') {
        delete nextRequests[request.packageName]
        approvedCount += 1
        setAppLimits((previous) => {
          const updated = { ...previous, [request.packageName]: request.targetLimit }
          void saveAppLimits(updated)
          return updated
        })
      } else if (result.status === 'rejected') {
        delete nextRequests[request.packageName]
        rejectedCount += 1
      } else {
        nextRequests[request.packageName] = {
          ...request,
          lastStatusError: result.errorCode ?? null,
        }
      }
    }

    if (JSON.stringify(nextRequests) !== JSON.stringify(pendingLimitRequests)) {
      setPendingLimitRequests(nextRequests)
      void savePendingLimitRequests(nextRequests)
    }
    if (approvedCount > 0) showToast('Limit approved and applied.', 'success')
    if (rejectedCount > 0) showToast('Limit change rejected. The old limit remains.', 'error')
  }

  const pollPendingFocusPauseRequests = async (manual = false) => {
    if (manual) {
      const now = Date.now()
      if (now - lastManualStatusCheckRef.current < 1000) return
      lastManualStatusCheckRef.current = now
    }
    if (Object.keys(pendingFocusPauseRequests).length === 0) return

    const entries = await Promise.all(
      Object.values(pendingFocusPauseRequests).map(async (request) => ({
        request,
        result: await checkFocusPauseRequestStatus(request),
      })),
    )
    const nextRequests = { ...pendingFocusPauseRequests }
    let approvedCount = 0
    let rejectedCount = 0

    for (const { request, result } of entries) {
      if (result.status === 'approved') {
        delete nextRequests[request.packageName]
        approvedCount += 1
        setFocusPauseApps((previous) => {
          const updated = { ...previous, [request.packageName]: false }
          void saveFocusPauseApps(updated)
          return updated
        })
      } else if (result.status === 'rejected') {
        delete nextRequests[request.packageName]
        rejectedCount += 1
      } else {
        nextRequests[request.packageName] = {
          ...request,
          lastStatusError: result.errorCode ?? null,
        }
      }
    }

    if (JSON.stringify(nextRequests) !== JSON.stringify(pendingFocusPauseRequests)) {
      setPendingFocusPauseRequests(nextRequests)
      void savePendingFocusPauseRequests(nextRequests)
    }
    if (approvedCount > 0) showToast('Focus-pause disable approved and applied.', 'success')
    if (rejectedCount > 0) {
      showToast('Focus-pause disable rejected. Pausing remains ON.', 'error')
    }
  }

  useEffect(() => {
    if (Object.keys(pendingLimitRequests).length === 0) return
    void pollPendingRequests()
    const interval = window.setInterval(() => void pollPendingRequests(), 15000)
    return () => window.clearInterval(interval)
  }, [pendingLimitRequests])

  useEffect(() => {
    if (Object.keys(pendingFocusPauseRequests).length === 0) return
    void pollPendingFocusPauseRequests()
    const interval = window.setInterval(() => void pollPendingFocusPauseRequests(), 15000)
    return () => window.clearInterval(interval)
  }, [pendingFocusPauseRequests])

  useEffect(() => {
    const app = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void pollPendingRequests()
        void pollPendingFocusPauseRequests()
      }
    })
    return () => {
      app?.then((listener) => listener.remove())
    }
  }, [pendingLimitRequests])

  const closeLimitsModal = () => {
    setLimitsModalOpen(false)
    setDraftLimit(null)
    setSelectedLimitPackage(null)
  }

  useEffect(() => {
    if (!limitsModalOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLimitsModal()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [limitsModalOpen])

  const normalizedSearch = limitSearchQuery.trim().toLowerCase()
  const sortedCatalog = useMemo(
    () => [...catalog].sort((a, b) => a.label.localeCompare(b.label)),
    [catalog],
  )
  const filteredApps = normalizedSearch
    ? sortedCatalog.filter((app) => app.label.toLowerCase().includes(normalizedSearch))
    : sortedCatalog
  const selectedLimitApp = selectedLimitPackage
    ? (sortedCatalog.find((app) => app.packageName === selectedLimitPackage) ?? null)
    : null

  return (
    <section className="home-usage">
      <div className="usage-summary">
        <div className="usage-total">
          <span className="summary-label">Total screen time</span>
          <strong>{formatMinutes(displayTotalMinutes)}</strong>
        </div>
        <div className="daily-goal">
          <div>
            <span className="summary-label">Daily limit</span>
            <strong>6h 30m</strong>
            <small>
              {formatMinutes(Math.max(0, DAILY_LIMIT_MINUTES - displayTotalMinutes))} remaining
            </small>
          </div>
        </div>
        <div className="usage-bars-wrap">
          <div className="usage-bars" aria-label="Hourly usage chart">
            {[18, 35, 28, 55, 42, 72, 94, 68, 48, 24, 15, 9].map((height, index) => (
              <span
                key={index}
                style={{ height: `${height}%` }}
                className={index === 6 ? 'peak' : ''}
              />
            ))}
            <div className="chart-times">
              <span>6am</span>
              <span>12pm</span>
              <span>6pm</span>
            </div>
          </div>
          <span className="usage-bars-note">Sample data — hourly breakdown</span>
        </div>
        <div className="col-span-full flex justify-end pt-1">
          <button
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/15 px-3 py-1.5 font-[Manrope] text-[11px] font-bold text-white backdrop-blur-sm transition hover:bg-white/25"
            onClick={() => setLimitsModalOpen(true)}
            type="button"
          >
            Edit app limits
          </button>
        </div>
      </div>

      <section className="app-breakdown" id="usage-and-limits">
        <div className="breakdown-heading">
          <div>
            <span className="eyebrow">Usage &amp; daily limits</span>
            <h3>Your apps</h3>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <span className="whitespace-nowrap text-right text-[10px] text-[var(--muted)]">
              Today · {totalAppCount} apps
            </span>
            <button
              className="rounded-lg border border-[var(--line)] bg-[var(--ice)] px-3 py-1.5 font-[Manrope] text-[10px] font-bold text-[var(--blue-dark)] transition hover:border-cyan-400"
              onClick={() => setLimitsModalOpen(true)}
              type="button"
            >
              Edit limits
            </button>
          </div>
        </div>

        {!capNative ? (
          <div className="usage-list">
            <div className="usage-entry">
              <div className="usage-row usage-row-compact">
                <span className="app-details">
                  <span className="app-title-line">
                    <strong>No app usage today</strong>
                  </span>
                </span>
              </div>
            </div>
          </div>
        ) : !granted ? (
          <div className="usage-list">
            <div className="usage-entry">
              <div className="usage-row usage-row-compact">
                <span className="app-details">
                  <span className="app-title-line">
                    <strong>Usage access not granted</strong>
                  </span>
                  <span className="usage-meta">
                    <small>Enable usage access to see your screen time</small>
                  </span>
                </span>
              </div>
            </div>
            <div className="usage-entry">
              <button
                className="usage-row usage-row-compact"
                type="button"
                onClick={() => {
                  openUsageAccessSettings().catch(() => {})
                }}
              >
                <span className="app-details">
                  <span className="app-title-line">
                    <strong>Enable usage access</strong>
                  </span>
                </span>
                <span className="usage-chevron">
                  <Icon name="chevron" size={17} />
                </span>
              </button>
            </div>
          </div>
        ) : !hasApps ? (
          <div className="usage-list">
            <div className="usage-entry">
              <div className="usage-row usage-row-compact">
                <span className="app-details">
                  <span className="app-title-line">
                    <strong>No app usage today</strong>
                  </span>
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="usage-list">
              {liveRows.map((app, index) => {
                const protectedApp = isWhitelisted(app.packageName, whitelist)
                const limit = appLimits[app.packageName] ?? null
                const percentage = limit === null ? 0 : Math.round((app.minutes / limit) * 100)
                const exceeded = limit !== null && percentage > 100
                const chartTodayValue =
                  limit === null ? Math.min(Math.round((app.minutes / 120) * 100), 100) : percentage

                return (
                  <div className="usage-entry" key={app.packageName}>
                    <button
                      className={`usage-row ${exceeded ? 'limit-exceeded' : ''}`}
                      type="button"
                    >
                      <span className="usage-rank">{index + 1}</span>
                      <span className="app-icon" style={{ background: app.color }}>
                        {app.mark}
                      </span>
                      <span className="app-details">
                        <span className="app-title-line">
                          <strong>{app.name}</strong>
                          <span className="usage-percentage">
                            {limit === null ? 'No limit' : `${percentage}% used`}
                          </span>
                        </span>
                        <span className="usage-meta">
                          <small>
                            {app.time} used · {limit === null ? 'No limit' : `${limit}m limit`}
                          </small>
                          {exceeded && <span className="warning-label">Limit exceeded</span>}
                          {protectedApp && (
                            <span className="protected-label">
                              <Icon name="shield" size={9} /> Protected
                            </span>
                          )}
                        </span>
                        <span className="app-track">
                          <span
                            style={{
                              width: limit === null ? '0%' : `${Math.min(percentage, 100)}%`,
                              background: exceeded ? '#e45d5d' : app.color,
                            }}
                          />
                        </span>
                      </span>
                      <span className="usage-chevron">
                        <Icon name="chevron" size={17} />
                      </span>
                    </button>
                  </div>
                )
              })}
            </div>
            {moreCount > 0 && (
              <div className="text-center text-[10px] text-[var(--muted)] py-2">
                + {moreCount} more apps not shown · click edit limits to see all apps
              </div>
            )}
          </>
        )}
      </section>

      {limitsModalOpen &&
        createPortal(
          <div
            className={`fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-[#102d3b]/40 p-4 backdrop-blur-sm sm:p-5 ${darkMode ? 'dark-mode' : ''}`}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeLimitsModal()
            }}
            role="presentation"
          >
            <section
              aria-labelledby="edit-limits-title"
              aria-modal="true"
              className={`flex max-h-[calc(100dvh-2rem)] min-h-0 w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-[30px] border ${darkMode ? 'border-[var(--line)]' : 'border-white/80'} bg-[var(--card)] text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)]`}
              role="dialog"
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-5 sm:gap-4 sm:px-6">
                <div className="min-w-0">
                  <span className="eyebrow">Daily app limits</span>
                  <h2
                    className="mt-1 break-words font-[Manrope] text-2xl font-extrabold tracking-[-.03em]"
                    id="edit-limits-title"
                  >
                    {selectedLimitApp ? selectedLimitApp.label : 'Edit app limits'}
                  </h2>
                  <p className="mt-1 break-words text-xs text-[var(--muted)]">
                    {selectedLimitApp
                      ? 'Adjust this app’s daily limit, then confirm below. If friend control is enabled, raising or removing it requires friend approval.'
                      : 'Search and pick an app to edit its daily limit.'}
                  </p>
                </div>
                <button
                  aria-label="Close edit app limits"
                  className="grid size-10 shrink-0 place-items-center rounded-2xl border border-[var(--line)] bg-[var(--ice)] text-lg text-[var(--muted)] transition hover:text-[var(--ink)]"
                  onClick={closeLimitsModal}
                  type="button"
                >
                  ×
                </button>
              </div>

              {selectedLimitApp ? (
                (() => {
                  const limit =
                    draftLimit?.packageName === selectedLimitApp.packageName
                      ? draftLimit.minutes
                      : (appLimits[selectedLimitApp.packageName] ?? null)
                  const isLimited = limit !== null
                  const pending = pendingLimitRequests[selectedLimitApp.packageName] ?? null
                  return (
                    <div className="grid min-h-0 min-w-0 flex-1 gap-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
                      <button
                        className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-1.5 font-[Manrope] text-[11px] font-bold text-[var(--blue-dark)] transition hover:border-cyan-400"
                        onClick={cancelSelectedLimit}
                        type="button"
                      >
                        ← Cancel and return
                      </button>

                      <div className="flex min-w-0 flex-wrap items-center gap-3.5 rounded-2xl border border-[var(--line)] bg-[var(--ice)] p-3.5 sm:p-4">
                        <span
                          className="grid size-12 shrink-0 place-items-center rounded-2xl font-[Manrope] text-sm font-extrabold text-white"
                          style={{ background: colorForPackage(selectedLimitApp.packageName) }}
                        >
                          {markForLabel(selectedLimitApp.label)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <strong className="block truncate font-[Manrope] text-base font-extrabold">
                            {selectedLimitApp.label}
                          </strong>
                          <span className="block break-all text-xs text-[var(--muted)]">
                            <code className="break-all">{selectedLimitApp.packageName}</code>
                          </span>
                        </div>
                        {pending ? (
                          <div className="grid w-full min-w-0 gap-3 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-4 text-[var(--ink)]">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <span className="font-[Manrope] text-sm font-extrabold">
                                  Waiting for friend approval
                                </span>
                                <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                                  Current: {formatLimitTarget(pending.currentLimit)} · Requested:{' '}
                                  {formatLimitTarget(pending.targetLimit)}
                                </p>
                              </div>
                              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white/70 px-2.5 py-1 text-[10px] font-extrabold text-amber-800">
                                <Icon name="lock" size={12} /> Locked
                              </span>
                            </div>
                            {pending.lastStatusError && (
                              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
                                Status check failed: {pending.lastStatusError}
                                {pending.lastStatusError === 'NETWORK_ERROR' &&
                                  ` — ${NETWORK_ERROR_MESSAGE}`}
                              </p>
                            )}
                            <button
                              className="w-fit rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 font-[Manrope] text-[11px] font-bold text-[var(--blue-dark)] transition hover:border-cyan-400"
                              onClick={() => void pollPendingRequests(true)}
                              type="button"
                            >
                              Retry status check
                            </button>
                          </div>
                        ) : isWhitelisted(selectedLimitApp.packageName, whitelist) ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/70 bg-[var(--ice)] px-2.5 py-1 font-[Manrope] text-xs font-extrabold text-[var(--blue-dark)]">
                            <Icon name="shield" size={13} />
                            Protected
                          </span>
                        ) : (
                          <div className="text-right">
                            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                              Daily limit
                            </span>
                            <strong
                              className={`font-[Manrope] text-xl font-extrabold ${
                                isLimited ? 'text-[var(--blue-dark)]' : 'text-[var(--muted)]'
                              }`}
                            >
                              {formatLimitDuration(limit)}
                            </strong>
                          </div>
                        )}
                      </div>

                      {isWhitelisted(selectedLimitApp.packageName, whitelist) ? (
                        <div className="grid min-w-0 gap-2 rounded-2xl border border-dashed border-cyan-400/70 bg-[var(--ice)] px-4 py-6 text-center">
                          <span className="mx-auto grid size-12 shrink-0 place-items-center rounded-2xl bg-cyan-500/15 text-[var(--blue-dark)]">
                            <Icon name="shield" size={24} />
                          </span>
                          <p className="font-[Manrope] text-base font-extrabold text-[var(--ink)]">
                            Protected by Glacier
                          </p>
                          <p className="mx-auto max-w-sm break-all text-xs font-medium leading-5 text-[var(--muted)]">
                            {selectedLimitApp.label} (<code>{selectedLimitApp.packageName}</code>)
                            is on Glacier’s never-pause whitelist, so the watcher skips it. No daily
                            limit or pause can apply to it.
                          </p>
                        </div>
                      ) : (
                        <>
                          {isWhitelisted(selectedLimitApp.packageName, whitelist) ? (
                            <div className="grid min-w-0 gap-2 rounded-2xl border border-dashed border-cyan-400/70 bg-[var(--ice)] px-4 py-4">
                              <div className="flex items-center gap-2">
                                <input checked={false} disabled type="checkbox" />
                                <strong className="text-xs">Pause this app in focus mode?</strong>
                              </div>
                              <p className="text-xs leading-5 text-[var(--muted)]">
                                Protected by Glacier’s never-pause whitelist. Focus pausing is
                                unavailable.
                              </p>
                            </div>
                          ) : (
                            (() => {
                              const focusPending =
                                pendingFocusPauseRequests[selectedLimitApp.packageName] ?? null
                              const focusEnabled =
                                focusPauseApps[selectedLimitApp.packageName] === true
                              return (
                                <div className="grid min-w-0 gap-2 rounded-2xl border border-[var(--line)] bg-[var(--ice)] px-4 py-4">
                                  <label
                                    className={`flex items-center gap-2.5 ${focusPending ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                                  >
                                    <input
                                      aria-label={`Pause ${selectedLimitApp.label} in focus mode`}
                                      checked={focusEnabled}
                                      disabled={Boolean(focusPending)}
                                      onChange={(event) =>
                                        void updateFocusPause(
                                          selectedLimitApp.packageName,
                                          event.target.checked,
                                        )
                                      }
                                      type="checkbox"
                                    />
                                    <strong className="text-xs">
                                      Pause this app in focus mode?
                                    </strong>
                                  </label>
                                  {focusPending && (
                                    <div className="grid gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-3 text-[11px]">
                                      <span className="font-extrabold text-amber-800">
                                        Waiting for friend approval to disable
                                      </span>
                                      {focusPending.lastStatusError && (
                                        <p className="text-red-700">
                                          Status check failed: {focusPending.lastStatusError}
                                          {focusPending.lastStatusError === 'NETWORK_ERROR' &&
                                            ` — ${NETWORK_ERROR_MESSAGE}`}
                                        </p>
                                      )}
                                      <button
                                        className="w-fit rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-bold text-amber-900"
                                        onClick={() => void pollPendingFocusPauseRequests(true)}
                                        type="button"
                                      >
                                        Retry status check
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )
                            })()
                          )}
                          <div className="grid min-w-0 grid-cols-2 gap-2 rounded-2xl border border-[var(--line)] bg-[var(--ice)] p-1.5">
                            <button
                              aria-pressed={isLimited}
                              className={`rounded-xl py-2 font-[Manrope] text-xs font-bold transition ${
                                isLimited
                                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
                              }`}
                              onClick={() => {
                                if (!isLimited) {
                                  updateAppLimit(
                                    selectedLimitApp.packageName,
                                    ENABLE_LIMIT_START_MINUTES,
                                  )
                                }
                              }}
                              type="button"
                            >
                              Daily limit
                            </button>
                            <button
                              aria-pressed={!isLimited}
                              className={`rounded-xl py-2 font-[Manrope] text-xs font-bold transition ${
                                !isLimited
                                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
                              }`}
                              onClick={() => updateAppLimit(selectedLimitApp.packageName, null)}
                              type="button"
                            >
                              No limit
                            </button>
                          </div>

                          {isLimited && (
                            <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950">
                              If friend control is enabled, raising or removing this limit later
                              requires friend approval.
                            </p>
                          )}

                          {isLimited ? (
                            <div className="grid min-w-0 gap-3 rounded-2xl border border-[var(--line)] bg-[var(--ice)] p-3 sm:p-4">
                              <div className="flex items-center gap-2.5">
                                <button
                                  aria-label={`Decrease ${selectedLimitApp.label} daily limit by 15 minutes`}
                                  className="grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-[var(--card)] font-[Manrope] text-sm font-extrabold text-[var(--ink)] transition hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                                  disabled={limit <= MIN_APP_LIMIT_MINUTES}
                                  onClick={() =>
                                    updateAppLimit(selectedLimitApp.packageName, limit - 15)
                                  }
                                  type="button"
                                >
                                  −
                                </button>
                                <input
                                  aria-label={`${selectedLimitApp.label} daily limit slider`}
                                  className="h-2 min-w-0 flex-1 cursor-pointer accent-cyan-600"
                                  max={MAX_APP_LIMIT_MINUTES}
                                  min={MIN_APP_LIMIT_MINUTES}
                                  onChange={(event) =>
                                    updateAppLimit(
                                      selectedLimitApp.packageName,
                                      Number(event.target.value),
                                    )
                                  }
                                  step={5}
                                  type="range"
                                  value={limit}
                                />
                                <button
                                  aria-label={`Increase ${selectedLimitApp.label} daily limit by 15 minutes`}
                                  className="grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-[var(--card)] font-[Manrope] text-sm font-extrabold text-[var(--ink)] transition hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                                  disabled={limit >= MAX_APP_LIMIT_MINUTES}
                                  onClick={() =>
                                    updateAppLimit(selectedLimitApp.packageName, limit + 15)
                                  }
                                  type="button"
                                >
                                  +
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="min-w-0 text-[11px] font-medium text-[var(--muted)]">
                                  Range: {MIN_APP_LIMIT_MINUTES}m –{' '}
                                  {formatLimitDuration(MAX_APP_LIMIT_MINUTES)}
                                </span>
                                <label className="flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-xs font-bold text-[var(--ink)]">
                                  <input
                                    aria-label={`${selectedLimitApp.label} daily limit in minutes`}
                                    className="w-12 bg-transparent text-right font-[Manrope] text-sm font-extrabold outline-none"
                                    inputMode="numeric"
                                    max={MAX_APP_LIMIT_MINUTES}
                                    min={MIN_APP_LIMIT_MINUTES}
                                    onChange={(event) => {
                                      const parsed = Number.parseInt(event.target.value, 10)
                                      if (!Number.isNaN(parsed)) {
                                        updateAppLimit(selectedLimitApp.packageName, parsed)
                                      }
                                    }}
                                    type="number"
                                    value={limit}
                                  />
                                  <span className="text-[11px] font-semibold text-[var(--muted)]">
                                    min
                                  </span>
                                </label>
                              </div>
                            </div>
                          ) : (
                            <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--ice)] px-4 py-5 text-center">
                              <p className="text-xs font-semibold text-[var(--muted)]">
                                {selectedLimitApp.label} has no daily limit right now.
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )
                })()
              ) : (
                <>
                  <div className="shrink-0 border-b border-[var(--line)] px-4 py-3.5 sm:px-6">
                    <div className="flex items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--ice)] px-3.5 py-2.5 focus-within:border-cyan-500">
                      <input
                        aria-label="Search installed apps"
                        autoFocus
                        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[var(--ink)] placeholder:text-[var(--muted)] outline-none"
                        onChange={(event) => setLimitSearchQuery(event.target.value)}
                        placeholder="Search apps..."
                        type="search"
                        value={limitSearchQuery}
                      />
                      {limitSearchQuery && (
                        <button
                          aria-label="Clear search"
                          className="rounded-lg px-2 py-0.5 text-[11px] font-bold text-[var(--muted)] transition hover:text-[var(--ink)]"
                          onClick={() => setLimitSearchQuery('')}
                          type="button"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <p className="mt-2 text-[10px] font-semibold text-[var(--muted)]">
                      Showing {filteredApps.length} of {catalog.length} apps · Tap an app to edit or
                      view
                    </p>
                  </div>

                  <div className="grid min-h-0 min-w-0 flex-1 gap-2 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
                    {filteredApps.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--ice)] px-4 py-8 text-center">
                        <p className="text-xs font-semibold text-[var(--muted)]">
                          No apps match &ldquo;{limitSearchQuery.trim()}&rdquo;.
                        </p>
                        <button
                          className="mt-2.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 font-[Manrope] text-[11px] font-bold text-[var(--blue-dark)] transition hover:border-cyan-400"
                          onClick={() => setLimitSearchQuery('')}
                          type="button"
                        >
                          Show all {catalog.length} apps
                        </button>
                      </div>
                    ) : (
                      filteredApps.map((app) => {
                        const limit = appLimits[app.packageName] ?? null
                        const pending = pendingLimitRequests[app.packageName] ?? null
                        return (
                          <button
                            className="flex w-full min-w-0 items-center gap-2.5 rounded-2xl border border-[var(--line)] bg-[var(--ice)] px-3 py-2.5 text-left transition hover:-translate-y-0.5 hover:border-cyan-400 sm:gap-3 sm:px-3.5"
                            key={app.packageName}
                            onClick={() => {
                              setSelectedLimitPackage(app.packageName)
                              setDraftLimit({
                                packageName: app.packageName,
                                minutes: appLimits[app.packageName] ?? null,
                              })
                            }}
                            type="button"
                          >
                            <span
                              className="grid size-9 shrink-0 place-items-center rounded-xl font-[Manrope] text-xs font-extrabold text-white"
                              style={{ background: colorForPackage(app.packageName) }}
                            >
                              {markForLabel(app.label)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <strong className="block truncate text-xs font-bold">
                                {app.label}
                              </strong>
                              <span className="text-[10px] text-[var(--muted)]">
                                {formatMinutes(app.todayMinutes)} today
                              </span>
                            </div>
                            {isWhitelisted(app.packageName, whitelist) ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/70 bg-[var(--ice)] px-2.5 py-1 font-[Manrope] text-[11px] font-extrabold text-[var(--blue-dark)]">
                                <Icon name="shield" size={12} />
                                Protected
                              </span>
                            ) : pending ? (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-[Manrope] text-[11px] font-extrabold text-amber-800">
                                <Icon name="lock" size={12} />
                                Pending
                              </span>
                            ) : (
                              <span
                                className={`rounded-lg bg-[var(--card)] px-2.5 py-1 font-[Manrope] text-[11px] font-extrabold ${
                                  limit === null ? 'text-[var(--muted)]' : 'text-[var(--blue-dark)]'
                                }`}
                              >
                                {formatLimitDuration(limit)}
                              </span>
                            )}
                            <span className="text-[var(--muted)]">
                              <Icon name="chevron" size={16} />
                            </span>
                          </button>
                        )
                      })
                    )}
                  </div>
                </>
              )}

              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-4 sm:px-6">
                {selectedLimitApp && isWhitelisted(selectedLimitApp.packageName, whitelist) && (
                  <span />
                )}
                <button
                  className="rounded-xl bg-[#113f51] px-4 py-2 font-[Manrope] text-xs font-bold text-white transition hover:opacity-90 ml-auto"
                  onClick={selectedLimitApp ? commitSelectedLimit : closeLimitsModal}
                  type="button"
                >
                  {selectedLimitApp &&
                  draftLimit?.packageName === selectedLimitApp.packageName &&
                  (appLimits[selectedLimitApp.packageName] ?? null) === null &&
                  draftLimit.minutes !== null
                    ? 'Are you sure? Set this limit'
                    : 'Done'}
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
      {toast &&
        createPortal(
          <div
            className={`limit-request-toast ${toast.tone === 'error' ? 'limit-request-toast-error' : ''}`}
            role="status"
          >
            {toast.message}
          </div>,
          document.body,
        )}
    </section>
  )
}

function ImageVerificationPopup({
  darkMode,
  stage,
  onClose,
  onChecked,
  onResolve,
}: {
  darkMode: boolean
  stage: 'request' | 'decision'
  onClose: () => void
  onChecked: () => void
  onResolve: (result: 'verified' | 'incorrect') => void
}) {
  return createPortal(
    <div
      className={`fixed inset-0 z-[120] grid place-items-center bg-[#102d3b]/45 p-4 backdrop-blur-md sm:p-6 ${
        darkMode ? 'dark-mode' : ''
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      role="presentation"
    >
      <section
        aria-labelledby="image-verification-title"
        aria-modal="true"
        className="relative w-full max-w-[460px] overflow-hidden rounded-[32px] border border-white/80 bg-[var(--card)] text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.3)]"
        role="dialog"
      >
        <div className="h-2 bg-gradient-to-r from-[#50c5df] via-[#2aa6c7] to-[#167d9d]" />
        <button
          aria-label="Close image verification request"
          className="absolute right-5 top-6 grid size-9 place-items-center rounded-2xl border border-[var(--line)] bg-[var(--ice)] text-lg text-[var(--muted)] transition hover:text-[var(--ink)]"
          onClick={onClose}
          type="button"
        >
          ×
        </button>

        <div className="px-6 pb-7 pt-8 sm:px-8 sm:pb-8">
          <div className="mb-6 flex items-center gap-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-[20px] bg-[var(--ice)] text-[var(--blue-dark)] shadow-inner shadow-cyan-100">
              <Icon name="shield" size={28} />
            </div>
            <div>
              <span className="font-[Manrope] text-[11px] font-extrabold uppercase tracking-[.16em] text-[var(--blue-dark)]">
                Friend verification
              </span>
              <p className="mt-1 text-xs font-semibold text-[var(--muted)]">
                Shared by Maya Chen · Instagram
              </p>
            </div>
          </div>

          <h2
            className="max-w-[360px] font-[Manrope] text-[25px] font-extrabold leading-[1.18] tracking-[-.035em] sm:text-[28px]"
            id="image-verification-title"
          >
            Your Friend has shared an Image for verification, could you validate?
          </h2>

          {stage === 'request' ? (
            <>
              <p className="mt-4 text-sm leading-6 text-[var(--muted)]">
                Open the app where the image was shared, review it carefully, then come back to
                Glacier with your answer.
              </p>
              <div className="mt-7 rounded-2xl border border-[var(--line)] bg-[var(--ice)] p-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br from-[#7656ef] via-[#dc3c8d] to-[#f39a3c] font-[Manrope] text-sm font-extrabold text-white">
                    IG
                  </span>
                  <div className="min-w-0 flex-1">
                    <strong className="block font-[Manrope] text-sm font-extrabold">
                      Open in Instagram
                    </strong>
                    <span className="text-xs text-[var(--muted)]">
                      The source app will open in a new tab
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto]">
                <a
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#113f51] px-5 font-[Manrope] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(17,63,81,.2)] transition hover:-translate-y-0.5 hover:bg-[#0d3545]"
                  href="https://www.instagram.com/"
                  onClick={onChecked}
                  rel="noreferrer"
                  target="_blank"
                >
                  Check now
                  <span aria-hidden="true">↗</span>
                </a>
                <button
                  className="min-h-12 rounded-2xl border border-[var(--line)] bg-white/60 px-5 font-[Manrope] text-sm font-bold text-[var(--muted)] transition hover:text-[var(--ink)]"
                  onClick={onClose}
                  type="button"
                >
                  Not now
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mt-5 flex gap-3 rounded-2xl border border-[#ccebf3] bg-[#eefafd] p-4">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-white text-[var(--blue-dark)]">
                  <Icon name="checkmark" size={16} />
                </span>
                <div>
                  <strong className="font-[Manrope] text-sm font-extrabold">
                    Ready for your decision
                  </strong>
                  <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                    Did the shared image match what your friend asked you to verify?
                  </p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  className="min-h-12 rounded-2xl bg-[#168a72] px-4 font-[Manrope] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(22,138,114,.18)] transition hover:-translate-y-0.5 hover:bg-[#117660]"
                  onClick={() => onResolve('verified')}
                  type="button"
                >
                  Verified
                </button>
                <button
                  className="min-h-12 rounded-2xl border border-[#f0c8c0] bg-[#fff3f0] px-4 font-[Manrope] text-sm font-extrabold text-[#b74635] transition hover:-translate-y-0.5 hover:bg-[#ffe9e4]"
                  onClick={() => onResolve('incorrect')}
                  type="button"
                >
                  Incorrect
                </button>
              </div>
              <p className="mt-4 text-center text-[11px] font-medium text-[var(--muted)]">
                This is a design preview. No response will be sent yet.
              </p>
            </>
          )}
        </div>
      </section>
    </div>,
    document.body,
  )
}

export default function App({
  socialData,
  initialDarkMode = false,
}: {
  socialData: SocialData
  initialDarkMode?: boolean
}) {
  const hasLoadedLocalState = useRef(false)
  const [activeNav, setActiveNav] = useState('Home')
  const notificationSettingsNavigationPending = useRef(false)
  const [challengeStarted, setChallengeStarted] = useState(false)
  const [stolenPenguins, setStolenPenguins] = useState(0)
  const [viewedStolenPenguins, setViewedStolenPenguins] = useState(0)
  const [removedPenguinNames, setRemovedPenguinNames] = useState<string[]>([])
  const [returnFogVisible, setReturnFogVisible] = useState(false)
  const [returnFogClearing, setReturnFogClearing] = useState(false)
  const [completedTasks, setCompletedTasks] = useState<Set<number>>(() => new Set())
  const [penguins, setPenguins] = useState<CollectionPenguin[]>(MY_PENGUIN_COLLECTION)
  const [pendingTaskRewardRequest, setPendingTaskRewardRequest] =
    useState<PendingTaskRewardRequest | null>(null)
  const [taskRewardProcessingError, setTaskRewardProcessingError] = useState<string | null>(null)
  const [taskRewardStatusCheck, setTaskRewardStatusCheck] = useState(0)
  const [icebergOpen, setIcebergOpen] = useState(false)
  const [colonyViewerOpen, setColonyViewerOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [currentUser, setCurrentUser] = useState<SocialUser>(
    () => socialData.currentUser ?? DEFAULT_CURRENT_USER,
  )
  const [focusTasks, setFocusTasks] = useState<FocusTask[]>(INITIAL_FOCUS_TASKS)
  const [focusRewardProgress, setFocusRewardProgress] = useState<FocusRewardProgress>(
    EMPTY_FOCUS_REWARD_PROGRESS,
  )
  const [focusRewardProgressReady, setFocusRewardProgressReady] = useState(false)
  const [focusRewardPersistenceError, setFocusRewardPersistenceError] = useState<string | null>(
    null,
  )
  const [nextTaskId, setNextTaskId] = useState(INITIAL_FOCUS_TASKS.length + 1)
  const [darkMode, setDarkMode] = useState(initialDarkMode)
  const [pengies, setPengies] = useState(3240)
  const [nextPayout, setNextPayout] = useState(PENGIES_INTERVAL)
  const [currentTime, setCurrentTime] = useState(0)
  const [isFocusSessionActive, setIsFocusSessionActive] = useState(false)
  const [openEditorRequest, setOpenEditorRequest] = useState(0)
  const [studyLengthMinutes, setStudyLengthMinutes] = useState(60)
  const [whitelist, setWhitelist] = useState<Whitelist>(EMPTY_WHITELIST)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const focusRewardProgressRef = useRef(EMPTY_FOCUS_REWARD_PROGRESS)
  const focusRewardPersistenceQueue = useRef(Promise.resolve())
  const taskRewardPollInFlight = useRef(false)

  useEffect(() => {
    if (activeNav !== 'Profile' || !notificationSettingsNavigationPending.current) return
    const target = document.getElementById('focus-session-notifications-settings')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target?.focus({ preventScroll: true })
    notificationSettingsNavigationPending.current = false
  }, [activeNav])

  const syncFocusRewardPenguins = async (earnedCount: number) => {
    const collection = await loadPenguinCollection(MY_PENGUIN_COLLECTION)
    const existingIds = new Set(collection.map((penguin) => penguin.id))
    const updated = [...collection]

    for (let hour = 1; hour <= earnedCount; hour += 1) {
      const id = `focus-reward-${hour}`
      if (existingIds.has(id)) continue
      updated.push({
        id,
        name: `Focus ${hour}`,
        role: 'Focus Champion',
        daysOld: 0,
        pengiesRate: 8,
        accent: '#27a9ca',
        bodyTone: 'frost',
        accessory: 'scarf',
        facing: 'right',
      })
      existingIds.add(id)
    }

    if (updated.length !== collection.length) await savePenguinCollection(updated)
    setPenguins(updated)
  }

  const fulfillTaskReward = useCallback(async (request: PendingTaskRewardRequest) => {
    const collection = await loadPenguinCollection(MY_PENGUIN_COLLECTION)
    const id = `task-reward-${request.cycleId}`
    const alreadyRewarded = collection.some((penguin) => penguin.id === id)
    const rewardPenguin: CollectionPenguin = {
      id,
      name: `Task reward ${request.cycleId}`,
      role: 'Focus Champion',
      daysOld: 0,
      pengiesRate: 8,
      accent: '#27a9ca',
      bodyTone: 'frost',
      accessory: 'scarf',
      facing: 'right',
    }
    const updated = alreadyRewarded ? collection : [...collection, rewardPenguin]
    if (!alreadyRewarded) await savePenguinCollection(updated)
    const claimedRequest: PendingTaskRewardRequest = {
      ...request,
      status: 'approved',
      rewarded: true,
      lastStatusError: null,
    }
    await savePendingTaskRewardRequest(claimedRequest)
    setPenguins(updated)
    setPendingTaskRewardRequest(claimedRequest)
    setTaskRewardProcessingError(null)
  }, [])

  useEffect(() => {
    let cancelled = false
    void loadPendingTaskRewardRequest()
      .then((request) => {
        if (!cancelled) setPendingTaskRewardRequest(request)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setTaskRewardProcessingError(
            `Task reward request could not be loaded: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (
      !pendingTaskRewardRequest ||
      pendingTaskRewardRequest.status === 'rejected' ||
      (pendingTaskRewardRequest.status === 'approved' && pendingTaskRewardRequest.rewarded)
    ) {
      return
    }
    let cancelled = false
    const pollTaskRewardRequest = async () => {
      if (taskRewardPollInFlight.current) return
      taskRewardPollInFlight.current = true
      try {
        if (pendingTaskRewardRequest.status === 'approved') {
          if (!pendingTaskRewardRequest.rewarded) {
            await fulfillTaskReward(pendingTaskRewardRequest)
          }
          return
        }
        if (pendingTaskRewardRequest.status === 'rejected') return

        const result = await checkTaskRewardRequestStatus(pendingTaskRewardRequest)
        if (cancelled) return
        setTaskRewardProcessingError(null)
        if (result.status === 'approved') {
          await fulfillTaskReward(pendingTaskRewardRequest)
        } else if (result.status === 'rejected') {
          const rejectedRequest: PendingTaskRewardRequest = {
            ...pendingTaskRewardRequest,
            status: 'rejected',
            lastStatusError: null,
          }
          await savePendingTaskRewardRequest(rejectedRequest)
          if (!cancelled) setPendingTaskRewardRequest(rejectedRequest)
        } else {
          const lastStatusError = result.errorCode ?? null
          if (pendingTaskRewardRequest.lastStatusError !== lastStatusError) {
            const updated = { ...pendingTaskRewardRequest, lastStatusError }
            await savePendingTaskRewardRequest(updated)
            if (!cancelled) setPendingTaskRewardRequest(updated)
          }
        }
      } catch (error) {
        if (!cancelled) {
          setTaskRewardProcessingError(
            `Task reward status could not be saved or applied: ${error instanceof Error ? error.message : 'Unknown storage error.'}`,
          )
        }
      } finally {
        taskRewardPollInFlight.current = false
      }
    }

    void pollTaskRewardRequest()
    const interval = window.setInterval(() => void pollTaskRewardRequest(), 15_000)
    const app = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void pollTaskRewardRequest()
    })
    return () => {
      cancelled = true
      window.clearInterval(interval)
      app?.then((listener) => listener.remove())
    }
  }, [pendingTaskRewardRequest, taskRewardStatusCheck, fulfillTaskReward])

  const onFocusWorkLogged = (sessionId: string, startedAt: number, seconds: number) => {
    if (!focusRewardProgressReady) return
    const previous = focusRewardProgressRef.current
    const next = recordFocusWork(previous, { id: sessionId, startedAt }, seconds)
    if (next === previous) return

    focusRewardProgressRef.current = next
    setFocusRewardProgress(next)
    const previousRewardCount = Math.floor(previous.totalSeconds / SECONDS_PER_FOCUS_REWARD)
    const nextRewardCount = Math.floor(next.totalSeconds / SECONDS_PER_FOCUS_REWARD)

    focusRewardPersistenceQueue.current = focusRewardPersistenceQueue.current
      .then(async () => {
        await saveFocusRewardProgress(next)
        if (nextRewardCount > previousRewardCount) {
          await syncFocusRewardPenguins(nextRewardCount)
        }
        setFocusRewardPersistenceError(null)
      })
      .catch((error: unknown) => {
        setFocusRewardPersistenceError(
          error instanceof Error ? error.message : 'Focus reward progress could not be saved.',
        )
      })
  }

  const retryFocusRewardPersistence = async () => {
    try {
      if (!focusRewardProgressReady) {
        const progress = await loadFocusRewardProgress()
        focusRewardProgressRef.current = progress
        setFocusRewardProgress(progress)
        setFocusRewardProgressReady(true)
      } else {
        await focusRewardPersistenceQueue.current
        await saveFocusRewardProgress(focusRewardProgressRef.current)
      }
      await syncFocusRewardPenguins(
        Math.floor(focusRewardProgressRef.current.totalSeconds / SECONDS_PER_FOCUS_REWARD),
      )
      setFocusRewardPersistenceError(null)
    } catch (error) {
      setFocusRewardPersistenceError(
        error instanceof Error ? error.message : 'Focus reward progress could not be saved.',
      )
    }
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const progress = await loadFocusRewardProgress()
        if (cancelled) return
        focusRewardProgressRef.current = progress
        setFocusRewardProgress(progress)
        setFocusRewardProgressReady(true)
        await syncFocusRewardPenguins(Math.floor(progress.totalSeconds / SECONDS_PER_FOCUS_REWARD))
      } catch (error) {
        if (cancelled) return
        setFocusRewardPersistenceError(
          error instanceof Error ? error.message : 'Focus reward progress could not be loaded.',
        )
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!returnFogVisible) return
    const clearTimer = window.setTimeout(() => setReturnFogClearing(true), 80)
    const removeTimer = window.setTimeout(() => setReturnFogVisible(false), 900)
    return () => {
      window.clearTimeout(clearTimer)
      window.clearTimeout(removeTimer)
    }
  }, [returnFogVisible])

  useEffect(() => {
    const visualViewport = window.visualViewport
    let maxViewportHeight = Math.max(window.innerHeight, visualViewport?.height ?? 0)
    let previousWidth = window.innerWidth

    const updateKeyboardVisibility = () => {
      const currentHeight = Math.min(
        window.innerHeight,
        visualViewport?.height ?? window.innerHeight,
      )

      if (Math.abs(window.innerWidth - previousWidth) > 100) {
        previousWidth = window.innerWidth
        maxViewportHeight = currentHeight
        setKeyboardOpen(false)
        return
      }

      const isKeyboardOpen = maxViewportHeight - currentHeight >= 120
      setKeyboardOpen(isKeyboardOpen)
      if (!isKeyboardOpen) maxViewportHeight = Math.max(maxViewportHeight, currentHeight)
    }

    window.addEventListener('resize', updateKeyboardVisibility)
    visualViewport?.addEventListener('resize', updateKeyboardVisibility)
    return () => {
      window.removeEventListener('resize', updateKeyboardVisibility)
      visualViewport?.removeEventListener('resize', updateKeyboardVisibility)
    }
  }, [])

  useEffect(() => {
    // A fresh web/native app launch must not inherit an active session.
    setIsFocusSessionActive(false)
    void setFocusSessionActive(false)
  }, [])

  useEffect(() => {
    let cancelled = false
    const refreshPenguins = () => {
      void loadPenguinCollection(MY_PENGUIN_COLLECTION).then((collection) => {
        if (!cancelled) setPenguins(collection)
      })
    }
    refreshPenguins()
    const app = Capacitor.isNativePlatform()
      ? CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) refreshPenguins()
        })
      : null
    return () => {
      cancelled = true
      app?.then((listener) => listener.remove())
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const refreshIncome = () => {
      const now = Date.now()
      setCurrentTime(now)
      setNextPayout((scheduledPayout) => {
        if (now < scheduledPayout) return scheduledPayout
        const completedCycles = Math.floor((now - scheduledPayout) / PENGIES_INTERVAL) + 1
        const newPayout = scheduledPayout + completedCycles * PENGIES_INTERVAL
        setPengies((balance) => balance + completedCycles * PENGIES_PAYOUT)
        return newPayout
      })
    }

    void (async () => {
      const storedState = await loadLocalUserState()
      const storedColony = await loadColonyState()
      if (cancelled) return
      const legacyPengies = Number(await getItem('glacier-pengies'))
      const storedPengies =
        Number.isFinite(legacyPengies) && legacyPengies > 0
          ? legacyPengies
          : storedState.currentUser.pengies
      const initialNow = Date.now()
      const storedNextPayout =
        Number(await getItem('glacier-next-payout')) || initialNow + PENGIES_INTERVAL

      setCurrentUser({ ...storedState.currentUser, pengies: storedPengies })
      setStolenPenguins(storedColony.bonusPenguins)
      setViewedStolenPenguins(storedColony.viewedBonusPenguins)
      setRemovedPenguinNames(storedColony.removedPenguinNames)
      setStudyLengthMinutes(storedState.studyLengthMinutes)
      setCompletedTasks(new Set(storedState.completedTasks))
      setFocusTasks(storedState.focusTasks)
      setNextTaskId(storedState.nextTaskId)
      setDarkMode(storedState.darkMode || document.cookie.includes('glacier_theme=dark'))
      setPengies(storedPengies)
      setNextPayout(storedNextPayout)
      setCurrentTime(initialNow)
      hasLoadedLocalState.current = true
    })()

    const interval = window.setInterval(refreshIncome, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  // Hydrate the never-pause whitelist from the native watcher on launch so
  // the limit editor can mark protected apps. On web (no watcher) the plugin
  // returns an empty list and nothing is marked.
  useEffect(() => {
    let cancelled = false
    void getWhitelist().then(({ packages }) => {
      if (!cancelled) setWhitelist(toWhitelist(packages))
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hasLoadedLocalState.current) return
    void (async () => {
      await saveLocalUserState({
        currentUser: { ...currentUser, pengies },
        studyLengthMinutes,
        pausedApps: [],
        completedTasks: [...completedTasks],
        focusTasks,
        nextTaskId,
        darkMode,
      })
      await saveColonyState({
        bonusPenguins: stolenPenguins,
        viewedBonusPenguins: viewedStolenPenguins,
        removedPenguinNames,
      })
      await setItem('glacier-pengies', String(pengies))
      await setItem('glacier-next-payout', String(nextPayout))
    })()
  }, [
    completedTasks,
    currentUser,
    darkMode,
    focusTasks,
    nextPayout,
    nextTaskId,
    pengies,
    removedPenguinNames,
    stolenPenguins,
    studyLengthMinutes,
    viewedStolenPenguins,
  ])

  const payoutMinutes = Math.max(0, Math.ceil((nextPayout - currentTime) / 60_000))
  const payoutLabel = `${Math.floor(payoutMinutes / 60)}h ${payoutMinutes % 60}m`

  const handleDismissNotification = (id: string) => {
    setNotifications((current) => current.filter((item) => item.id !== id))
  }

  const settingsPage = (
    <SettingsPage
      data={{ ...socialData, currentUser: { ...currentUser, pengies } }}
      onProfileChange={(updates) => setCurrentUser((prev) => ({ ...prev, ...updates }))}
      onOpenAppLimits={() => {
        setActiveNav('Home')
        setOpenEditorRequest((request) => request + 1)
      }}
    />
  )

  const handleYoinkSuccess = useCallback(() => {
    setStolenPenguins((current) => current + 1)
    setReturnFogClearing(false)
    setReturnFogVisible(true)
    setActiveNav('Home')
  }, [])

  if (icebergOpen) {
    return (
      <main className={darkMode ? 'dark-mode' : ''}>
        <IcebergFullscreen
          penguins={penguins.filter((penguin) => !removedPenguinNames.includes(penguin.name))}
          darkMode={darkMode}
          onClose={() => setIcebergOpen(false)}
        />
      </main>
    )
  }

  if (colonyViewerOpen) {
    return (
      <main className={darkMode ? 'dark-mode' : ''}>
        <ColonyViewer
          darkMode={darkMode}
          bonusPenguins={stolenPenguins}
          removedPenguinNames={removedPenguinNames}
          viewedBonusPenguins={viewedStolenPenguins}
          onBonusPenguinViewed={(viewedCount) =>
            setViewedStolenPenguins((current) => Math.max(current, viewedCount))
          }
          onClose={() => setColonyViewerOpen(false)}
        />
      </main>
    )
  }

  return (
    <main className={`app-shell ${darkMode ? 'dark-mode' : ''}`}>
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <section className="dashboard">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark">
              <span />
              <span />
              <span />
            </div>
            <div>
              <h1>Glacier</h1>
              <p>Stay focused. Make time count.</p>
            </div>
          </div>
          <div className="topbar-actions relative">
            <button
              className="icon-button theme-toggle"
              type="button"
              aria-label={darkMode ? 'Use light mode' : 'Use dark mode'}
              aria-pressed={darkMode}
              onClick={() =>
                setDarkMode((current) => {
                  const next = !current
                  document.cookie = `glacier_theme=${next ? 'dark' : 'light'}; path=/; max-age=31536000; SameSite=Lax`
                  return next
                })
              }
            >
              <Icon name={darkMode ? 'sun' : 'moon'} size={21} />
            </button>
            <button
              className="icon-button notification"
              type="button"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              aria-haspopup="dialog"
              onClick={() => setNotificationsOpen((current) => !current)}
            >
              <Icon name="bell" />
              {notifications.length > 0 && <span />}
            </button>
            {notificationsOpen && (
              <NotificationsPopover
                notifications={notifications}
                darkMode={darkMode}
                onClose={() => setNotificationsOpen(false)}
                onDismissNotification={handleDismissNotification}
                onClearAll={() => setNotifications([])}
              />
            )}
          </div>
        </header>

        <div className={activeNav === 'Focus' ? 'block' : 'hidden'}>
          <FocusPage
            focusTasks={focusTasks}
            completedTasks={completedTasks}
            onCompletedTasksChange={setCompletedTasks}
            focusRewardProgress={focusRewardProgress}
            rewardProgressReady={focusRewardProgressReady}
            rewardPersistenceError={focusRewardPersistenceError}
            onFocusWorkLogged={onFocusWorkLogged}
            onRetryReward={retryFocusRewardPersistence}
            taskRewardRequest={pendingTaskRewardRequest}
            taskRewardProcessingError={taskRewardProcessingError}
            onRetryTaskRewardStatus={() => setTaskRewardStatusCheck((count) => count + 1)}
            nextTaskId={nextTaskId}
            onFocusTasksChange={setFocusTasks}
            onNextTaskIdChange={setNextTaskId}
            onSessionChange={(active) => {
              setIsFocusSessionActive(active)
              void setFocusSessionActive(active)
            }}
            onOpenAppLimits={() => {
              setActiveNav('Home')
              setOpenEditorRequest((request) => request + 1)
            }}
            onOpenNotificationSettings={() => {
              notificationSettingsNavigationPending.current = true
              setActiveNav('Profile')
            }}
            onSessionLengthChange={setStudyLengthMinutes}
            sessionActive={isFocusSessionActive}
            sessionLengthMinutes={studyLengthMinutes}
            isVisible={activeNav === 'Focus'}
          />
        </div>
        {activeNav === 'Yoink a Friend' && (
          <YoinkFriendPage
            darkMode={darkMode}
            friends={socialData.friends}
            onBack={() => setActiveNav('Home')}
            onYoinkSuccess={handleYoinkSuccess}
          />
        )}
        <div className={activeNav === 'Profile' ? 'block' : 'hidden'}>{settingsPage}</div>
        {activeNav === 'Home' && (
          <>
            <section id="penguin-stage" className="penguin-stage">
              <ThreeGlacierScene
                darkMode={darkMode}
                penguinCount={penguins.length}
                bonusPenguins={Math.max(-5, stolenPenguins - removedPenguinNames.length)}
              />
              <button
                type="button"
                onClick={() => {
                  setColonyViewerOpen(true)
                }}
                className="absolute top-[clamp(300px,48vw,480px)] left-1/2 z-20 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border border-white/80 bg-white/88 px-3 py-2 text-xs font-extrabold text-[#17425c] shadow-[0_8px_22px_rgba(20,79,105,.16)] backdrop-blur-md transition hover:-translate-y-[55%] hover:bg-white active:-translate-y-1/2"
              >
                <Icon name="penguin" size={18} />
                My Colony
                {stolenPenguins > viewedStolenPenguins && (
                  <span
                    className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border-2 border-white bg-[#e84d4d] text-[11px] leading-none font-black text-white shadow-sm"
                    aria-label="New penguin added"
                  >
                    !
                  </span>
                )}
              </button>
              <div className="level-card colony-level-card">
                <div className="level-top">
                  <div className="crystal-badge">
                    <Image src="/coin.svg" alt="" width={28} height={28} />
                  </div>
                  <div>
                    <span className="label">Pengbucks balance</span>
                    <strong>
                      {pengies.toLocaleString()} <small>Pengbucks</small>
                    </strong>
                  </div>
                  <span className="income-rate">
                    +{PENGIES_PAYOUT}
                    <small>every 2h</small>
                  </span>
                </div>
                <div className="pengies-cycle">
                  <div>
                    <span>Next payout</span>
                    <strong>{payoutLabel}</strong>
                  </div>
                  <div className="progress-track">
                    <span
                      style={{
                        width: `${Math.min(100, Math.max(0, ((PENGIES_INTERVAL - (nextPayout - currentTime)) / PENGIES_INTERVAL) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section className="quick-actions" aria-label="Quick actions">
              <button
                aria-label="Open focus tasks"
                className="quick-card quick-card-grid"
                onClick={() => setActiveNav('Focus')}
                type="button"
              >
                <span className="quick-icon">
                  <Icon name="check" size={27} />
                </span>
                <span>
                  <strong>Focus tasks</strong>
                  <small>
                    {focusTasks.filter((task) => !completedTasks.has(task.id)).length} remaining
                  </small>
                </span>
                <Icon name="chevron" size={15} />
              </button>

              <div className="quick-card !gap-0 !p-0">
                <button
                  aria-label="Open Yoink a Friend test feature"
                  className="flex min-w-0 flex-1 items-center gap-3 px-4 py-4 text-left"
                  onClick={() => setActiveNav('Yoink a Friend')}
                  type="button"
                >
                  <span className="min-w-0 flex-1">
                    <strong>Yoink a Friend</strong>
                    <small>test feature - not linked to real users</small>
                  </span>
                  <Icon name="chevron" size={15} />
                </button>
              </div>
            </section>

            <WeeklyLeaderboard data={{ ...socialData, currentUser: { ...currentUser, pengies } }} />

            <UsageContent
              darkMode={darkMode}
              whitelist={whitelist}
              openEditorRequest={openEditorRequest}
              onEditorRequestHandled={(request) => {
                setOpenEditorRequest((currentRequest) =>
                  currentRequest === request ? 0 : currentRequest,
                )
              }}
            />
          </>
        )}
      </section>

      {returnFogVisible && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[10000] bg-[radial-gradient(circle_at_50%_50%,rgba(235,246,255,.96)_0%,rgba(214,234,248,.99)_70%,rgba(198,224,244,1)_100%)] backdrop-blur-md transition-opacity duration-700 ${
            returnFogClearing ? 'opacity-0' : 'opacity-100'
          }`}
        />
      )}

      <nav
        className={`bottom-nav${keyboardOpen ? ' keyboard-open' : ''}`}
        aria-label="Main navigation"
      >
        {[
          navItems[0],
          { label: 'Focus', icon: 'timer' as IconName },
          { label: 'Profile', icon: 'user' as IconName },
        ].map((item) => (
          <button
            key={item.label}
            className={activeNav === item.label ? 'active' : ''}
            onClick={() => {
              setActiveNav(item.label)
            }}
          >
            <Icon name={item.label === 'Tasks' ? 'check' : item.icon} size={23} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </main>
  )
}
