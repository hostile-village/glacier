import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'

export const PAUSE_SECONDS_STORAGE_KEY = 'glacier_pause_seconds'
export const DEFAULT_PAUSE_SECONDS = 20
export const MIN_PAUSE_SECONDS = 5
export const MAX_PAUSE_SECONDS = 300
export const PAUSE_SECONDS_STEP = 5

export function normalizePauseSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_PAUSE_SECONDS
  const steppedSeconds = Math.ceil(seconds / PAUSE_SECONDS_STEP) * PAUSE_SECONDS_STEP
  return Math.min(MAX_PAUSE_SECONDS, Math.max(MIN_PAUSE_SECONDS, steppedSeconds))
}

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
    if (key === 'glacier_penguins_v1') {
      throw new Error('Penguin collection could not be persisted')
    }
    // Other storage keys keep the existing best-effort behavior.
  }
}

export async function setItemStrict(key: string, value: string): Promise<void> {
  if (isServer()) throw new Error('Storage is unavailable during server rendering')
  if (Capacitor.isNativePlatform()) {
    await Preferences.set({ key, value })
    return
  }
  window.localStorage.setItem(key, value)
  if (window.localStorage.getItem(key) !== value) {
    throw new Error(`Storage value for "${key}" could not be persisted`)
  }
}

export async function clearGlacierData(): Promise<void> {
  if (isServer()) throw new Error('Storage is unavailable during server rendering')

  const isGlacierKey = (key: string) => key.startsWith('glacier_') || key.startsWith('glacier-')
  if (Capacitor.isNativePlatform()) {
    const { keys } = await Preferences.keys()
    await Promise.all(keys.filter(isGlacierKey).map((key) => Preferences.remove({ key })))
    return
  }

  const keys = Object.keys(window.localStorage).filter(isGlacierKey)
  for (const key of keys) window.localStorage.removeItem(key)
}

// ---------------------------------------------------------------------
// Per-app daily limits (limits-enforcement plan, decision 2/8/9/10).
// One JSON map under a versioned key, written by the web app and read
// directly from SharedPreferences by the native watcher on every check.
// ---------------------------------------------------------------------

export const APP_LIMITS_STORAGE_KEY = 'glacier_app_limits_v1'

/** Per-app daily limit in minutes, keyed by Android package name. */
export type AppLimits = Record<string, number | null>

export const MIN_APP_LIMIT_MINUTES = 5
export const MAX_APP_LIMIT_MINUTES = 240

/**
 * Validates stored JSON into a clean {@link AppLimits} map. Explicit JSON
 * null means "no limit"; anything the editor never writes (zero, negative,
 * fractional minutes, strings, booleans, arrays) is dropped.
 */
export function parseAppLimits(raw: string | null | undefined): AppLimits {
  if (!raw) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
  const limits: AppLimits = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (value === null) {
      limits[key] = null
    } else if (typeof value === 'number' && Number.isInteger(value) && value >= 1) {
      limits[key] = value
    }
  }
  return limits
}

/** Clamps a minutes value into the editable range; non-finite input falls back to the minimum. */
export function clampLimitMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return MIN_APP_LIMIT_MINUTES
  return Math.min(MAX_APP_LIMIT_MINUTES, Math.max(MIN_APP_LIMIT_MINUTES, minutes))
}

export async function loadAppLimits(): Promise<AppLimits> {
  return parseAppLimits(await getItem(APP_LIMITS_STORAGE_KEY))
}

/** Persists the whole limits map — auto-save on every editor change. */
export async function saveAppLimits(limits: AppLimits): Promise<void> {
  await setItem(APP_LIMITS_STORAGE_KEY, JSON.stringify(limits))
}

export async function saveAppLimitsStrict(limits: AppLimits): Promise<void> {
  await setItemStrict(APP_LIMITS_STORAGE_KEY, JSON.stringify(limits))
}

// ---------------------------------------------------------------------
// Per-app Focus pausing (package-name keyed, native-readable).
// ---------------------------------------------------------------------

export const FOCUS_PAUSE_APPS_STORAGE_KEY = 'glacier_focus_pause_apps_v1'
export const FOCUS_SESSION_ACTIVE_STORAGE_KEY = 'glacier_focus_session_active'

export type FocusPauseApps = Record<string, boolean>

export function parseFocusPauseApps(raw: string | null | undefined): FocusPauseApps {
  if (!raw) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
  const toggles: FocusPauseApps = {}
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value === 'boolean') toggles[key] = value
  }
  return toggles
}

export async function loadFocusPauseApps(): Promise<FocusPauseApps> {
  return parseFocusPauseApps(await getItem(FOCUS_PAUSE_APPS_STORAGE_KEY))
}

export async function saveFocusPauseApps(apps: FocusPauseApps): Promise<void> {
  await setItem(FOCUS_PAUSE_APPS_STORAGE_KEY, JSON.stringify(apps))
}

export async function setFocusSessionActive(active: boolean): Promise<void> {
  await setItem(FOCUS_SESSION_ACTIVE_STORAGE_KEY, active ? 'true' : 'false')
}
