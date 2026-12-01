'use client'

import {
  useEffect,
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
import { NotificationsPopover, type AppNotification } from './NotificationsPopover'
import { ThreeGlacierScene } from './ThreeGlacierScene'
import {
  DEFAULT_CURRENT_USER,
  INITIAL_FOCUS_TASKS,
  loadLocalUserState,
  saveLocalUserState,
  type FocusTask,
} from '@/lib/local-profile'
import { loadColonyState, saveColonyState } from '@/lib/colony-state'
import type { FriendView, SocialData, SocialUser } from '@/lib/social-types'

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
const TOTAL_DAILY_TASKS = 5
const WHEEL_SPIN_DURATION_MS = 3500
type WheelOutcome = 'spawn' | 'steal'

function RewardSpinWheel({
  outcome,
  targetAngle,
  spinning,
}: {
  outcome: WheelOutcome
  targetAngle: number
  spinning: boolean
}) {
  const [angle, setAngle] = useState(0)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setAngle(targetAngle)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [targetAngle])

  return (
    <svg
      aria-label={spinning ? 'Reward wheel spinning' : `Reward wheel landed on ${outcome}`}
      className="size-32 shrink-0"
      role="img"
      viewBox="0 0 200 200"
    >
      {/* Rotating wheel group centered at (100, 108), radius 80 */}
      <g
        style={{
          transform: `rotate(${angle}deg)`,
          transformOrigin: '100px 108px',
          transition: `transform ${WHEEL_SPIN_DURATION_MS}ms cubic-bezier(0.12, 0.8, 0.18, 1)`,
        }}
      >
        {/* 2/3 Blue slice: "spawn" (120deg to 360deg clockwise from top) */}
        <path
          d="M 100 108 L 169.28 148 A 80 80 0 1 1 100 28 Z"
          fill="#2589e6"
          stroke="#ffffff"
          strokeWidth="2.5"
        />
        {/* 1/3 Red slice: "steal" (0deg to 120deg clockwise from top) */}
        <path
          d="M 100 108 L 100 28 A 80 80 0 0 1 169.28 148 Z"
          fill="#e24a4a"
          stroke="#ffffff"
          strokeWidth="2.5"
        />
        {/* Outer rim */}
        <circle cx="100" cy="108" r="80" fill="none" stroke="#102d3b" strokeWidth="3.5" />
        {/* Blue slice content: Add (+) icon + "spawn" label (midpoint 240deg) */}
        <g transform="translate(61.9 130) rotate(240)">
          <path
            d="M 0 -17 V -1 M -8 -9 H 8"
            fill="none"
            stroke="#ffffff"
            strokeLinecap="round"
            strokeWidth="3.5"
          />
          <text
            fill="#ffffff"
            fontFamily="Manrope, sans-serif"
            fontSize="13"
            fontWeight="800"
            textAnchor="middle"
            x="0"
            y="14"
          >
            spawn
          </text>
        </g>
        {/* Red slice content: Simple beige seagull icon + "steal" label (midpoint 60deg) */}
        <g transform="translate(138.1 86) rotate(60)">
          {/* Simple beige seagull */}
          <path
            d="M -14 -4 C -9 -11 -3 -11 0 -5 C 3 -11 9 -11 14 -4 C 9 -6 5 -5 3 -2 C 5 1 4 4 0 4 C -4 4 -5 1 -3 -2 C -5 -5 -9 -6 -14 -4 Z"
            fill="#f3e3c3"
            stroke="#d4bc94"
            strokeLinejoin="round"
            strokeWidth="1.2"
          />
          <circle cx="0" cy="-7" r="3" fill="#f3e3c3" />
          <path d="M 2.5 -7.5 L 6.5 -6.5 L 2.5 -5.5 Z" fill="#e89b3c" />
          <text
            fill="#ffffff"
            fontFamily="Manrope, sans-serif"
            fontSize="13"
            fontWeight="800"
            textAnchor="middle"
            x="0"
            y="17"
          >
            steal
          </text>
        </g>
        {/* Center hub */}
        <circle cx="100" cy="108" r="9" fill="#ffffff" stroke="#102d3b" strokeWidth="3" />
      </g>
      {/* Static triangular pointer at top (12 o'clock) */}
      <polygon
        points="89,6 111,6 100,32"
        fill="#102d3b"
        stroke="#ffffff"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
    </svg>
  )
}

function TaskPenguinProgress({ completed }: { completed: number }) {
  const fillHeight = Math.min(180, Math.max(0, completed * (180 / TOTAL_DAILY_TASKS)))

  return (
    <svg
      aria-label={`Penguin task progress: ${completed} of ${TOTAL_DAILY_TASKS} tasks complete`}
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
  )
}

