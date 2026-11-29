import { describe, expect, it } from 'vitest'
import { buildUsageList, colorForPackage, formatMinutes, TOP_ROWS } from '../src/lib/usage'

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

describe('TOP_ROWS', () => {
  it('exposes a top-rows cap of 6 for the visible list', () => {
    expect(TOP_ROWS).toBe(6)
  })
})
