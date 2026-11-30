'use client'

import { useEffect, useState } from 'react'
import GlacierApp from '@/components/GlacierApp'
import OnboardingQuestionnaire from '@/components/OnboardingQuestionnaire'
import { DUMMY_SOCIAL_DATA } from '@/lib/local-profile'
import { hasCompletedOnboarding } from '@/lib/onboarding'

type LaunchState = 'loading' | 'onboarding' | 'dashboard' | 'error'

export default function HomePage() {
  const [launchState, setLaunchState] = useState<LaunchState>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true

    async function checkOnboarding() {
      try {
        const completed = await hasCompletedOnboarding()
        if (active) setLaunchState(completed ? 'dashboard' : 'onboarding')
      } catch {
        if (active) setLaunchState('error')
      }
    }

    void checkOnboarding()
    return () => {
      active = false
    }
  }, [attempt])

  if (launchState === 'onboarding') return <OnboardingQuestionnaire step={1} />
  if (launchState === 'dashboard') return <GlacierApp socialData={DUMMY_SOCIAL_DATA} />

  if (launchState === 'error') {
    return (
      <main className="grid min-h-screen place-items-center bg-[#eefbfc] px-5 text-[#102d3b]">
        <section className="max-w-sm text-center">
          <p className="text-sm" role="alert">
            Glacier couldn’t check whether onboarding is complete. Please try again.
          </p>
          <button
            className="mt-4 rounded-xl bg-[#123f50] px-4 py-3 text-sm font-bold text-white"
            onClick={() => {
              setLaunchState('loading')
              setAttempt((current) => current + 1)
            }}
            type="button"
          >
            Retry
          </button>
        </section>
      </main>
    )
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#eefbfc] text-[#102d3b]">
      <p className="text-sm" role="status">
        Preparing Glacier…
      </p>
    </main>
  )
}
