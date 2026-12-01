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

export interface NotificationAccessStatus {
  available: boolean
  granted: boolean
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
  openNotificationSettings(): Promise<{ opened: boolean }>
  requestBatteryOptimizationExemption(): Promise<{ opened: boolean }>
  getNotificationAccess(): Promise<NotificationAccessStatus>
  requestNotificationAccess(): Promise<NotificationAccessStatus>
  startFocusTimerNotification(options: {
    remainingMinutes: number
    totalMinutes: number
  }): Promise<void>
  updateFocusTimerNotification(options: {
    remainingMinutes: number
    totalMinutes: number
  }): Promise<void>
  completeFocusTimerNotification(): Promise<void>
  cancelFocusTimerNotification(): Promise<void>
}

// Capacitor 8 proxy — the only door into the native Glacier plugin.
// Do NOT call window.Glacier; Capacitor 8 never creates that global.
const Glacier = registerPlugin<GlacierPlugin>('Glacier')

const WEB_FALLBACK: PlatformInfo = { platform: 'web', sdkVersion: null, model: null }
let browserFocusNotification: Notification | null = null
let browserNotificationPermissionRequest: Promise<NotificationPermission> | null = null

export async function requestFocusTimerNotificationPermission(): Promise<void> {
  if (Capacitor.isNativePlatform()) return
  if (typeof window === 'undefined' || !('Notification' in window)) return

  if (Notification.permission === 'default') {
    browserNotificationPermissionRequest ??= Notification.requestPermission().finally(() => {
      browserNotificationPermissionRequest = null
    })
    await browserNotificationPermissionRequest
  }
  if (Notification.permission !== 'granted') {
    throw new Error('Allow notifications to receive focus timer alerts.')
  }
}

async function showBrowserFocusNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return

  await requestFocusTimerNotificationPermission()

  browserFocusNotification?.close()
  browserFocusNotification = new Notification(title, {
    body,
    tag: 'glacier-focus-timer',
    silent: true,
  })
}

export async function startFocusTimerNotification(
  remainingMinutes: number,
  totalMinutes: number,
): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Glacier.startFocusTimerNotification({ remainingMinutes, totalMinutes })
    return
  }
  await showBrowserFocusNotification(
    'Glacier focus timer',
    `${remainingMinutes} / ${totalMinutes} minutes remaining`,
  )
}

export async function updateFocusTimerNotification(
  remainingMinutes: number,
  totalMinutes: number,
): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Glacier.updateFocusTimerNotification({ remainingMinutes, totalMinutes })
    return
  }
  await showBrowserFocusNotification(
    'Glacier focus timer',
    `${remainingMinutes} / ${totalMinutes} minutes remaining`,
  )
}

export async function completeFocusTimerNotification(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Glacier.completeFocusTimerNotification()
    return
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return
  browserFocusNotification?.close()
  browserFocusNotification = null
  await showBrowserFocusNotification('Focus session complete', 'Your focus timer is done.')
}

export async function cancelFocusTimerNotification(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Glacier.cancelFocusTimerNotification()
    return
  }
  browserFocusNotification?.close()
  browserFocusNotification = null
}

export async function openFocusTimerNotificationSettings(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const { opened } = await Glacier.openNotificationSettings()
    return opened
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission === 'default') await Notification.requestPermission()
  return Notification.permission === 'granted'
}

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

export async function getNotificationAccess(): Promise<NotificationAccessStatus> {
  if (Capacitor.isNativePlatform()) return await Glacier.getNotificationAccess()
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { available: false, granted: false }
  }
  return { available: true, granted: Notification.permission === 'granted' }
}

export async function requestNotificationAccess(): Promise<NotificationAccessStatus> {
  if (Capacitor.isNativePlatform()) return await Glacier.requestNotificationAccess()
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { available: false, granted: false }
  }
  if (Notification.permission === 'default') await Notification.requestPermission()
  return { available: true, granted: Notification.permission === 'granted' }
}
