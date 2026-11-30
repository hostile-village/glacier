import { beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => new Map<string, string>())

vi.mock('../src/lib/storage', () => ({
  getItem: vi.fn(async (key: string) => storage.get(key) ?? null),
  setItemStrict: vi.fn(async (key: string, value: string) => {
    storage.set(key, value)
  }),
}))

import {
  EMPTY_FOCUS_REWARD_PROGRESS,
  FOCUS_REWARD_PROGRESS_STORAGE_KEY,
  loadFocusRewardProgress,
  parseFocusRewardProgress,
  recordFocusWork,
  saveFocusRewardProgress,
} from '../src/lib/focus-rewards'

describe('focus reward progress', () => {
  beforeEach(() => storage.clear())

  it('accumulates partial sessions to complete an hour of work', () => {
    const afterFirstSession = recordFocusWork(
      EMPTY_FOCUS_REWARD_PROGRESS,
      {
        id: 'session-1',
        startedAt: 100,
      },
      30 * 60 + 30,
    )
    const afterSecondSession = recordFocusWork(
      afterFirstSession,
      {
        id: 'session-2',
        startedAt: 200,
      },
      29 * 60 + 30,
    )

    expect(afterSecondSession.totalSeconds).toBe(60 * 60)
    expect(afterSecondSession.sessions.map((session) => session.seconds)).toEqual([
      30 * 60 + 30,
      29 * 60 + 30,
    ])
    expect(Math.floor(afterSecondSession.totalSeconds / (60 * 60))).toBe(1)
    expect(afterSecondSession.totalSeconds % (60 * 60)).toBe(0)
  })

  it('updates the existing session when additional minutes are logged', () => {
    const progress = recordFocusWork(
      EMPTY_FOCUS_REWARD_PROGRESS,
      {
        id: 'session-1',
        startedAt: 100,
      },
      10 * 60,
    )

    expect(recordFocusWork(progress, { id: 'session-1', startedAt: 100 }, 5 * 60)).toEqual({
      totalSeconds: 15 * 60,
      sessions: [{ id: 'session-1', startedAt: 100, seconds: 15 * 60 }],
    })
  })

  it('ignores malformed data and does not record invalid minute amounts', () => {
    expect(parseFocusRewardProgress('{invalid')).toEqual(EMPTY_FOCUS_REWARD_PROGRESS)
    expect(
      recordFocusWork(EMPTY_FOCUS_REWARD_PROGRESS, { id: 'session-1', startedAt: 100 }, 0),
    ).toBe(EMPTY_FOCUS_REWARD_PROGRESS)
  })

  it('persists and reloads progress through the storage adapter', async () => {
    const progress = recordFocusWork(
      EMPTY_FOCUS_REWARD_PROGRESS,
      {
        id: 'session-1',
        startedAt: 100,
      },
      42 * 60,
    )

    await saveFocusRewardProgress(progress)

    await expect(loadFocusRewardProgress()).resolves.toEqual(progress)
    expect(JSON.parse(storage.get(FOCUS_REWARD_PROGRESS_STORAGE_KEY) ?? 'null')).toEqual(progress)
  })
})
