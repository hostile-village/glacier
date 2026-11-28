import { Capacitor } from '@capacitor/core'

declare global {
  interface Window {
    Glacier?: {
      getPlatformInfo: () => Promise<{ platform: string; sdkVersion: number; model: string }>
    }
  }
}

export async function getPlatformInfo() {
  if (!Capacitor.isNativePlatform()) {
    return { platform: 'web', sdkVersion: null, model: null }
  }
  // @ts-ignore — Glacier plugin is registered natively
  return window.Glacier?.getPlatformInfo() ?? { platform: 'android', sdkVersion: null, model: null }
}
