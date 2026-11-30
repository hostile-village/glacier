import { clampLimitMinutes, type FocusPauseApps } from './storage'

export interface NativeUsageStat {
  appName: string
  packageName: string
  minutes: number
}

export interface WeeklyUsageStat {
  appName: string
  packageName: string
  /** Foreground minutes for each of the past seven local calendar days. */
  dailyMinutes: number[]
}

export interface UsageSummary {
  granted: boolean
  totalMinutes: number
  totalAppCount: number
  apps: NativeUsageStat[]
}

export interface WeeklyUsageSummary {
  granted: boolean
  apps: WeeklyUsageStat[]
}

/** One launcher-visible app as reported by the native Glacier plugin. */
export interface CatalogApp {
  packageName: string
  label: string
  whitelisted: boolean
  todayMinutes: number
}

export interface UsageRow {
  name: string
  packageName: string
  time: string
  minutes: number
  color: string
  mark: string
}

export interface AppUsageSuggestion {
  packageName: string
  label: string
  weeklyMinutes: number
  averageDailyMinutes: number
  suggestedDailyLimitMinutes: number
}

export const TOP_ROWS = 6

export function buildFocusPauseAppList(
  focusPauseApps: FocusPauseApps,
  catalog: CatalogApp[],
  blockAllAppsInFocusMode = false,
): CatalogApp[] {
  return catalog
    .filter(
      (app) =>
        !app.whitelisted && (blockAllAppsInFocusMode || focusPauseApps[app.packageName] === true),
    )
    .sort((a, b) => a.label.localeCompare(b.label))
}

const PALETTE = [
  '#ef799b',
  '#f26464',
  '#53bd8c',
  '#58a7dc',
  '#e9a458',
  '#47b87d',
  '#915ce6',
  '#3b82c4',
  '#e6635a',
  '#2b3240',
  '#845ec2',
  '#4b9be0',
]

/**
 * Deterministic palette color for an app, derived from its package name, so
 * the same app keeps the same color across usage rows and the limit editor
 * without a hardcoded registry.
 */
export function colorForPackage(packageName: string): string {
  let hash = 0
  for (let i = 0; i < packageName.length; i++) {
    hash = (hash * 31 + packageName.charCodeAt(i)) >>> 0
  }
  return PALETTE[hash % PALETTE.length]
}

export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  const hours = Math.floor(m / 60)
  const mins = m % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}

function firstTwoChars(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  return trimmed.length >= 2 ? trimmed.slice(0, 2) : trimmed
}

/** Two-character avatar mark for an app label (shared by rows and the editor). */
export function markForLabel(name: string): string {
  return firstTwoChars(name)
}

export function buildUsageSuggestions(
  stats: WeeklyUsageStat[],
  catalog: CatalogApp[],
): AppUsageSuggestion[] {
  const byPackage = new Map(catalog.map((app) => [app.packageName, app]))

  return stats
    .flatMap((stat) => {
      const app = byPackage.get(stat.packageName)
      const weeklyMinutes = stat.dailyMinutes.reduce((total, minutes) => total + minutes, 0)
      const highUsageDays = stat.dailyMinutes.filter((minutes) => minutes > 60).length
      if (!app || app.whitelisted || (highUsageDays <= 3 && weeklyMinutes <= 5 * 60)) {
        return []
      }
      return [{ app, packageName: stat.packageName, weeklyMinutes }]
    })
    .sort((a, b) => b.weeklyMinutes - a.weeklyMinutes)
    .slice(0, TOP_ROWS)
    .map((stat) => ({
      packageName: stat.packageName,
      label: stat.app.label,
      weeklyMinutes: stat.weeklyMinutes,
      averageDailyMinutes: stat.weeklyMinutes / 7,
      suggestedDailyLimitMinutes: clampLimitMinutes(Math.round(stat.weeklyMinutes / 14)),
    }))
}

/**
 * Joins native usage stats to the app catalog by package name (label fallback
 * when the package is not in the catalog). Colors come from the package
 * itself, so no registry is needed.
 */
export function buildUsageList(stats: NativeUsageStat[], catalog: CatalogApp[] = []): UsageRow[] {
  const byPackage = new Map(catalog.map((app) => [app.packageName, app]))
  return stats
    .filter((s) => s.minutes > 0)
    .map((s) => {
      const known = byPackage.get(s.packageName)
      const name = known?.label ?? s.appName
      return {
        name,
        packageName: s.packageName,
        time: formatMinutes(s.minutes),
        minutes: s.minutes,
        color: colorForPackage(s.packageName),
        mark: firstTwoChars(name),
      }
    })
}
