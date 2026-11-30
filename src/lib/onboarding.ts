import { getItem, setItemStrict } from './storage'

export const ONBOARDING_COMPLETED_STORAGE_KEY = 'glacier_onboarding_completed_v1'
export const ONBOARDING_ANSWERS_STORAGE_KEY = 'glacier_onboarding_answers_v1'

export type OnboardingAnswers = {
  focusGoal: string
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  return (await getItem(ONBOARDING_COMPLETED_STORAGE_KEY)) === 'true'
}

export async function saveOnboardingAnswers(answers: OnboardingAnswers): Promise<void> {
  await setItemStrict(ONBOARDING_ANSWERS_STORAGE_KEY, JSON.stringify(answers))
}

export async function loadOnboardingAnswers(): Promise<OnboardingAnswers> {
  const raw = await getItem(ONBOARDING_ANSWERS_STORAGE_KEY)
  if (!raw) return { focusGoal: '' }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed) ||
      !('focusGoal' in parsed) ||
      typeof parsed.focusGoal !== 'string'
    ) {
      return { focusGoal: '' }
    }
    return { focusGoal: parsed.focusGoal }
  } catch {
    return { focusGoal: '' }
  }
}

export async function markOnboardingCompleted(): Promise<void> {
  await setItemStrict(ONBOARDING_COMPLETED_STORAGE_KEY, 'true')
}
