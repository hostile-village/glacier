import type { FriendView, SocialData, SocialUser } from '@/lib/social-types'
import { getItem, setItem } from '@/lib/storage'

export type FocusTask = {
  id: number
  title: string
  estimateMinutes: number | null
  dueDate: string
  spentMinutes: number
}

export const DEFAULT_CURRENT_USER: SocialUser = {
  id: 'local-user',
  name: 'Name',
  username: 'name',
  avatarColor: 'violet',
  leaderboardScore: 1420,
  pengies: 3240,
}

export const DUMMY_FRIENDS: FriendView[] = [
  {
    id: 'dummy-friend-1',
    friendshipId: 'dummy-friendship-1',
    name: 'Maya Chen',
    username: 'mayachen',
    avatarColor: 'coral',
    leaderboardScore: 1840,
    pengies: 4120,
    rank: 1,
  },
  {
    id: 'dummy-friend-2',
    friendshipId: 'dummy-friendship-2',
    name: 'Leo Park',
    username: 'leopark',
    avatarColor: 'blue',
    leaderboardScore: 1590,
    pengies: 3560,
    rank: 2,
  },
  {
    id: 'dummy-friend-3',
    friendshipId: 'dummy-friendship-3',
    name: 'Chloe Bennett',
    username: 'chloeb',
    avatarColor: 'green',
    leaderboardScore: 1210,
    pengies: 2890,
    rank: 3,
  },
  {
    id: 'dummy-friend-4',
    friendshipId: 'dummy-friendship-4',
    name: 'Samira Patel',
    username: 'samirap',
    avatarColor: 'gold',
    leaderboardScore: 980,
    pengies: 2150,
    rank: 4,
  },
]

export const DUMMY_SUGGESTIONS: SocialUser[] = [
  {
    id: 'dummy-suggestion-1',
    name: 'Julian Vance',
    username: 'julianv',
    avatarColor: 'blue',
    leaderboardScore: 1120,
    pengies: 2400,
  },
  {
    id: 'dummy-suggestion-2',
    name: 'Tessa Nguyen',
    username: 'tessan',
    avatarColor: 'green',
    leaderboardScore: 1340,
    pengies: 3010,
  },
]

export const DUMMY_SOCIAL_DATA: SocialData = {
  currentUser: DEFAULT_CURRENT_USER,
  friends: DUMMY_FRIENDS,
  friendRequests: [],
  reviewRequests: [],
  suggestions: DUMMY_SUGGESTIONS,
}

export const INITIAL_FOCUS_TASKS: FocusTask[] = [
  { id: 1, title: 'Outline the project brief', estimateMinutes: 10, dueDate: '', spentMinutes: 0 },
  { id: 2, title: 'Review today’s priorities', estimateMinutes: 10, dueDate: '', spentMinutes: 0 },
  {
    id: 3,
    title: 'Prepare notes for the next session',
    estimateMinutes: 5,
    dueDate: '',
    spentMinutes: 0,
  },
]

export type LocalUserState = {
  currentUser: SocialUser
  dailyStudyHours: number
  studyLengthMinutes: number
  pausedApps: string[]
  completedTasks: number[]
  focusTasks: FocusTask[]
  nextTaskId: number
  darkMode: boolean
}

export const DEFAULT_LOCAL_USER_STATE: LocalUserState = {
  currentUser: DEFAULT_CURRENT_USER,
  dailyStudyHours: 4,
  studyLengthMinutes: 60,
  pausedApps: ['Instagram', 'TikTok', 'Discord'],
  completedTasks: [],
  focusTasks: INITIAL_FOCUS_TASKS,
  nextTaskId: INITIAL_FOCUS_TASKS.length + 1,
  darkMode: false,
}

export const LOCAL_USER_STORAGE_KEY = 'glacier_user_data_v1'

const VALID_AVATAR_COLORS = new Set(['violet', 'blue', 'coral', 'green', 'gold'])

