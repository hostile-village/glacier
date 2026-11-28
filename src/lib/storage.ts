import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'

function isServer(): boolean {
  return typeof window === 'undefined'
}

export async function getItem(key: string): Promise<string | null> {
  if (isServer()) return null
  if (Capacitor.isNativePlatform()) {
    const { value } = await Preferences.get({ key })
    return value ?? null
  }
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export async function setItem(key: string, value: string): Promise<void> {
  if (isServer()) return
  if (Capacitor.isNativePlatform()) {
    await Preferences.set({ key, value })
    return
  }
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore storage access errors
  }
}
