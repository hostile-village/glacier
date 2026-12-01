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
  const preferenceKey = (key: string) => `CapacitorStorage.${key}`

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

  it('stores onboarding preferences and reads them back', async () => {
    await saveOnboardingAnswers({
      batteryOptimizationOffRequested: true,
      blockAllAppsInFocusMode: true,
      friendControlEnabled: true,
    })

    await expect(loadOnboardingAnswers()).resolves.toEqual({
      batteryOptimizationOffRequested: true,
      blockAllAppsInFocusMode: true,
      friendControlEnabled: true,
    })
    expect(store.get(preferenceKey(ONBOARDING_ANSWERS_STORAGE_KEY))).toBe(
      '{"batteryOptimizationOffRequested":true,"blockAllAppsInFocusMode":true,"friendControlEnabled":true}',
    )
  })

  it('defaults malformed or missing answers to empty answers', async () => {
    store.set(preferenceKey(ONBOARDING_ANSWERS_STORAGE_KEY), 'not json')
    await expect(loadOnboardingAnswers()).resolves.toEqual({
      batteryOptimizationOffRequested: false,
      blockAllAppsInFocusMode: false,
      friendControlEnabled: false,
    })
  })

  it('keeps old saved answers compatible', async () => {
    store.set(
      preferenceKey(ONBOARDING_ANSWERS_STORAGE_KEY),
      '{"focusGoal":"Finish my course project","batteryOptimizationOffRequested":true}',
    )
    await expect(loadOnboardingAnswers()).resolves.toEqual({
      batteryOptimizationOffRequested: true,
      blockAllAppsInFocusMode: false,
      friendControlEnabled: false,
    })
  })

  it('defaults friend control off for existing saved answers', async () => {
    store.set(
      preferenceKey(ONBOARDING_ANSWERS_STORAGE_KEY),
      '{"batteryOptimizationOffRequested":true}',
    )

    await expect(loadOnboardingAnswers()).resolves.toEqual({
      batteryOptimizationOffRequested: true,
      blockAllAppsInFocusMode: false,
      friendControlEnabled: false,
    })
  })

  it('tracks completion separately and defaults to incomplete', async () => {
    await expect(hasCompletedOnboarding()).resolves.toBe(false)

    await markOnboardingCompleted()

    await expect(hasCompletedOnboarding()).resolves.toBe(true)
    expect(store.get(preferenceKey(ONBOARDING_COMPLETED_STORAGE_KEY))).toBe('true')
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
