export interface NativeUsageStat {
  appName: string
  minutes: number
}

export interface UsageSummary {
  granted: boolean
  totalMinutes: number
  totalAppCount: number
  apps: NativeUsageStat[]
}

export interface RegistryApp {
  name: string
  category: string
  color: string
  mark: string
}

export interface UsageRow {
  name: string
  category: string
  time: string
  minutes: number
  color: string
  mark: string
}

export const TOP_ROWS = 6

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

export function buildUsageList(stats: NativeUsageStat[], registry: RegistryApp[]): UsageRow[] {
  return stats
    .filter((s) => s.minutes > 0)
    .map((s, i) => {
      const known = registry.find((a) => a.name.toLowerCase() === s.appName.toLowerCase())
      const color = known?.color ?? PALETTE[i % PALETTE.length]
      return {
        name: known?.name ?? s.appName,
        category: known?.category ?? 'Other',
        time: formatMinutes(s.minutes),
        minutes: s.minutes,
        color,
        mark: known?.mark ?? firstTwoChars(s.appName),
      }
    })
}
