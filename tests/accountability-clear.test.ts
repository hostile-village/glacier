import { beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => new Map<string, string>())

vi.mock('../src/lib/storage', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/lib/storage')>()
  return {
    ...original,
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      storage.set(key, value)
    },
  }
})

import {
  clearPendingAccountabilityRequests,
  PENDING_FOCUS_PAUSE_REQUESTS_STORAGE_KEY,
  PENDING_FRIEND_CONTROL_REQUEST_STORAGE_KEY,
  PENDING_LIMIT_REQUESTS_STORAGE_KEY,
  PENDING_PAUSE_COUNTDOWN_REQUEST_STORAGE_KEY,
  TASK_REWARD_REQUEST_STORAGE_KEY,
} from '../src/lib/app-limit-accountability'

const taskReward = {
  requestType: 'task_reward',
  cycleId: 'cycle-1',
  attemptId: 'attempt-1',
  completedTaskCount: 5,
  message: 'Task reward request',
  submittedAt: 123,
  rewarded: false,
  lastStatusError: null,
  submissionAttempts: 0,
  lastSubmissionError: null,
}

describe('clearPendingAccountabilityRequests', () => {
  beforeEach(() => storage.clear())

  it('clears local pending queues but preserves a resolved task reward request', async () => {
    storage.set(PENDING_LIMIT_REQUESTS_STORAGE_KEY, '{"com.example.app":{}}')
    storage.set(PENDING_FOCUS_PAUSE_REQUESTS_STORAGE_KEY, '{"com.example.app":{}}')
    storage.set(PENDING_FRIEND_CONTROL_REQUEST_STORAGE_KEY, '{"requestType":"friend_control"}')
    storage.set(PENDING_PAUSE_COUNTDOWN_REQUEST_STORAGE_KEY, '{"requestType":"pause_countdown"}')
    storage.set(
      TASK_REWARD_REQUEST_STORAGE_KEY,
      JSON.stringify({ ...taskReward, status: 'rejected' }),
    )

    await clearPendingAccountabilityRequests()

    expect(storage.get(PENDING_LIMIT_REQUESTS_STORAGE_KEY)).toBe('{}')
    expect(storage.get(PENDING_FOCUS_PAUSE_REQUESTS_STORAGE_KEY)).toBe('{}')
    expect(storage.get(PENDING_FRIEND_CONTROL_REQUEST_STORAGE_KEY)).toBe('')
    expect(storage.get(PENDING_PAUSE_COUNTDOWN_REQUEST_STORAGE_KEY)).toBe('')
    expect(JSON.parse(storage.get(TASK_REWARD_REQUEST_STORAGE_KEY)!)).toMatchObject({
      status: 'rejected',
    })
  })

  it('clears a pending task reward request', async () => {
    storage.set(
      TASK_REWARD_REQUEST_STORAGE_KEY,
      JSON.stringify({ ...taskReward, status: 'pending' }),
    )

    await clearPendingAccountabilityRequests()

    expect(storage.get(TASK_REWARD_REQUEST_STORAGE_KEY)).toBe('')
  })
})
