import { describe, expect, it } from 'vitest'
import { buildUsageList, formatMinutes, TOP_ROWS } from '../src/lib/usage'

const REGISTRY = [
  { name: 'Instagram', category: 'Social', color: '#ef799b', mark: 'Ig' },
  { name: 'YouTube', category: 'Entertainment', color: '#f26464', mark: 'Yt' },
]

describe('formatMinutes', () => {
  it('formats minutes as compact duration', () => {
    expect(formatMinutes(102)).toBe('1h 42m')
    expect(formatMinutes(58)).toBe('58m')
    expect(formatMinutes(60)).toBe('1h')
    expect(formatMinutes(0)).toBe('0m')
    expect(formatMinutes(-5)).toBe('0m')
  })
})

describe('buildUsageList', () => {
  it('maps known apps to registry colors/marks and formats time', () => {
    const rows = buildUsageList([{ appName: 'Instagram', minutes: 102 }], REGISTRY)
    expect(rows[0]).toMatchObject({
      name: 'Instagram',
      category: 'Social',
      color: '#ef799b',
      mark: 'Ig',
      minutes: 102,
      time: '1h 42m',
    })
  })

  it('falls back to generated color and mark for unknown apps', () => {
    const rows = buildUsageList([{ appName: 'Spotify', minutes: 24 }], REGISTRY)
    expect(rows[0]).toMatchObject({ name: 'Spotify', category: 'Other' })
    expect(rows[0].mark).toBe('Sp')
  })

  it('filters out non-positive minutes', () => {
    const rows = buildUsageList(
      [
        { appName: 'A', minutes: 10 },
        { appName: 'B', minutes: 0 },
      ],
      REGISTRY,
    )
    expect(rows).toHaveLength(1)
  })
})

describe('TOP_ROWS', () => {
  it('exposes a top-rows cap of 6 for the visible list', () => {
    expect(TOP_ROWS).toBe(6)
  })
})
