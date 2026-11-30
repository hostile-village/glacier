'use client'

import {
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
import {
  MY_PENGUIN_COLLECTION,
  type CollectionPenguin,
} from './IcebergFullscreen'
import { NotificationsPopover, type AppNotification } from './NotificationsPopover'
import { ThreeGlacierScene } from './ThreeGlacierScene'
import {
  DEFAULT_CURRENT_USER,
  INITIAL_FOCUS_TASKS,
  loadLocalUserState,
  saveLocalUserState,
  type FocusTask,
} from '@/lib/local-profile'
import type { SocialData, SocialUser } from '@/lib/social-types'
import { getItem, setItem } from '@/lib/storage'
import { loadPenguinCollection, savePenguinCollection } from '@/lib/penguins'
import {
  MAX_APP_LIMIT_MINUTES,
  MIN_APP_LIMIT_MINUTES,
  clampLimitMinutes,
  loadAppLimits,
  loadFocusPauseApps,
  saveAppLimits,
  saveFocusPauseApps,
  setFocusSessionActive,
} from '@/lib/storage'
import {
  LimitRequestError,
  NETWORK_ERROR_MESSAGE,
  checkLimitRequestStatus,
  checkFocusPauseRequestStatus,
  createLimitRequestMessage,
  createFocusPauseRequestMessage,
  formatLimitTarget,
  isWeakenedLimit,
  loadPendingLimitRequests,
  loadPendingFocusPauseRequests,
  savePendingLimitRequests,
  savePendingFocusPauseRequests,
  createTaskRewardRequest,
  loadPendingTaskRewardRequest,
  savePendingTaskRewardRequest,
  submitTaskRewardRequest,
  checkTaskRewardRequestStatus,
  submitLimitRequest,
  submitFocusPauseRequest,
  type PendingFocusPauseRequest,
  type PendingFocusPauseRequests,
  type PendingLimitRequest,
  type PendingLimitRequests,
  type PendingTaskRewardRequest,
} from '@/lib/app-limit-accountability'
import { getAppCatalog, getUsageData, getWhitelist, openUsageAccessSettings } from '@/lib/capacitor'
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
  rewardStatus,
  rewardError,
  onRetryReward,
}: {
  completedTasks: Set<number>
  onToggleTask: (taskNumber: number) => void
  rewardStatus: 'idle' | 'pending' | 'rejected' | 'approved' | 'error'
  rewardError: string | null
  onRetryReward: () => void
}) {
  const allCompleted = completedTasks.size === TOTAL_DAILY_TASKS
  const rewardMessage = !allCompleted
    ? null
    : rewardStatus === 'approved'
      ? 'You got a penguin!'
      : rewardStatus === 'rejected'
        ? 'Reward request rejected.'
        : rewardStatus === 'error'
          ? rewardError ?? 'Reward request failed.'
          : 'Waiting for penguin approval…'

  return (
    <div>
      <div
        className={`mb-5 grid items-center gap-5 rounded-[24px] border border-[var(--line)] bg-[var(--ice)] px-5 py-4 text-[var(--blue-dark)] ${
          allCompleted ? 'grid-cols-[128px_1fr]' : 'grid-cols-[96px_1fr]'
        }`}
      >
        <TaskPenguinProgress completed={completedTasks.size} />
        {rewardMessage && (
          <div>
            <p className="font-[Manrope] text-base font-extrabold leading-6 text-[var(--ink)]">
              {rewardMessage}
            </p>
            {(rewardStatus === 'rejected' || rewardStatus === 'error') && (
              <button
                type="button"
                className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-2 text-xs font-extrabold text-[var(--ink)]"
                onClick={onRetryReward}
              >
                Retry reward request
              </button>
            )}
          </div>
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

const sessionTaskScheduleLabel = (task: ScheduledFocusTask) =>
  `${task.scheduledMinutes} min focus time`

function FocusPage({
  focusTasks,
  nextTaskId,
  onFocusTasksChange,
  onNextTaskIdChange,
  onSessionChange,
  onTaskToggle,
  onOpenAppLimits,
  sessionActive,
  sessionLengthMinutes,
}: {
  focusTasks: FocusTask[]
  nextTaskId: number
  onFocusTasksChange: Dispatch<SetStateAction<FocusTask[]>>
  onNextTaskIdChange: Dispatch<SetStateAction<number>>
  onSessionChange: (active: boolean) => void
  onTaskToggle: (taskId: number, completed: boolean) => void
  onOpenAppLimits: () => void
  sessionActive: boolean
  sessionLengthMinutes: number
}) {
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [isRunning, setIsRunning] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null)
  const [editingTaskTitle, setEditingTaskTitle] = useState('')
  const [editingTaskEstimate, setEditingTaskEstimate] = useState('')
  const [editingTaskDueDate, setEditingTaskDueDate] = useState('')
  const [isSessionActive, setIsSessionActive] = useState(sessionActive)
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
    if (sessionActive) {
      setIsSessionActive(true)
      setIsRunning(true)
    }
  }, [sessionActive])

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
}: {
  darkMode: boolean
  whitelist: Whitelist
  openEditorRequest: number
}) {
  const [isUsageExpanded, setIsUsageExpanded] = useState(false)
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
    if (openEditorRequest > 0) {
      setIsUsageExpanded(true)
      setLimitsModalOpen(true)
    }
  }, [openEditorRequest])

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
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000)
  }

  const updateAppLimit = (packageName: string, nextMinutes: number | null) => {
    if (pendingLimitRequests[packageName]) return
    setDraftLimit({
      packageName,
      minutes: nextMinutes === null ? null : clampLimitMinutes(nextMinutes),
    })
  }

  const applyAppLimit = (packageName: string, nextMinutes: number | null) => {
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

    const app = catalog.find((item) => item.packageName === packageName)
    const request: PendingLimitRequest = {
      packageName,
      appName: app?.label ?? packageName,
      currentLimit: currentMinutes,
      targetLimit: target,
      message: createLimitRequestMessage(app?.label ?? packageName, currentMinutes, target),
      submittedAt: Date.now(),
      lastStatusError: null,
    }

    void submitLimitRequest(request)
      .then(() => {
        setPendingLimitRequests((previous) => {
          const updated = { ...previous, [packageName]: request }
          void savePendingLimitRequests(updated)
          return updated
        })
        showToast('Request submitted. Pending admin approval.', 'success')
      })
      .catch((error: unknown) => {
        if (error instanceof LimitRequestError) {
          showToast(`${error.code} — ${error.message}`, 'error')
        } else {
          showToast(`NETWORK_ERROR — ${NETWORK_ERROR_MESSAGE}`, 'error')
        }
      })
  }

  const updateFocusPause = (packageName: string, enabled: boolean) => {
    if (pendingFocusPauseRequests[packageName]) return
    if (enabled) {
      const next = { ...focusPauseApps, [packageName]: true }
      setFocusPauseApps(next)
      void saveFocusPauseApps(next)
      return
    }
    if (!focusPauseApps[packageName]) return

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
    }
    void submitFocusPauseRequest(request)
      .then(() => {
        setPendingFocusPauseRequests((previous) => {
          const updated = { ...previous, [packageName]: request }
          void savePendingFocusPauseRequests(updated)
          return updated
        })
        showToast('Focus-pause disable request submitted. Pending approval.', 'success')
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
      <div className="usage-summary cursor-pointer" id="total-screen-time" onClick={expandUsage}>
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
              <span className="text-[10px] text-[var(--muted)]">Today · {totalAppCount} apps</span>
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
                    limit === null
                      ? Math.min(Math.round((app.minutes / 120) * 100), 100)
                      : percentage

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
                  + {moreCount} more apps not shown
                </div>
              )}
            </>
          )}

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
              className={`flex max-h-[85vh] w-full min-w-0 max-w-xl flex-col overflow-hidden rounded-[30px] border ${darkMode ? 'border-[var(--line)]' : 'border-white/80'} bg-[var(--card)] text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)]`}
              role="dialog"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-5 sm:gap-4 sm:px-6">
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
                      ? 'Adjust this app’s daily limit, then press Done or Back to apply it.'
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
                    <div className="grid min-w-0 gap-5 px-4 py-5 sm:px-6">
                      <button
                        className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--ice)] px-3 py-1.5 font-[Manrope] text-[11px] font-bold text-[var(--blue-dark)] transition hover:border-cyan-400"
                        onClick={commitSelectedLimit}
                        type="button"
                      >
                        ← Back to all apps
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
                                  Waiting for admin approval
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
                                        updateFocusPause(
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
                                        Waiting for admin approval to disable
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
                  <div className="border-b border-[var(--line)] px-4 py-3.5 sm:px-6">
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

                  <div className="grid min-w-0 gap-2 overflow-y-auto px-4 py-4 sm:px-6">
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

              <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-4 sm:px-6">
                {selectedLimitApp && isWhitelisted(selectedLimitApp.packageName, whitelist) && (
                  <span />
                )}
                <button
                  className="rounded-xl bg-[#113f51] px-4 py-2 font-[Manrope] text-xs font-bold text-white transition hover:opacity-90 ml-auto"
                  onClick={selectedLimitApp ? commitSelectedLimit : closeLimitsModal}
                  type="button"
                >
                  Done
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
  const [challengeStarted, setChallengeStarted] = useState(false)
  const [rewardsOpen, setRewardsOpen] = useState(false)
  const [completedTasks, setCompletedTasks] = useState<Set<number>>(() => new Set())
  const [penguins, setPenguins] = useState<CollectionPenguin[]>(MY_PENGUIN_COLLECTION)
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
  const [openEditorRequest, setOpenEditorRequest] = useState(0)
  const [studyLengthMinutes, setStudyLengthMinutes] = useState(60)
  const [whitelist, setWhitelist] = useState<Whitelist>(EMPTY_WHITELIST)
  const [taskRewardRequest, setTaskRewardRequest] =
    useState<PendingTaskRewardRequest | null>(null)
  const [taskRewardStatus, setTaskRewardStatus] =
    useState<'idle' | 'pending' | 'rejected' | 'approved' | 'error'>('idle')
  const [taskRewardError, setTaskRewardError] = useState<string | null>(null)
  const [keyboardOpen, setKeyboardOpen] = useState(false)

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
    studyLengthMinutes,
  ])

  const payoutMinutes = Math.max(0, Math.ceil((nextPayout - currentTime) / 60_000))
  const payoutLabel = `${Math.floor(payoutMinutes / 60)}h ${payoutMinutes % 60}m`
  const awardingCycles = useRef(new Set<string>())

  const awardTaskReward = async (request: PendingTaskRewardRequest) => {
    if (request.rewarded || awardingCycles.current.has(request.cycleId)) return
    awardingCycles.current.add(request.cycleId)
    try {
      const penguinId = `task-reward-${request.cycleId}`
      const collection = await loadPenguinCollection(MY_PENGUIN_COLLECTION)
      if (!collection.some((penguin) => penguin.id === penguinId)) {
        const rewardPenguin: CollectionPenguin = {
          id: penguinId,
          name: `Glacier ${collection.length + 1}`,
          role: 'Task Champion',
          daysOld: 0,
          pengiesRate: 8,
          accent: '#27a9ca',
          bodyTone: 'frost',
          accessory: 'scarf',
          facing: 'right',
        }
        await savePenguinCollection([...collection, rewardPenguin])
      }
      const refreshed = await loadPenguinCollection(MY_PENGUIN_COLLECTION)
      setPenguins(refreshed)
      const rewarded = { ...request, status: 'pending' as const, rewarded: true, lastStatusError: null }
      await savePendingTaskRewardRequest(rewarded)
      setTaskRewardRequest(rewarded)
      setTaskRewardStatus('approved')
      setTaskRewardError(null)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'The penguin reward could not be persisted.'
      setTaskRewardStatus('error')
      setTaskRewardError(message)
    } finally {
      awardingCycles.current.delete(request.cycleId)
    }
  }

  const retryTaskReward = () => {
    if (!taskRewardRequest || taskRewardRequest.rewarded) return
    const attemptId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${taskRewardRequest.cycleId}-${Date.now()}`
    const retry = createTaskRewardRequest(taskRewardRequest.cycleId, attemptId)
    setTaskRewardRequest(retry)
    setTaskRewardStatus('pending')
    setTaskRewardError(null)
    void (async () => {
      try {
        await savePendingTaskRewardRequest(retry)
        await submitTaskRewardRequest(retry)
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'The reward request could not be submitted.'
        const failed = { ...retry, status: 'rejected' as const, lastStatusError: message }
        setTaskRewardRequest(failed)
        setTaskRewardStatus('rejected')
        setTaskRewardError(message)
        await savePendingTaskRewardRequest(failed)
      }
    })()
  }

  useEffect(() => {
    let cancelled = false
    void loadPendingTaskRewardRequest().then((request) => {
      if (cancelled || !request) return
      setTaskRewardRequest(request)
      setTaskRewardStatus(request.rewarded ? 'approved' : request.status)
      setTaskRewardError(request.lastStatusError)
      if (request.rewarded) void awardTaskReward(request)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!taskRewardRequest || taskRewardRequest.rewarded) return
    let cancelled = false
    const poll = async () => {
      const result = await checkTaskRewardRequestStatus(taskRewardRequest)
      if (cancelled) return
      if (result.status === 'approved') {
        await awardTaskReward(taskRewardRequest)
        return
      }
      if (result.status === 'rejected') {
        const rejected = { ...taskRewardRequest, status: 'rejected' as const, lastStatusError: null }
        setTaskRewardRequest(rejected)
        setTaskRewardStatus('rejected')
        setTaskRewardError(null)
        await savePendingTaskRewardRequest(rejected)
        return
      }
      if (result.errorCode) {
        setTaskRewardStatus('error')
        setTaskRewardError(
          result.errorCode === 'NETWORK_ERROR'
            ? NETWORK_ERROR_MESSAGE
            : `Approval status check failed: ${result.errorCode}`,
        )
      }
    }
    void poll()
    const interval = window.setInterval(poll, 10_000)
    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [taskRewardRequest])
  const toggleTask = (taskNumber: number) => {
    const next = new Set(completedTasks)
    if (next.has(taskNumber)) next.delete(taskNumber)
    else next.add(taskNumber)
    setCompletedTasks(next)
    if (completedTasks.size < TOTAL_DAILY_TASKS && next.size === TOTAL_DAILY_TASKS) {
      const cycleId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      const attemptId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${cycleId}-${Date.now()}`
      const request = createTaskRewardRequest(cycleId, attemptId)
      setTaskRewardRequest(request)
      setTaskRewardStatus('pending')
      setTaskRewardError(null)
      void (async () => {
        try {
          await savePendingTaskRewardRequest(request)
          await submitTaskRewardRequest(request)
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'The reward request could not be submitted.'
          setTaskRewardStatus('error')
          setTaskRewardError(message)
          const visibleRequest = { ...request, lastStatusError: message }
          setTaskRewardRequest(visibleRequest)
          await savePendingTaskRewardRequest(visibleRequest)
        }
      })()
    }
  }

  const handleDismissNotification = (id: string) => {
    setNotifications((current) => current.filter((item) => item.id !== id))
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

        <div className={activeNav === 'Focus' ? 'block' : 'hidden'}>
          <FocusPage
            focusTasks={focusTasks}
            nextTaskId={nextTaskId}
            onFocusTasksChange={setFocusTasks}
            onNextTaskIdChange={setNextTaskId}
            onSessionChange={(active) => {
              setIsFocusSessionActive(active)
              void setFocusSessionActive(active)
            }}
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
            onOpenAppLimits={() => {
              setActiveNav('Home')
              setOpenEditorRequest((request) => request + 1)
            }}
            sessionActive={isFocusSessionActive}
            sessionLengthMinutes={studyLengthMinutes}
          />
        </div>
        {activeNav === 'Profile' ? (
          <SettingsPage
            data={{ ...socialData, currentUser: { ...currentUser, pengies } }}
            onProfileChange={(updates) => setCurrentUser((prev) => ({ ...prev, ...updates }))}
            onStudyLengthChange={setStudyLengthMinutes}
            studyLengthMinutes={studyLengthMinutes}
          />
        ) : activeNav === 'Home' ? (
          <>
            <section id="penguin-stage" className="penguin-stage">
              <ThreeGlacierScene darkMode={darkMode} penguinCount={penguins.length} />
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
              {[
                [
                  'check',
                  'Tasks for today',
                  `${Math.max(TOTAL_DAILY_TASKS - completedTasks.size, 0)} ready`,
                ],
              ].map(([icon, title, caption]) => (
                <button
                  className="quick-card quick-card-grid"
                  key={title}
                  onClick={() => {
                    if (title === 'Tasks for today') {
                      setRewardsOpen(true)
                    }
                  }}
                  aria-expanded={title === 'Tasks for today' ? rewardsOpen : undefined}
                  aria-haspopup={title === 'Tasks for today' ? 'dialog' : undefined}
                >
                  <span className="quick-icon">
                    <Icon name={icon as IconName} size={27} />
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <small>{caption}</small>
                  </span>
                  <Icon name="chevron" size={15} />
                </button>
              ))}
            </section>

            {rewardsOpen &&
              createPortal(
                <div
                  className={`fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-[#102d3b]/35 p-5 backdrop-blur-sm ${darkMode ? 'dark-mode' : ''}`}
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setRewardsOpen(false)
                  }}
                  role="presentation"
                >
                  <section
                    aria-labelledby="rewards-title"
                    aria-modal="true"
                    className={`relative flex max-h-[calc(100dvh-2.5rem)] min-h-[min(480px,70vh)] min-w-0 w-full max-w-2xl flex-col rounded-[36px] border ${darkMode ? 'border-[var(--line)]' : 'border-white/80'} bg-[var(--card)] p-7 text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)] after:absolute after:-bottom-5 after:left-16 after:size-12 after:rotate-45 after:rounded-br-xl after:bg-[var(--card)] sm:p-10`}
                    role="dialog"
                  >
                    <div className="relative z-10 flex shrink-0 items-center justify-between gap-5 border-b border-[var(--line)] pb-5">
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
                    <div className="relative z-10 mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain">
                      <TaskChecklist
                        completedTasks={completedTasks}
                        onToggleTask={toggleTask}
                        rewardStatus={taskRewardStatus}
                        rewardError={taskRewardError}
                        onRetryReward={retryTaskReward}
                      />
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
                  <h3>Daily task streak (dummy data)</h3>
                  <span className="streak-days">5 days</span>
                </div>
                <div className="mini-track streak-track">
                  <span style={{ width: '72%' }} />
                </div>
              </section>
            </div>

            <WeeklyLeaderboard data={{ ...socialData, currentUser: { ...currentUser, pengies } }} />

            <UsageContent
              darkMode={darkMode}
              whitelist={whitelist}
              openEditorRequest={openEditorRequest}
            />
          </>
        ) : null}
      </section>
      {verificationOpen && (
        <ImageVerificationPopup
          darkMode={darkMode}
          stage={verificationStage}
          onClose={() => setVerificationOpen(false)}
          onChecked={() => setVerificationStage('decision')}
          onResolve={() => {
            setVerificationOpen(false)
            setVerificationStage('request')
            setNotifications((current) =>
              current.filter((item) => item.type !== 'verification'),
            )
          }}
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
