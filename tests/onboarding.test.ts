import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  hasCompletedOnboarding,
  loadOnboardingAnswers,
  markOnboardingCompleted,
  ONBOARDING_ANSWERS_STORAGE_KEY,
  ONBOARDING_COMPLETED_STORAGE_KEY,
  saveOnboardingAnswers,
} from '../src/lib/onboarding'

describe('onboarding storage', () => {
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('stores the focus goal and reads it back', async () => {
    await saveOnboardingAnswers({ focusGoal: 'Finish my course project' })

    await expect(loadOnboardingAnswers()).resolves.toEqual({
      focusGoal: 'Finish my course project',
    })
    expect(store.get(ONBOARDING_ANSWERS_STORAGE_KEY)).toBe(
      '{"focusGoal":"Finish my course project"}',
    )
  })

  it('defaults malformed or missing answers to an empty goal', async () => {
    store.set(ONBOARDING_ANSWERS_STORAGE_KEY, 'not json')
    await expect(loadOnboardingAnswers()).resolves.toEqual({ focusGoal: '' })
  })

  it('tracks completion separately and defaults to incomplete', async () => {
    await expect(hasCompletedOnboarding()).resolves.toBe(false)

    await markOnboardingCompleted()

    await expect(hasCompletedOnboarding()).resolves.toBe(true)
    expect(store.get(ONBOARDING_COMPLETED_STORAGE_KEY)).toBe('true')
  })

  it('does not report completion if the preference write fails', async () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: () => {
          throw new Error('storage unavailable')
        },
      },
    })

    await expect(markOnboardingCompleted()).rejects.toThrow('storage unavailable')
    await expect(hasCompletedOnboarding()).resolves.toBe(false)
  })
})
