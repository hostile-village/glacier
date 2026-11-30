import { describe, expect, it } from 'vitest'
import {
  buildFocusPauseAppList,
  buildUsageList,
  buildUsageSuggestions,
  colorForPackage,
  formatMinutes,
  TOP_ROWS,
} from '../src/lib/usage'

describe('formatMinutes', () => {
  it('formats minutes as compact duration', () => {
    expect(formatMinutes(102)).toBe('1h 42m')
    expect(formatMinutes(58)).toBe('58m')
    expect(formatMinutes(60)).toBe('1h')
    expect(formatMinutes(0)).toBe('0m')
    expect(formatMinutes(-5)).toBe('0m')
  })
})

describe('colorForPackage', () => {
  it('is deterministic: the same package always maps to the same color', () => {
    expect(colorForPackage('com.instagram.android')).toBe(colorForPackage('com.instagram.android'))
  })

  it('returns palette hex colors', () => {
    expect(colorForPackage('com.instagram.android')).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('spreads different packages across several palette colors', () => {
    const colors = new Set(
      Array.from({ length: 50 }, (_, i) => colorForPackage(`pkg.example.${i}`)),
    )
    expect(colors.size).toBeGreaterThanOrEqual(3)
  })
})

describe('buildUsageList', () => {
  const CATALOG = [
    {
      packageName: 'com.instagram.android',
      label: 'Instagram',
      whitelisted: false,
      todayMinutes: 12,
    },
    {
      packageName: 'com.google.android.youtube',
      label: 'YouTube',
      whitelisted: false,
      todayMinutes: 5,
    },
  ]

  it('keeps the package name on each row and formats time', () => {
    const rows = buildUsageList(
      [{ appName: 'Instagram', packageName: 'com.instagram.android', minutes: 102 }],
      CATALOG,
    )
    expect(rows[0]).toMatchObject({
      name: 'Instagram',
      packageName: 'com.instagram.android',
      minutes: 102,
      time: '1h 42m',
    })
    expect(rows[0].mark).toBe('In')
  })

  it('falls back to the stat label, a package-derived color and mark for unknown apps', () => {
    const rows = buildUsageList(
      [{ appName: 'Spotify', packageName: 'com.spotify.music', minutes: 24 }],
      CATALOG,
    )
    expect(rows[0]).toMatchObject({ name: 'Spotify', packageName: 'com.spotify.music' })
    expect(rows[0].mark).toBe('Sp')
    expect(rows[0].color).toBe(colorForPackage('com.spotify.music'))
  })

  it('filters out non-positive minutes', () => {
    const rows = buildUsageList(
      [
        { appName: 'A', packageName: 'a.a.a', minutes: 10 },
        { appName: 'B', packageName: 'b.b.b', minutes: 0 },
      ],
      CATALOG,
    )
    expect(rows).toHaveLength(1)
  })
})

describe('buildFocusPauseAppList', () => {
  it('lists only enabled, non-whitelisted apps from the installed app catalog', () => {
    const catalog = [
      { packageName: 'social', label: 'Social', whitelisted: false, todayMinutes: 0 },
      { packageName: 'video', label: 'Video', whitelisted: false, todayMinutes: 0 },
      { packageName: 'protected', label: 'Protected', whitelisted: true, todayMinutes: 0 },
    ]

    expect(
      buildFocusPauseAppList(
        { social: true, video: false, protected: true, 'not-installed': true },
        catalog,
      ).map((app) => app.label),
    ).toEqual(['Social'])
  })

  it('lists every non-whitelisted app when all-app Focus blocking is enabled', () => {
    const catalog = [
      { packageName: 'social', label: 'Social', whitelisted: false, todayMinutes: 0 },
      { packageName: 'video', label: 'Video', whitelisted: false, todayMinutes: 0 },
      { packageName: 'protected', label: 'Protected', whitelisted: true, todayMinutes: 0 },
    ]

    expect(
      buildFocusPauseAppList({ social: false }, catalog, true).map((app) => app.label),
    ).toEqual(['Social', 'Video'])
  })
})

describe('buildUsageSuggestions', () => {
  it('flags high daily or weekly usage, applies strict thresholds, and halves average daily usage', () => {
    const catalog = [
      { packageName: 'daily', label: 'Daily', whitelisted: false, todayMinutes: 0 },
      { packageName: 'weekly', label: 'Weekly', whitelisted: false, todayMinutes: 0 },
      { packageName: 'exact', label: 'Exact', whitelisted: false, todayMinutes: 0 },
      { packageName: 'three-days', label: 'Three days', whitelisted: false, todayMinutes: 0 },
      { packageName: 'protected', label: 'Protected', whitelisted: true, todayMinutes: 0 },
    ]
    const suggestions = buildUsageSuggestions(
      [
        { packageName: 'daily', appName: 'Daily', dailyMinutes: [61, 61, 61, 61, 0, 0, 0] },
        { packageName: 'weekly', appName: 'Weekly', dailyMinutes: [50, 50, 50, 50, 50, 50, 1] },
        { packageName: 'exact', appName: 'Exact', dailyMinutes: [60, 60, 60, 60, 60, 0, 0] },
        {
          packageName: 'three-days',
          appName: 'Three days',
          dailyMinutes: [61, 61, 61, 0, 0, 0, 0],
        },
        {
          packageName: 'protected',
          appName: 'Protected',
          dailyMinutes: [120, 120, 120, 120, 0, 0, 0],
        },
        {
          packageName: 'not-in-catalog',
          appName: 'Unknown',
          dailyMinutes: [60, 60, 60, 60, 60, 0, 0],
        },
      ],
      catalog,
    )

    expect(suggestions).toEqual([
      {
        packageName: 'weekly',
        label: 'Weekly',
        weeklyMinutes: 301,
        averageDailyMinutes: 43,
        suggestedDailyLimitMinutes: 22,
      },
      {
        packageName: 'daily',
        label: 'Daily',
        weeklyMinutes: 244,
        averageDailyMinutes: 244 / 7,
        suggestedDailyLimitMinutes: 17,
      },
    ])
  })

  it('sorts by weekly usage and caps recommendations at six', () => {
    const stats = Array.from({ length: 8 }, (_, index) => ({
      packageName: `app-${index}`,
      appName: `App ${index}`,
      dailyMinutes: [60 + index, 50, 50, 50, 50, 50, 50],
    }))
    const catalog = stats.map((stat) => ({
      packageName: stat.packageName,
      label: stat.appName,
      whitelisted: false,
      todayMinutes: 0,
    }))

    const suggestions = buildUsageSuggestions(stats, catalog)

    expect(suggestions).toHaveLength(TOP_ROWS)
    expect(suggestions.map((suggestion) => suggestion.weeklyMinutes)).toEqual([
      367, 366, 365, 364, 363, 362,
    ])
  })
})

describe('TOP_ROWS', () => {
  it('exposes a top-rows cap of 6 for the visible list', () => {
    expect(TOP_ROWS).toBe(6)
  })
})