export async function loadLocalUserState(): Promise<LocalUserState> {
  if (typeof window === 'undefined') return DEFAULT_LOCAL_USER_STATE

  try {
    const raw = await getItem(LOCAL_USER_STORAGE_KEY)
    if (!raw) return DEFAULT_LOCAL_USER_STATE

    const parsed = JSON.parse(raw) as Partial<LocalUserState>
    const user = parsed.currentUser

    const currentUser: SocialUser = {
      id: typeof user?.id === 'string' && user.id ? user.id : DEFAULT_CURRENT_USER.id,
      name:
        typeof user?.name === 'string' && user.name.trim()
          ? user.name.slice(0, 60)
          : DEFAULT_CURRENT_USER.name,
      username:
        typeof user?.username === 'string' && user.username.trim()
          ? user.username.trim().toLowerCase().slice(0, 40)
          : DEFAULT_CURRENT_USER.username,
      avatarColor:
        typeof user?.avatarColor === 'string' && VALID_AVATAR_COLORS.has(user.avatarColor)
          ? user.avatarColor
          : DEFAULT_CURRENT_USER.avatarColor,
      leaderboardScore:
        typeof user?.leaderboardScore === 'number' &&
        Number.isFinite(user.leaderboardScore) &&
        user.leaderboardScore >= 0
          ? user.leaderboardScore
          : DEFAULT_CURRENT_USER.leaderboardScore,
      pengies:
        typeof user?.pengies === 'number' && Number.isFinite(user.pengies) && user.pengies >= 0
          ? user.pengies
          : DEFAULT_CURRENT_USER.pengies,
    }

    const dailyStudyHours =
      typeof parsed.dailyStudyHours === 'number' &&
      Number.isFinite(parsed.dailyStudyHours) &&
      parsed.dailyStudyHours >= 4 &&
      parsed.dailyStudyHours <= 16
        ? parsed.dailyStudyHours
        : DEFAULT_LOCAL_USER_STATE.dailyStudyHours

    const studyLengthMinutes =
      typeof parsed.studyLengthMinutes === 'number' &&
      Number.isFinite(parsed.studyLengthMinutes) &&
      parsed.studyLengthMinutes >= 15 &&
      parsed.studyLengthMinutes <= 120
        ? parsed.studyLengthMinutes
        : DEFAULT_LOCAL_USER_STATE.studyLengthMinutes

    const pausedApps = Array.isArray(parsed.pausedApps)
      ? parsed.pausedApps.filter((item): item is string => typeof item === 'string')
      : DEFAULT_LOCAL_USER_STATE.pausedApps

    const completedTasks = Array.isArray(parsed.completedTasks)
      ? parsed.completedTasks.filter(
          (item): item is number => typeof item === 'number' && Number.isInteger(item),
        )
      : DEFAULT_LOCAL_USER_STATE.completedTasks

    const focusTasks = Array.isArray(parsed.focusTasks)
      ? parsed.focusTasks.filter(
          (task): task is FocusTask =>
            Boolean(task) &&
            typeof task.id === 'number' &&
            typeof task.title === 'string' &&
            (task.estimateMinutes === null || typeof task.estimateMinutes === 'number') &&
            typeof task.dueDate === 'string' &&
            typeof task.spentMinutes === 'number',
        )
      : DEFAULT_LOCAL_USER_STATE.focusTasks

    const maxTaskId = focusTasks.reduce((max, task) => Math.max(max, task.id), 0)
    const nextTaskId =
      typeof parsed.nextTaskId === 'number' &&
      Number.isInteger(parsed.nextTaskId) &&
      parsed.nextTaskId > maxTaskId
        ? parsed.nextTaskId
        : maxTaskId + 1

    const darkMode =
      typeof parsed.darkMode === 'boolean' ? parsed.darkMode : DEFAULT_LOCAL_USER_STATE.darkMode

    return {
      currentUser,
      dailyStudyHours,
      studyLengthMinutes,
      pausedApps,
      completedTasks,
      focusTasks,
      nextTaskId,
      darkMode,
    }
  } catch {
    return DEFAULT_LOCAL_USER_STATE
  }
}

export async function saveLocalUserState(state: LocalUserState): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    await setItem(LOCAL_USER_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage access errors
  }
}