function TaskChecklist({
  completedTasks,
  onToggleTask,
}: {
  completedTasks: Set<number>
  onToggleTask: (taskNumber: number) => void
}) {
  const allCompleted = completedTasks.size === TOTAL_DAILY_TASKS
  const [spinState, setSpinState] = useState<{
    outcome: WheelOutcome
    targetAngle: number
    spinning: boolean
  } | null>(null)

  useEffect(() => {
    if (!allCompleted) {
      setSpinState(null)
      return
    }

    const outcome: WheelOutcome = Math.random() < 1 / 3 ? 'steal' : 'spawn'
    // Red ("steal") spans 0..120deg locally; Blue ("spawn") spans 120..360deg locally.
    // Pick a local angle safely away from the slice borders so the top pointer is unambiguous.
    const localAngle = outcome === 'steal' ? 15 + Math.random() * 90 : 135 + Math.random() * 210
    const fullSpins = (5 + Math.floor(Math.random() * 3)) * 360
    const targetAngle = fullSpins + ((360 - localAngle) % 360)

    setSpinState({ outcome, targetAngle, spinning: true })

    const timer = window.setTimeout(() => {
      setSpinState((current) => (current ? { ...current, spinning: false } : null))
    }, WHEEL_SPIN_DURATION_MS + 50)

    return () => window.clearTimeout(timer)
  }, [allCompleted])

  const rewardMessage = !allCompleted
    ? null
    : !spinState || spinState.spinning
      ? 'deciding reward…'
      : spinState.outcome === 'spawn'
        ? 'a new penguin spawned!'
        : 'you get to steal someone else’s penguin!'

  return (
    <div>
      <div
        className={`mb-5 grid items-center gap-5 rounded-[24px] border border-[var(--line)] bg-[var(--ice)] px-5 py-4 text-[var(--blue-dark)] ${
          allCompleted ? 'grid-cols-[128px_1fr]' : 'grid-cols-[96px_1fr]'
        }`}
      >
        {allCompleted && spinState ? (
          <RewardSpinWheel
            outcome={spinState.outcome}
            targetAngle={spinState.targetAngle}
            spinning={spinState.spinning}
          />
        ) : (
          <TaskPenguinProgress completed={completedTasks.size} />
        )}
        {rewardMessage && (
          <p className="font-[Manrope] text-base font-extrabold leading-6 text-[var(--ink)]">
            {rewardMessage}
          </p>
        )}
      </div>
      <p className="mb-4 text-xs font-semibold text-[var(--muted)]">
        Completed tasks today: {completedTasks.size}
      </p>
      <div className="grid max-h-60 gap-2 overflow-y-auto pr-1">
        {Array.from({ length: TOTAL_DAILY_TASKS }, (_, index) => {
          const taskNumber = index + 1
          const checked = completedTasks.has(taskNumber)

          return (
            <label
              className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3.5 transition ${
                checked
                  ? 'border-cyan-200 bg-cyan-50/80 text-[var(--muted)]'
                  : 'border-[var(--line)] bg-[var(--ice)] hover:-translate-y-0.5 hover:border-cyan-300'
              }`}
              key={taskNumber}
            >
              <input
                checked={checked}
                className="size-5 shrink-0 cursor-pointer accent-cyan-600"
                onChange={() => onToggleTask(taskNumber)}
                type="checkbox"
              />
              <span className={`font-[Manrope] text-sm font-bold ${checked ? 'line-through' : ''}`}>
                Task#{taskNumber}
              </span>
            </label>
          )
        })}
      </div>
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
              : 'Review a friend’s progress or select them to continue.'}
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
                        selected
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0'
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

const appUsage = [
  {
    name: 'Instagram',
    category: 'Social',
    time: '1h 42m',
    minutes: 102,
    color: '#ef799b',
    mark: 'Ig',
  },
  {
    name: 'YouTube',
    category: 'Entertainment',
    time: '58m',
    minutes: 58,
    color: '#f26464',
    mark: 'Yt',
  },
  {
    name: 'Messages',
    category: 'Communication',
    time: '41m',
    minutes: 41,
    color: '#53bd8c',
    mark: 'Ms',
  },
  {
    name: 'Safari',
    category: 'Productivity',
    time: '32m',
    minutes: 32,
    color: '#58a7dc',
    mark: 'Sf',
  },
  { name: 'Spotify', category: 'Music', time: '24m', minutes: 24, color: '#47b87d', mark: 'Sp' },
  { name: 'Maps', category: 'Navigation', time: '17m', minutes: 17, color: '#e9a458', mark: 'Mp' },
]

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

const sessionTaskScheduleLabel = (task: ScheduledFocusTask) =>
  `${task.scheduledMinutes} min focus time`

function FocusPage({
  focusTasks,
  nextTaskId,
  onFocusTasksChange,
  onNextTaskIdChange,
  onSessionChange,
  onTaskToggle,
  pausedApps,
  sessionLengthMinutes,
}: {
  focusTasks: FocusTask[]
  nextTaskId: number
  onFocusTasksChange: Dispatch<SetStateAction<FocusTask[]>>
  onNextTaskIdChange: Dispatch<SetStateAction<number>>
  onSessionChange: (active: boolean) => void
  onTaskToggle: (taskId: number, completed: boolean) => void
  pausedApps: Set<string>
  sessionLengthMinutes: number
}) {
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [isRunning, setIsRunning] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)
  const [editingTaskTitle, setEditingTaskTitle] = useState('')
  const [editingTaskEstimate, setEditingTaskEstimate] = useState('')
  const [editingTaskDueDate, setEditingTaskDueDate] = useState('')
  const [reportView, setReportView] = useState<'Daily' | 'Weekly'>('Weekly')
  const [isSessionActive, setIsSessionActive] = useState(false)
  const [sessionTasks, setSessionTasks] = useState<ScheduledFocusTask[]>([])
  const [completedSessionTasks, setCompletedSessionTasks] = useState<Set<number>>(() => new Set())
  const [progressedSessionTasks, setProgressedSessionTasks] = useState<Set<number>>(() => new Set())
  const [sessionDurationMinutes, setSessionDurationMinutes] = useState(25)
  const completedAllSessionTasks =
    sessionTasks.length > 0 && sessionTasks.every((task) => progressedSessionTasks.has(task.id))

  const resetFocusSession = () => {
    setIsRunning(false)
    setIsSessionActive(false)
    setSecondsLeft(25 * 60)
    setSessionDurationMinutes(25)
    setSessionTasks([])
    setCompletedSessionTasks(new Set())
    setProgressedSessionTasks(new Set())
    onSessionChange(false)
  }

  useEffect(() => {
    if (!isSessionActive || !isRunning) return
    const interval = window.setInterval(() => setSecondsLeft((value) => value - 1), 1000)
    return () => window.clearInterval(interval)
  }, [isRunning, isSessionActive])

  useEffect(() => {
    if (isSessionActive && (secondsLeft <= 0 || completedAllSessionTasks)) resetFocusSession()
  }, [completedAllSessionTasks, isSessionActive, resetFocusSession, secondsLeft])

  const addFocusTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = newTaskTitle.trim()
    if (!title) return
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
    setEditingTaskId(null)
    setEditingTaskTitle('')
    setEditingTaskEstimate('')
    setEditingTaskDueDate('')
  }

  const startFocusSession = () => {
    const plan = createFocusPlan(
      prioritizeFocusTasks(focusTasks),
      Math.min(120, Math.max(15, sessionLengthMinutes)),
    ).filter((task) => task.scheduledMinutes > 0)
    const duration = plan.reduce((total, task) => total + task.scheduledMinutes, 0)

    setSessionTasks(plan)
    setCompletedSessionTasks(new Set())
    setProgressedSessionTasks(new Set())
    setSessionDurationMinutes(duration)
    setSecondsLeft(duration * 60)
    setIsRunning(true)
    setIsSessionActive(true)
    onSessionChange(true)
  }

  const toggleSessionTask = (task: ScheduledFocusTask) => {
    const isProgressed = progressedSessionTasks.has(task.id)
    const completesTask = task.scheduledMinutes >= taskMinutes(task)
    onTaskToggle(task.id, !isProgressed)
    setProgressedSessionTasks((current) => {
      const next = new Set(current)
      if (isProgressed) next.delete(task.id)
      else next.add(task.id)
      return next
    })
    if (completesTask) {
      setCompletedSessionTasks((current) => {
        const next = new Set(current)
        if (isProgressed) next.delete(task.id)
        else next.add(task.id)
        return next
      })
    }
    onFocusTasksChange((tasks) =>
      isProgressed
        ? tasks.some((plannerTask) => plannerTask.id === task.id)
          ? tasks.map((plannerTask) => (plannerTask.id === task.id ? task : plannerTask))
          : [...tasks, task].sort((a, b) => a.id - b.id)
        : completesTask
          ? tasks.filter((plannerTask) => plannerTask.id !== task.id)
          : tasks.map((plannerTask) =>
              plannerTask.id === task.id
                ? {
                    ...plannerTask,
                    estimateMinutes: Math.max(taskMinutes(plannerTask) - task.scheduledMinutes, 0),
                    spentMinutes: plannerTask.spentMinutes + task.scheduledMinutes,
                  }
                : plannerTask,
            ),
    )
  }

  const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
  const weeklyData = [
    { day: 'Mon', minutes: 82 },
    { day: 'Tue', minutes: 50 },
    { day: 'Wed', minutes: 96 },
    { day: 'Thu', minutes: 65 },
    { day: 'Fri', minutes: 112 },
    { day: 'Sat', minutes: 38 },
    { day: 'Sun', minutes: 74 },
  ]

  return (
    <section className="focus-page">
      <div className="focus-heading">
        <h2>Focus</h2>
        {!isSessionActive && (
          <button
            className="start-focus-button focus-page-start"
            onClick={startFocusSession}
            type="button"
          >
            <Icon name="play" size={19} />
            Start focus
          </button>
        )}
      </div>

      <div className={`focus-layout${isSessionActive ? ' session-active' : ' session-ready'}`}>
        {isSessionActive && (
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
              {pausedApps.size > 0 && (
                <p className="text-center text-[10px] text-cyan-100">
                  {pausedApps.size} apps paused for focus
                </p>
              )}
            </div>
          </section>
        )}

        <section className="task-manager-card">
          <div className="focus-card-heading">
            <div>
              <h3>Focus tasks</h3>
            </div>
            <span className="selected-count">{focusTasks.length} tasks</span>
          </div>
          <p className="card-description">
            {isSessionActive
              ? `Task time is scheduled in order, up to a ${sessionLengthMinutes}-minute focus session.`
              : 'Set each task time to preview its planned focus progress. Tasks cannot be completed here.'}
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
            {(isSessionActive ? sessionTasks : focusTasks).length === 0 ? (
              <p className="focus-task-empty">No tasks yet. Add one above to shape your session.</p>
            ) : (
              (isSessionActive ? sessionTasks : focusTasks).map((task) =>
                isSessionActive ? (
                  <label
                    className={`session-task-row${progressedSessionTasks.has(task.id) ? ' logged' : ''}${completedSessionTasks.has(task.id) ? ' completed' : ''}`}
                    key={task.id}
                  >
                    <input
                      checked={progressedSessionTasks.has(task.id)}
                      onChange={() => toggleSessionTask(task as ScheduledFocusTask)}
                      type="checkbox"
                    />
                    <span className="session-task-check">
                      <Icon name="checkmark" size={14} />
                    </span>
                    <span>
                      <strong>{task.title}</strong>
                      <small>{sessionTaskScheduleLabel(task as ScheduledFocusTask)}</small>
                    </span>
                  </label>
                ) : editingTaskId === task.id ? (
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
                      <button onClick={() => setEditingTaskId(null)} type="button">
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <article className="focus-task-row" key={task.id}>
                    <span>{String(task.id).padStart(2, '0')}</span>
                    <div className="focus-task-copy">
                      <strong>{task.title}</strong>
                      <small>
                        {task.estimateMinutes ? `${task.estimateMinutes} min` : 'No estimate'} ·{' '}
                        {task.dueDate ? `Due ${task.dueDate}` : 'No due date'}
                      </small>
                      <span className="task-plan-progress">
                        <i
                          aria-label={`${task.spentMinutes} of ${totalTaskMinutes(task)} minutes complete`}
                          role="progressbar"
                          style={
                            {
                              '--task-plan-progress': `${(task.spentMinutes / totalTaskMinutes(task)) * 100}%`,
                            } as React.CSSProperties
                          }
                        />
                      </span>
                    </div>
                    <div>
                      <button
                        onClick={() => {
                          setEditingTaskId(task.id)
                          setEditingTaskTitle(task.title)
                          setEditingTaskEstimate(task.estimateMinutes?.toString() ?? '')
                          setEditingTaskDueDate(task.dueDate)
                        }}
                        type="button"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() =>
                          onFocusTasksChange((tasks) => tasks.filter((item) => item.id !== task.id))
                        }
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                ),
              )
            )}
          </div>
        </section>
      </div>

      {!isSessionActive && (
        <section className="focus-report">
          <div className="report-heading">
            <div>
              <h3>Focus report</h3>
            </div>
            <div className="report-tabs">
              {(['Daily', 'Weekly'] as const).map((view) => (
                <button
                  type="button"
                  className={reportView === view ? 'active' : ''}
                  onClick={() => setReportView(view)}
                  key={view}
                >
                  {view}
                </button>
              ))}
            </div>
          </div>
          <div className="report-content">
            <div className="report-summary">
              <span>{reportView === 'Weekly' ? 'This week' : 'Today'}</span>
              <strong>{reportView === 'Weekly' ? '8h 37m' : '1h 14m'}</strong>
              <p>
                <b>↑ 18%</b> {reportView === 'Weekly' ? 'from last week' : 'from your baseline'}
              </p>
            </div>
            <div className="focus-chart" aria-label={`${reportView} focus time chart`}>
              {(reportView === 'Weekly'
                ? weeklyData
                : weeklyData
                    .slice(0, 5)
                    .map((item, index) => ({ day: `${9 + index * 2}:00`, minutes: item.minutes }))
              ).map((item) => (
                <div className="focus-chart-column" key={item.day}>
                  <span className="chart-value">{item.minutes}m</span>
                  <div>
                    <i style={{ height: `${Math.max(18, (item.minutes / 112) * 100)}%` }} />
                  </div>
                  <small>{item.day}</small>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </section>
  )
}

type InstalledApp = {
  name: string
  category: string
  color: string
  mark: string
  defaultLimit: number
}

const INSTALLED_APPS: InstalledApp[] = [
  { name: 'Instagram', category: 'Social', color: '#ef799b', mark: 'Ig', defaultLimit: 90 },
  { name: 'YouTube', category: 'Entertainment', color: '#f26464', mark: 'Yt', defaultLimit: 60 },
  { name: 'Messages', category: 'Communication', color: '#53bd8c', mark: 'Ms', defaultLimit: 60 },
  { name: 'Safari', category: 'Productivity', color: '#58a7dc', mark: 'Sf', defaultLimit: 60 },
  { name: 'Spotify', category: 'Music', color: '#47b87d', mark: 'Sp', defaultLimit: 45 },
  { name: 'Maps', category: 'Navigation', color: '#e9a458', mark: 'Mp', defaultLimit: 30 },
  { name: 'TikTok', category: 'Social', color: '#2b3240', mark: 'Tt', defaultLimit: 45 },
  { name: 'X', category: 'Social', color: '#394652', mark: 'X', defaultLimit: 30 },
  { name: 'Reddit', category: 'Social', color: '#f07144', mark: 'Rd', defaultLimit: 45 },
  { name: 'Discord', category: 'Communication', color: '#6b79f5', mark: 'Dc', defaultLimit: 60 },
  { name: 'Slack', category: 'Work', color: '#845ec2', mark: 'Sl', defaultLimit: 90 },
  { name: 'Gmail', category: 'Productivity', color: '#e6635a', mark: 'Gm', defaultLimit: 45 },
  { name: 'Netflix', category: 'Entertainment', color: '#d94848', mark: 'Nf', defaultLimit: 90 },
  { name: 'Twitch', category: 'Entertainment', color: '#915ce6', mark: 'Tw', defaultLimit: 60 },
  { name: 'Notion', category: 'Productivity', color: '#4a5568', mark: 'Nt', defaultLimit: 120 },
  { name: 'Chrome', category: 'Productivity', color: '#4b9be0', mark: 'Ch', defaultLimit: 90 },
  { name: 'Snapchat', category: 'Social', color: '#e4be38', mark: 'Sc', defaultLimit: 30 },
  { name: 'Uber', category: 'Navigation', color: '#2e3842', mark: 'Ub', defaultLimit: 30 },
  { name: 'Duolingo', category: 'Education', color: '#58cc52', mark: 'Dl', defaultLimit: 45 },
  { name: 'Kindle', category: 'Reading', color: '#3b82c4', mark: 'Kd', defaultLimit: 60 },
]

const DEFAULT_APP_LIMITS: Record<string, number | null> = Object.fromEntries(
  INSTALLED_APPS.map((app) => [app.name, app.defaultLimit]),
)

const MIN_APP_LIMIT_MINUTES = 5
const MAX_APP_LIMIT_MINUTES = 240

function formatLimitDuration(minutes: number | null) {
  if (minutes === null) return 'No limit'
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}

function UsageContent({ darkMode }: { darkMode: boolean }) {
  const [isUsageExpanded, setIsUsageExpanded] = useState(false)
  const [limitsModalOpen, setLimitsModalOpen] = useState(false)
  const [limitSearchQuery, setLimitSearchQuery] = useState('')
  const [selectedLimitAppName, setSelectedLimitAppName] = useState<string | null>(null)
  const [appLimits, setAppLimits] = useState<Record<string, number | null>>(() => ({
    ...DEFAULT_APP_LIMITS,
  }))

  const updateAppLimit = (appName: string, nextMinutes: number | null) => {
    if (nextMinutes === null) {
      setAppLimits((current) => ({ ...current, [appName]: null }))
      return
    }
    const clamped = Math.min(MAX_APP_LIMIT_MINUTES, Math.max(MIN_APP_LIMIT_MINUTES, nextMinutes))
    setAppLimits((current) => ({ ...current, [appName]: clamped }))
  }

  const resetAppLimits = () => {
    setAppLimits({ ...DEFAULT_APP_LIMITS })
  }

  const closeLimitsModal = () => {
    setLimitsModalOpen(false)
    setSelectedLimitAppName(null)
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
  const filteredApps = normalizedSearch
    ? INSTALLED_APPS.filter(
        (app) =>
          app.name.toLowerCase().includes(normalizedSearch) ||
          app.category.toLowerCase().includes(normalizedSearch),
      )
    : INSTALLED_APPS
  const selectedLimitApp = selectedLimitAppName
    ? (INSTALLED_APPS.find((app) => app.name === selectedLimitAppName) ?? null)
    : null

  const expandUsage = () => {
    setIsUsageExpanded(true)
    window.setTimeout(() => {
      document
        .getElementById('usage-and-limits')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 0)
  }

  const collapseUsage = () => {
    setIsUsageExpanded(false)
    window.setTimeout(() => {
      document
        .getElementById('total-screen-time')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 0)
  }

  return (
    <section className="home-usage">
      <div className="usage-summary cursor-pointer" id="total-screen-time" onClick={expandUsage}>
        <div className="usage-total">
          <span className="summary-label">Total screen time</span>
          <strong>
            4<span>h</span> 37<span>m</span>
          </strong>
          <p>
            <span>
              <Icon name="arrow-down" size={14} /> 18%
            </span>{' '}
            from your daily average
          </p>
        </div>
        <div className="daily-goal">
          <div className="goal-ring">
            <div>
              <strong>69%</strong>
              <span>of limit</span>
            </div>
          </div>
          <div>
            <span className="summary-label">Daily limit</span>
            <strong>6h 30m</strong>
            <small>1h 53m remaining</small>
          </div>
        </div>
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
        {!isUsageExpanded && (
          <div className="col-span-full flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              aria-expanded={isUsageExpanded}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-100/80 transition hover:text-white"
              onClick={(event) => {
                event.stopPropagation()
                expandUsage()
              }}
              type="button"
            >
              <Icon name="arrow-down" size={14} />
              <span>Click to expand</span>
            </button>
            <button
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/15 px-3 py-1.5 font-[Manrope] text-[11px] font-bold text-white backdrop-blur-sm transition hover:bg-white/25"
              onClick={(event) => {
                event.stopPropagation()
                setLimitsModalOpen(true)
              }}
              type="button"
            >
              Edit app limits
            </button>
          </div>
        )}
      </div>

      {isUsageExpanded && (
        <section className="app-breakdown" id="usage-and-limits">
          <div className="breakdown-heading">
            <div>
              <span className="eyebrow">Usage &amp; daily limits</span>
              <h3>Your apps</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] text-[var(--muted)]">
                Today · {appUsage.length} apps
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
          <div className="usage-list">
            {appUsage.map((app, index) => {
              const limit =
                appLimits[app.name] === undefined
                  ? (DEFAULT_APP_LIMITS[app.name] ?? 60)
                  : appLimits[app.name]
              const percentage = limit === null ? 0 : Math.round((app.minutes / limit) * 100)
              const exceeded = limit !== null && percentage > 100
              const weeklyMinutes = Math.round(app.minutes * 5.4)
              const weeklyTime = `${Math.floor(weeklyMinutes / 60)}h ${weeklyMinutes % 60}m`
              const reportId = `usage-report-${app.name.toLowerCase()}`
              const chartTodayValue =
                limit === null ? Math.min(Math.round((app.minutes / 120) * 100), 100) : percentage

              return (
                <div className="usage-entry" key={app.name}>
                  <button
                    className={`usage-row ${exceeded ? 'limit-exceeded' : ''}`}
                    type="button"
                    onClick={() =>
                      (document.getElementById(reportId) as HTMLDialogElement)?.showModal()
                    }
                    aria-haspopup="dialog"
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

                  <dialog className="usage-report" id={reportId}>
                    <div className="report-top">
                      <span className="app-icon" style={{ background: app.color }}>
                        {app.mark}
                      </span>
                      <div>
                        <span className="eyebrow">Weekly usage report</span>
                        <h3>{app.name}</h3>
                      </div>
                      <form method="dialog">
                        <button type="submit" aria-label="Close report">
                          Close
                        </button>
                      </form>
                    </div>
                    <div className="report-summary">
                      <div>
                        <span>This week</span>
                        <strong>{weeklyTime}</strong>
                      </div>
                      <div>
                        <span>Daily average</span>
                        <strong>{Math.floor(weeklyMinutes / 7)}m</strong>
                      </div>
                      <div>
                        <span>Daily limit</span>
                        <strong>{limit === null ? 'No limit' : `${limit}m`}</strong>
                      </div>
                    </div>
                    <div
                      className="weekly-chart"
                      aria-label={`${app.name} usage over the last seven days`}
                    >
                      {[62, 84, 55, 92, 73, 100, chartTodayValue].map((value, day) => (
                        <span key={day}>
                          <i
                            style={{
                              height: `${Math.min(value, 100)}%`,
                              background: exceeded && day === 6 ? '#e45d5d' : app.color,
                            }}
                          />
                          <small>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][day]}</small>
                        </span>
                      ))}
                    </div>
                    <div className={`report-guidance ${exceeded ? 'needs-attention' : 'has-room'}`}>
                      <strong>
                        {limit === null
                          ? 'No daily limit set'
                          : exceeded
                            ? 'A little less tomorrow'
                            : 'You have room left today'}
                      </strong>
                      <p>
                        {limit === null
                          ? `You haven't set a daily limit for ${app.name}. Add one anytime from Edit limits.`
                          : exceeded
                            ? `You are ${percentage - 100}% over your ${limit}-minute limit. Try moving ${app.name} off your home screen and scheduling one intentional check-in.`
                            : `You still have ${Math.max(limit - app.minutes, 0)} minutes available. Use them freely, or save that time for later today.`}
                      </p>
                    </div>
                  </dialog>
                </div>
              )
            })}
          </div>
          <button
            className="usage-expand-button usage-collapse-button"
            onClick={collapseUsage}
            type="button"
          >
            <Icon name="chevron" size={14} /> Collapse
          </button>
        </section>
      )}

      {limitsModalOpen &&
        createPortal(
          <div
            className={`fixed inset-0 z-[100] grid place-items-center bg-[#102d3b]/40 p-4 backdrop-blur-sm sm:p-5 ${darkMode ? 'dark-mode' : ''}`}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeLimitsModal()
            }}
            role="presentation"
          >
            <section
              aria-labelledby="edit-limits-title"
              aria-modal="true"
              className={`flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-[30px] border ${darkMode ? 'border-[var(--line)]' : 'border-white/80'} bg-[var(--card)] text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)]`}
              role="dialog"
            >
              <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] px-6 py-5">
                <div>
                  <span className="eyebrow">Daily app limits</span>
                  <h2
                    className="mt-1 font-[Manrope] text-2xl font-extrabold tracking-[-.03em]"
                    id="edit-limits-title"
                  >
                    {selectedLimitApp ? selectedLimitApp.name : 'Edit app limits'}
                  </h2>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {selectedLimitApp
                      ? 'Adjust this app’s daily limit. Changes are preview-only and not saved yet.'
                      : 'Search and pick an app to edit its daily limit. Changes are preview-only and not saved yet.'}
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
                    appLimits[selectedLimitApp.name] === undefined
                      ? selectedLimitApp.defaultLimit
                      : appLimits[selectedLimitApp.name]
                  const isLimited = limit !== null
                  return (
                    <div className="grid gap-5 px-6 py-5">
                      <button
                        className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-1.5 font-[Manrope] text-[11px] font-bold text-[var(--blue-dark)] transition hover:border-cyan-400"
                        onClick={() => setSelectedLimitAppName(null)}
                        type="button"
                      >
                        ← All apps
                      </button>

                      <div className="flex items-center gap-3.5 rounded-2xl border border-[var(--line)] bg-[var(--ice)] p-4">
                        <span
                          className="grid size-12 shrink-0 place-items-center rounded-2xl font-[Manrope] text-sm font-extrabold text-white"
                          style={{ background: selectedLimitApp.color }}
                        >
                          {selectedLimitApp.mark}
                        </span>
                        <div className="min-w-0 flex-1">
                          <strong className="block truncate font-[Manrope] text-base font-extrabold">
                            {selectedLimitApp.name}
                          </strong>
                          <span className="text-xs text-[var(--muted)]">
                            {selectedLimitApp.category}
                          </span>
                        </div>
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
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[var(--line)] bg-[var(--ice)] p-1.5">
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
                                selectedLimitApp.name,
                                selectedLimitApp.defaultLimit ?? 60,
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
                          onClick={() => updateAppLimit(selectedLimitApp.name, null)}
                          type="button"
                        >
                          No limit
                        </button>
                      </div>

                      {isLimited ? (
                        <div className="grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--ice)] p-4">
                          <div className="flex items-center gap-2.5">
                            <button
                              aria-label={`Decrease ${selectedLimitApp.name} daily limit by 15 minutes`}
                              className="grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-[var(--card)] font-[Manrope] text-sm font-extrabold text-[var(--ink)] transition hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                              disabled={limit <= MIN_APP_LIMIT_MINUTES}
                              onClick={() => updateAppLimit(selectedLimitApp.name, limit - 15)}
                              type="button"
                            >
                              −
                            </button>
                            <input
                              aria-label={`${selectedLimitApp.name} daily limit slider`}
                              className="h-2 min-w-0 flex-1 cursor-pointer accent-cyan-600"
                              max={MAX_APP_LIMIT_MINUTES}
                              min={MIN_APP_LIMIT_MINUTES}
                              onChange={(event) =>
                                updateAppLimit(selectedLimitApp.name, Number(event.target.value))
                              }
                              step={5}
                              type="range"
                              value={limit}
                            />
                            <button
                              aria-label={`Increase ${selectedLimitApp.name} daily limit by 15 minutes`}
                              className="grid size-9 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-[var(--card)] font-[Manrope] text-sm font-extrabold text-[var(--ink)] transition hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                              disabled={limit >= MAX_APP_LIMIT_MINUTES}
                              onClick={() => updateAppLimit(selectedLimitApp.name, limit + 15)}
                              type="button"
                            >
                              +
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[11px] font-medium text-[var(--muted)]">
                              Range: {MIN_APP_LIMIT_MINUTES}m –{' '}
                              {formatLimitDuration(MAX_APP_LIMIT_MINUTES)}
                            </span>
                            <label className="flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-1.5 text-xs font-bold text-[var(--ink)]">
                              <input
                                aria-label={`${selectedLimitApp.name} daily limit in minutes`}
                                className="w-12 bg-transparent text-right font-[Manrope] text-sm font-extrabold outline-none"
                                inputMode="numeric"
                                max={MAX_APP_LIMIT_MINUTES}
                                min={MIN_APP_LIMIT_MINUTES}
                                onChange={(event) => {
                                  const parsed = Number.parseInt(event.target.value, 10)
                                  if (!Number.isNaN(parsed)) {
                                    updateAppLimit(selectedLimitApp.name, parsed)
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
                            {selectedLimitApp.name} has no daily limit right now.
                          </p>
                        </div>
                      )}
                    </div>
                  )
                })()
              ) : (
                <>
                  <div className="border-b border-[var(--line)] px-6 py-3.5">
                    <div className="flex items-center gap-2 rounded-2xl border border-[var(--line)] bg-[var(--ice)] px-3.5 py-2.5 focus-within:border-cyan-500">
                      <input
                        aria-label="Search installed apps"
                        autoFocus
                        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[var(--ink)] placeholder:text-[var(--muted)] outline-none"
                        onChange={(event) => setLimitSearchQuery(event.target.value)}
                        placeholder="Search installed apps or categories..."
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
                      Showing {filteredApps.length} of {INSTALLED_APPS.length} apps · Tap an app to
                      edit
                    </p>
                  </div>

                  <div className="grid gap-2 overflow-y-auto px-6 py-4">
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
                          Show all {INSTALLED_APPS.length} apps
                        </button>
                      </div>
                    ) : (
                      filteredApps.map((app) => {
                        const limit =
                          appLimits[app.name] === undefined ? app.defaultLimit : appLimits[app.name]
                        return (
                          <button
                            className="flex w-full items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--ice)] px-3.5 py-2.5 text-left transition hover:-translate-y-0.5 hover:border-cyan-400"
                            key={app.name}
                            onClick={() => setSelectedLimitAppName(app.name)}
                            type="button"
                          >
                            <span
                              className="grid size-9 shrink-0 place-items-center rounded-xl font-[Manrope] text-xs font-extrabold text-white"
                              style={{ background: app.color }}
                            >
                              {app.mark}
                            </span>
                            <div className="min-w-0 flex-1">
                              <strong className="block truncate text-xs font-bold">
                                {app.name}
                              </strong>
                              <span className="text-[10px] text-[var(--muted)]">
                                {app.category}
                              </span>
                            </div>
                            <span
                              className={`rounded-lg bg-[var(--card)] px-2.5 py-1 font-[Manrope] text-[11px] font-extrabold ${
                                limit === null ? 'text-[var(--muted)]' : 'text-[var(--blue-dark)]'
                              }`}
                            >
                              {formatLimitDuration(limit)}
                            </span>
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

              <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] px-6 py-4">
                {selectedLimitApp ? (
                  <button
                    className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3.5 py-2 font-[Manrope] text-xs font-bold text-[var(--muted)] transition hover:text-[var(--ink)]"
                    onClick={() =>
                      updateAppLimit(selectedLimitApp.name, selectedLimitApp.defaultLimit)
                    }
                    type="button"
                  >
                    Reset to {formatLimitDuration(selectedLimitApp.defaultLimit)}
                  </button>
                ) : (
                  <button
                    className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3.5 py-2 font-[Manrope] text-xs font-bold text-[var(--muted)] transition hover:text-[var(--ink)]"
                    onClick={resetAppLimits}
                    type="button"
                  >
                    Reset defaults
                  </button>
                )}
                <button
                  className="rounded-xl bg-[#113f51] px-4 py-2 font-[Manrope] text-xs font-bold text-white transition hover:opacity-90"
                  onClick={
                    selectedLimitApp ? () => setSelectedLimitAppName(null) : closeLimitsModal
                  }
                  type="button"
                >
                  Done
                </button>
              </div>
            </section>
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
  const [challengeStarted, setChallengeStarted] = useState(false)
  const [rewardsOpen, setRewardsOpen] = useState(false)
  const [yoinkUnlocked, setYoinkUnlocked] = useState(false)
  const [stolenPenguins, setStolenPenguins] = useState(0)
  const [viewedStolenPenguins, setViewedStolenPenguins] = useState(0)
  const [removedPenguinNames, setRemovedPenguinNames] = useState<string[]>([])
  const [returnFogVisible, setReturnFogVisible] = useState(false)
  const [returnFogClearing, setReturnFogClearing] = useState(false)
  const [completedTasks, setCompletedTasks] = useState<Set<number>>(() => new Set())
  const [icebergOpen, setIcebergOpen] = useState(false)
  const [colonyViewerOpen, setColonyViewerOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [verificationOpen, setVerificationOpen] = useState(false)
  const [verificationStage, setVerificationStage] = useState<'request' | 'decision'>('request')
  const [notifications, setNotifications] = useState<AppNotification[]>([
    {
      id: 'notif-verification-1',
      type: 'verification',
      friendName: 'Maya Chen',
      sourceApp: 'Instagram',
      createdAt: 'Just now',
    },
    {
      id: 'notif-stole-1',
      type: 'stole',
      friendName: 'Maya Chen',
      penguinName: 'Pippin',
      createdAt: 'Just now',
    },
    {
      id: 'notif-review-1',
      type: 'review',
      taskName: 'Linear Algebra Problem Set',
      createdAt: '5m ago',
    },
  ])
  const [currentUser, setCurrentUser] = useState<SocialUser>(
    () => socialData.currentUser ?? DEFAULT_CURRENT_USER,
  )
  const [focusTasks, setFocusTasks] = useState<FocusTask[]>(INITIAL_FOCUS_TASKS)
  const [nextTaskId, setNextTaskId] = useState(INITIAL_FOCUS_TASKS.length + 1)
  const [darkMode, setDarkMode] = useState(initialDarkMode)
  const [pengies, setPengies] = useState(3240)
  const [nextPayout, setNextPayout] = useState(PENGIES_INTERVAL)
  const [currentTime, setCurrentTime] = useState(0)
  const [isFocusSessionActive, setIsFocusSessionActive] = useState(false)
  const [dailyStudyHours, setDailyStudyHours] = useState(4)
  const [studyLengthMinutes, setStudyLengthMinutes] = useState(60)
  const [pausedApps, setPausedApps] = useState<Set<string>>(
    () => new Set(['Instagram', 'TikTok', 'Discord']),
  )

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
    const storedState = loadLocalUserState()
    const storedColony = loadColonyState()
    const legacyPengies = Number(localStorage.getItem('glacier-pengies'))
    const storedPengies =
      Number.isFinite(legacyPengies) && legacyPengies > 0
        ? legacyPengies
        : storedState.currentUser.pengies
    const initialNow = Date.now()
    const storedNextPayout =
      Number(localStorage.getItem('glacier-next-payout')) || initialNow + PENGIES_INTERVAL

    setCurrentUser({ ...storedState.currentUser, pengies: storedPengies })
    setStolenPenguins(storedColony.bonusPenguins)
    setViewedStolenPenguins(storedColony.viewedBonusPenguins)
    setRemovedPenguinNames(storedColony.removedPenguinNames)
    setDailyStudyHours(storedState.dailyStudyHours)
    setStudyLengthMinutes(storedState.studyLengthMinutes)
    setPausedApps(new Set(storedState.pausedApps))
    setCompletedTasks(new Set(storedState.completedTasks))
    setFocusTasks(storedState.focusTasks)
    setNextTaskId(storedState.nextTaskId)
    setDarkMode(storedState.darkMode || document.cookie.includes('glacier_theme=dark'))
    setPengies(storedPengies)
    setNextPayout(storedNextPayout)
    setCurrentTime(initialNow)
    hasLoadedLocalState.current = true

    const refreshIncome = () => {
      const now = Date.now()
      setCurrentTime(now)
      setNextPayout((scheduledPayout) => {
        if (now < scheduledPayout) return scheduledPayout
        const completedCycles = Math.floor((now - scheduledPayout) / PENGIES_INTERVAL) + 1
        const newPayout = scheduledPayout + completedCycles * PENGIES_INTERVAL
        setPengies((balance) => {
          const newBalance = balance + completedCycles * PENGIES_PAYOUT
          localStorage.setItem('glacier-pengies', String(newBalance))
          return newBalance
        })
        localStorage.setItem('glacier-next-payout', String(newPayout))
        return newPayout
      })
    }

    refreshIncome()
    const interval = window.setInterval(refreshIncome, 60_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!hasLoadedLocalState.current) return
    saveLocalUserState({
      currentUser: { ...currentUser, pengies },
      dailyStudyHours,
      studyLengthMinutes,
      pausedApps: [...pausedApps],
      completedTasks: [...completedTasks],
      focusTasks,
      nextTaskId,
      darkMode,
    })
    localStorage.setItem('glacier-pengies', String(pengies))
    saveColonyState({
      bonusPenguins: stolenPenguins,
      viewedBonusPenguins: viewedStolenPenguins,
      removedPenguinNames,
    })
  }, [
    completedTasks,
    currentUser,
    dailyStudyHours,
    darkMode,
    focusTasks,
    nextTaskId,
    pausedApps,
    pengies,
    removedPenguinNames,
    stolenPenguins,
    studyLengthMinutes,
    viewedStolenPenguins,
  ])

  const payoutMinutes = Math.max(0, Math.ceil((nextPayout - currentTime) / 60_000))
  const payoutLabel = `${Math.floor(payoutMinutes / 60)}h ${payoutMinutes % 60}m`
  const toggleTask = (taskNumber: number) => {
    setCompletedTasks((current) => {
      const next = new Set(current)
      if (next.has(taskNumber)) next.delete(taskNumber)
      else next.add(taskNumber)
      return next
    })
  }

  const activeStoleNotification = notifications.find(
    (item): item is Extract<AppNotification, { type: 'stole' }> => item.type === 'stole',
  )
  const pendingTheft = activeStoleNotification
    ? {
        notificationId: activeStoleNotification.id,
        friendName: activeStoleNotification.friendName,
        penguinName: activeStoleNotification.penguinName,
      }
    : null

  const handleDismissNotification = (id: string) => {
    setNotifications((current) => current.filter((item) => item.id !== id))
  }

  if (icebergOpen) {
    return (
      <main className={darkMode ? 'dark-mode' : ''}>
        <IcebergFullscreen
          penguins={MY_PENGUIN_COLLECTION.filter(
            (penguin) => !removedPenguinNames.includes(penguin.name),
          )}
          darkMode={darkMode}
          onClose={() => setIcebergOpen(false)}
          pendingTheft={pendingTheft}
          onTheftAnimationComplete={handleDismissNotification}
        />
      </main>
    )
  }

  if (colonyViewerOpen) {
    return (
      <main className={darkMode ? 'dark-mode' : ''}>
        <ColonyViewer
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
                onSelectStoleNotification={() => {
                  setNotificationsOpen(false)
                  setIcebergOpen(true)
                }}
                onSelectVerificationNotification={() => {
                  setNotificationsOpen(false)
                  setVerificationOpen(true)
                }}
                onDismissNotification={handleDismissNotification}
                onClearAll={() => setNotifications([])}
              />
            )}
          </div>
        </header>

        {verificationOpen && (
          <ImageVerificationPopup
            darkMode={darkMode}
            stage={verificationStage}
            onClose={() => setVerificationOpen(false)}
            onChecked={() => setVerificationStage('decision')}
            onResolve={() => {
              setVerificationOpen(false)
              setNotifications((current) =>
                current.filter((item) => item.id !== 'notif-verification-1'),
              )
            }}
          />
        )}

        {activeNav === 'Focus' ? (
          <FocusPage
            focusTasks={focusTasks}
            nextTaskId={nextTaskId}
            onFocusTasksChange={setFocusTasks}
            onNextTaskIdChange={setNextTaskId}
            onSessionChange={setIsFocusSessionActive}
            onTaskToggle={(taskId, completed) => {
              const taskNumber =
                taskId <= TOTAL_DAILY_TASKS ? taskId : ((taskId - 1) % TOTAL_DAILY_TASKS) + 1
              setCompletedTasks((current) => {
                const next = new Set(current)
                if (completed) next.add(taskNumber)
                else next.delete(taskNumber)
                return next
              })
            }}
            pausedApps={pausedApps}
            sessionLengthMinutes={studyLengthMinutes}
          />
        ) : activeNav === 'Yoink a Friend' ? (
          <YoinkFriendPage
            darkMode={darkMode}
            friends={socialData.friends}
            onBack={() => setActiveNav('Home')}
            onYoinkSuccess={() => {
              setStolenPenguins((current) => current + 1)
              setReturnFogClearing(false)
              setReturnFogVisible(true)
              setActiveNav('Home')
            }}
          />
        ) : activeNav === 'Profile' ? (
          <SettingsPage
            dailyStudyHours={dailyStudyHours}
            data={{ ...socialData, currentUser: { ...currentUser, pengies } }}
            onDailyStudyHoursChange={setDailyStudyHours}
            onProfileChange={(updates) => setCurrentUser((prev) => ({ ...prev, ...updates }))}
            onStudyLengthChange={setStudyLengthMinutes}
            onPausedAppsChange={setPausedApps}
            pausedApps={pausedApps}
            studyLengthMinutes={studyLengthMinutes}
          />
        ) : (
          <>
            <section id="penguin-stage" className="penguin-stage">
              <ThreeGlacierScene
                darkMode={darkMode}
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
                    <span className="label">Pengies balance</span>
                    <strong>
                      {pengies.toLocaleString()} <small>Pengies</small>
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
                aria-expanded={rewardsOpen}
                aria-haspopup="dialog"
                className="quick-card quick-card-grid"
                onClick={() => setRewardsOpen(true)}
                type="button"
              >
                <span className="quick-icon">
                  <Icon name="check" size={27} />
                </span>
                <span>
                  <strong>Tasks for today</strong>
                  <small>{Math.max(TOTAL_DAILY_TASKS - completedTasks.size, 0)} ready</small>
                </span>
                <Icon name="chevron" size={15} />
              </button>

              <div
                className={`quick-card !gap-0 !p-0${yoinkUnlocked ? '' : ' grayscale-[.35]'}`}
              >
                <button
                  aria-label={`${yoinkUnlocked ? 'Lock' : 'Unlock'} Yoink a Friend`}
                  aria-pressed={yoinkUnlocked}
                  className={`quick-icon m-3 mr-0 shrink-0 transition hover:scale-105 ${
                    yoinkUnlocked ? '' : 'opacity-60'
                  }`}
                  onClick={() => setYoinkUnlocked((current) => !current)}
                  title={`${yoinkUnlocked ? 'Lock' : 'Unlock'} Yoink a Friend`}
                  type="button"
                >
                  <Icon name={yoinkUnlocked ? 'checkmark' : 'lock'} size={25} />
                </button>
                <button
                  className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-4 text-left ${
                    yoinkUnlocked ? '' : 'opacity-60'
                  }`}
                  onClick={() => setActiveNav('Yoink a Friend')}
                  type="button"
                >
                  <span className="min-w-0 flex-1">
                    <strong>Yoink a Friend</strong>
                    <small>Penguin steal · {yoinkUnlocked ? 'Unlocked' : 'Locked'}</small>
                  </span>
                  <Icon name="chevron" size={15} />
                </button>
              </div>
            </section>

            {rewardsOpen &&
              createPortal(
                <div
                  className={`fixed inset-0 z-[100] grid place-items-center bg-[#102d3b]/35 p-5 backdrop-blur-sm ${darkMode ? 'dark-mode' : ''}`}
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setRewardsOpen(false)
                  }}
                  role="presentation"
                >
                  <section
                    aria-labelledby="rewards-title"
                    aria-modal="true"
                    className={`relative min-h-[min(480px,70vh)] w-full max-w-2xl rounded-[36px] border ${darkMode ? 'border-[var(--line)]' : 'border-white/80'} bg-[var(--card)] p-7 text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)] after:absolute after:-bottom-5 after:left-16 after:size-12 after:rotate-45 after:rounded-br-xl after:bg-[var(--card)] sm:p-10`}
                    role="dialog"
                  >
                    <div className="relative z-10 flex items-center justify-between gap-5 border-b border-[var(--line)] pb-5">
                      <h2
                        className="font-[Manrope] text-3xl font-extrabold tracking-[-.04em]"
                        id="rewards-title"
                      >
                        Current Tasks
                      </h2>
                      <button
                        aria-label="Close Current Tasks"
                        className="grid size-11 place-items-center rounded-2xl border border-[var(--line)] bg-[var(--ice)] text-xl text-[var(--muted)] transition hover:scale-105 hover:text-[var(--ink)]"
                        onClick={() => setRewardsOpen(false)}
                        type="button"
                      >
                        ×
                      </button>
                    </div>
                    <div className="relative z-10 mt-6">
                      <TaskChecklist completedTasks={completedTasks} onToggleTask={toggleTask} />
                    </div>
                  </section>
                </div>,
                document.body,
              )}

            <div className="content-grid">
              <section className="panel streak-panel">
                <div className="panel-heading">
                  <span className="heading-icon warm">
                    <Icon name="flame" size={22} />
                  </span>
                  <h3>Daily task streak</h3>
                  <span className="streak-days">5 days</span>
                </div>
                <div className="mini-track streak-track">
                  <span style={{ width: '72%' }} />
                </div>
              </section>
            </div>

            <WeeklyLeaderboard data={{ ...socialData, currentUser: { ...currentUser, pengies } }} />

            <UsageContent darkMode={darkMode} />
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

      <nav className="bottom-nav" aria-label="Main navigation">
        {[
          navItems[0],
          { label: 'Focus', icon: 'timer' as IconName },
          { label: 'Profile', icon: 'user' as IconName },
        ].map((item) => (
          <button
            key={item.label}
            className={activeNav === item.label ? 'active' : ''}
            disabled={isFocusSessionActive && item.label !== 'Focus'}
            onClick={() => {
              if (!isFocusSessionActive || item.label === 'Focus') setActiveNav(item.label)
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
