import { getItem, setItemStrict } from './storage'

export const FOCUS_REWARD_PROGRESS_STORAGE_KEY = 'glacier_focus_reward_progress_v1'
export const MINUTES_PER_FOCUS_REWARD = 60
export const SECONDS_PER_FOCUS_REWARD = MINUTES_PER_FOCUS_REWARD * 60

export type FocusWorkSession = {
  id: string
  startedAt: number
  seconds: number
}

export type FocusRewardProgress = {
  totalSeconds: number
  sessions: FocusWorkSession[]
}

export const EMPTY_FOCUS_REWARD_PROGRESS: FocusRewardProgress = {
  totalSeconds: 0,
  sessions: [],
}

export function parseFocusRewardProgress(raw: string | null | undefined): FocusRewardProgress {
  if (!raw) return EMPTY_FOCUS_REWARD_PROGRESS

  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return EMPTY_FOCUS_REWARD_PROGRESS
    }

    const data = parsed as Record<string, unknown>
    const sessions = Array.isArray(data.sessions)
      ? data.sessions.filter(
          (session): session is FocusWorkSession =>
            typeof session === 'object' &&
            session !== null &&
            typeof session.id === 'string' &&
            typeof session.startedAt === 'number' &&
            Number.isFinite(session.startedAt) &&
            typeof session.seconds === 'number' &&
            Number.isInteger(session.seconds) &&
            session.seconds >= 0,
        )
      : []

    return {
      totalSeconds:
        typeof data.totalSeconds === 'number' &&
        Number.isInteger(data.totalSeconds) &&
        data.totalSeconds >= 0
          ? data.totalSeconds
          : EMPTY_FOCUS_REWARD_PROGRESS.totalSeconds,
      sessions,
    }
  } catch {
    return EMPTY_FOCUS_REWARD_PROGRESS
  }
}

export function recordFocusWork(
  progress: FocusRewardProgress,
  session: Pick<FocusWorkSession, 'id' | 'startedAt'>,
  seconds: number,
): FocusRewardProgress {
  if (!Number.isInteger(seconds) || seconds <= 0) return progress

  const existingSession = progress.sessions.find((item) => item.id === session.id)
  const sessions = existingSession
    ? progress.sessions.map((item) =>
        item.id === session.id ? { ...item, seconds: item.seconds + seconds } : item,
      )
    : [...progress.sessions, { ...session, seconds }]

  return {
    totalSeconds: progress.totalSeconds + seconds,
    sessions,
  }
}

export async function loadFocusRewardProgress(): Promise<FocusRewardProgress> {
  return parseFocusRewardProgress(await getItem(FOCUS_REWARD_PROGRESS_STORAGE_KEY))
}

export async function saveFocusRewardProgress(progress: FocusRewardProgress): Promise<void> {
  await setItemStrict(FOCUS_REWARD_PROGRESS_STORAGE_KEY, JSON.stringify(progress))
}
