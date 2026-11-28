import { Capacitor, registerPlugin } from '@capacitor/core'
import type { UsageSummary } from './usage'

interface GlacierPlugin {
  getPlatformInfo: () => Promise<{ platform: string; sdkVersion: number; model: string }>
  getUsageStats: () => Promise<UsageSummary>
  openUsageAccessSettings: () => Promise<void>
}

// GlacierPlugin is registered natively via registerPlugin() in MainActivity
// (Capacitor 8). The JS proxy is only valid on native — keep every call behind
// Capacitor.isNativePlatform().
const Glacier = registerPlugin<GlacierPlugin>('Glacier')

export async function getPlatformInfo() {
  if (!Capacitor.isNativePlatform()) {
    return { platform: 'web', sdkVersion: null, model: null }
  }
  return await Glacier.getPlatformInfo()
}

export async function getUsageData(): Promise<UsageSummary> {
  if (!Capacitor.isNativePlatform()) {
    return { granted: false, totalMinutes: 0, totalAppCount: 0, apps: [] }
  }
  return await Glacier.getUsageStats()
}

export async function openUsageAccessSettings() {
  if (!Capacitor.isNativePlatform()) return
  await Glacier.openUsageAccessSettings()
}
