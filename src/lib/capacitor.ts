import { Capacitor, registerPlugin } from '@capacitor/core'
import type { CatalogApp, UsageSummary, WeeklyUsageSummary } from './usage'

export interface PlatformInfo {
  platform: string
  sdkVersion: number | null
  model: string | null
}

export interface WatcherStatus {
  running: boolean
  overlayPermission: boolean
  usageAccess: boolean
  batteryOptimizationExempt: boolean
}

export interface GlacierPlugin {
  getPlatformInfo(): Promise<PlatformInfo>
  getUsageStats(): Promise<UsageSummary>
  getWeeklyUsageStats(): Promise<WeeklyUsageSummary>
  getWhitelist(): Promise<{ packages: string[] }>
  getAppCatalog(): Promise<{ apps: CatalogApp[] }>
  startWatcher(): Promise<{ started: boolean }>
  getWatcherStatus(): Promise<WatcherStatus>
  openOverlaySettings(): Promise<{ opened: boolean }>
  openUsageAccessSettings(): Promise<{ opened: boolean }>
  requestBatteryOptimizationExemption(): Promise<{ opened: boolean }>
}

// Capacitor 8 proxy — the only door into the native Glacier plugin.
// Do NOT call window.Glacier; Capacitor 8 never creates that global.
const Glacier = registerPlugin<GlacierPlugin>('Glacier')

const WEB_FALLBACK: PlatformInfo = { platform: 'web', sdkVersion: null, model: null }

export async function getPlatformInfo(): Promise<PlatformInfo> {
  if (!Capacitor.isNativePlatform()) return WEB_FALLBACK
  try {
    return await Glacier.getPlatformInfo()
  } catch {
    return WEB_FALLBACK
  }
}

export async function getUsageData(): Promise<UsageSummary> {
  if (!Capacitor.isNativePlatform()) {
    return { granted: false, totalMinutes: 0, totalAppCount: 0, apps: [] }
  }
  return await Glacier.getUsageStats()
}

export async function getWeeklyUsageData(): Promise<WeeklyUsageSummary> {
  if (!Capacitor.isNativePlatform()) return { granted: false, apps: [] }
  return await Glacier.getWeeklyUsageStats()
}

/**
 * The never-pause whitelist (AppWatcherService.UNBLOCKABLE_PACKAGES plus the
 * resolved launcher), hydrated from Kotlin on app launch. Empty on web —
 * there is no watcher there, so nothing is protected.
 */
export async function getWhitelist(): Promise<{ packages: string[] }> {
  if (!Capacitor.isNativePlatform()) return { packages: [] }
  try {
    return await Glacier.getWhitelist()
  } catch {
    return { packages: [] }
  }
}

/**
 * The launcher-visible app catalog for the limit editor. On device this is
 * the real queryIntentActivities list from getAppCatalog; off-device the
 * preview shows an obviously-fake list (decision 13 of the limits plan) so
 * nobody mistakes it for a real registry.
 */
const WEB_CATALOG_FALLBACK: CatalogApp[] = ['app 1', 'app 2', 'app 3'].map((label, index) => ({
  packageName: `preview.app.${index + 1}`,
  label,
  whitelisted: false,
  todayMinutes: 0,
}))

export async function getAppCatalog(): Promise<CatalogApp[]> {
  if (!Capacitor.isNativePlatform()) return WEB_CATALOG_FALLBACK
  try {
    const { apps } = await Glacier.getAppCatalog()
    return apps
  } catch {
    return WEB_CATALOG_FALLBACK
  }
}

export async function getWatcherStatus(): Promise<WatcherStatus> {
  if (!Capacitor.isNativePlatform()) {
    return {
      running: false,
      overlayPermission: false,
      usageAccess: false,
      batteryOptimizationExempt: false,
    }
  }
  try {
    return await Glacier.getWatcherStatus()
  } catch {
    return {
      running: false,
      overlayPermission: false,
      usageAccess: false,
      batteryOptimizationExempt: false,
    }
  }
}

export async function startWatcher(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const { started } = await Glacier.startWatcher()
    return started
  } catch {
    return false
  }
}

export async function openOverlaySettings(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const { opened } = await Glacier.openOverlaySettings()
    return opened
  } catch {
    return false
  }
}

export async function openUsageAccessSettings(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const { opened } = await Glacier.openUsageAccessSettings()
    return opened
  } catch {
    return false
  }
}

export async function requestBatteryOptimizationExemption(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const { opened } = await Glacier.requestBatteryOptimizationExemption()
    return opened
  } catch {
    return false
  }
}
