import { getItem, setItemStrict } from './storage'

export const ONBOARDING_COMPLETED_STORAGE_KEY = 'glacier_onboarding_completed_v1'
export const ONBOARDING_ANSWERS_STORAGE_KEY = 'glacier_onboarding_answers_v1'

export type OnboardingAnswers = {
  batteryOptimizationOffRequested: boolean
  blockAllAppsInFocusMode: boolean
  friendControlEnabled: boolean
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  return (await getItem(ONBOARDING_COMPLETED_STORAGE_KEY)) === 'true'
}

export async function saveOnboardingAnswers(answers: OnboardingAnswers): Promise<void> {
  await setItemStrict(ONBOARDING_ANSWERS_STORAGE_KEY, JSON.stringify(answers))
}

export async function loadOnboardingAnswers(): Promise<OnboardingAnswers> {
  const raw = await getItem(ONBOARDING_ANSWERS_STORAGE_KEY)
  if (!raw) {
    return {
      batteryOptimizationOffRequested: false,
      blockAllAppsInFocusMode: false,
      friendControlEnabled: false,
    }
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {
        batteryOptimizationOffRequested: false,
        blockAllAppsInFocusMode: false,
        friendControlEnabled: false,
      }
    }
    return {
      batteryOptimizationOffRequested:
        'batteryOptimizationOffRequested' in parsed &&
        typeof parsed.batteryOptimizationOffRequested === 'boolean'
          ? parsed.batteryOptimizationOffRequested
          : false,
      blockAllAppsInFocusMode:
        'blockAllAppsInFocusMode' in parsed && typeof parsed.blockAllAppsInFocusMode === 'boolean'
          ? parsed.blockAllAppsInFocusMode
          : false,
      friendControlEnabled:
        'friendControlEnabled' in parsed && typeof parsed.friendControlEnabled === 'boolean'
          ? parsed.friendControlEnabled
          : false,
    }
  } catch {
    return {
      batteryOptimizationOffRequested: false,
      blockAllAppsInFocusMode: false,
      friendControlEnabled: false,
    }
  }
}

export async function markOnboardingCompleted(): Promise<void> {
  await setItemStrict(ONBOARDING_COMPLETED_STORAGE_KEY, 'true')
}
