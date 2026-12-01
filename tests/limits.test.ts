import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  APP_LIMITS_STORAGE_KEY,
  clampLimitMinutes,
  loadAppLimits,
  parseAppLimits,
  saveAppLimits,
  FOCUS_PAUSE_APPS_STORAGE_KEY,
  parseFocusPauseApps,
} from '../src/lib/storage'

describe('parseAppLimits', () => {
  it('returns an empty map for empty input', () => {
    expect(parseAppLimits(null)).toEqual({})
    expect(parseAppLimits('')).toEqual({})
    expect(parseAppLimits(undefined)).toEqual({})
  })

  it('parses integer minutes per package', () => {
    const parsed = parseAppLimits('{"com.instagram.android": 60, "com.twitter.android": 30}')
    expect(parsed).toEqual({ 'com.instagram.android': 60, 'com.twitter.android': 30 })
  })

  it('keeps explicit null as "no limit"', () => {
    expect(parseAppLimits('{"com.instagram.android": null}')).toEqual({
      'com.instagram.android': null,
    })
  })

  it('drops invalid values: zero, negative, fractional, strings, booleans, arrays', () => {
    const raw = JSON.stringify({
      zero: 0,
      negative: -10,
      fractional: 12.5,
      asString: '60',
      asBool: true,
      asArray: [1, 2],
    })
    expect(parseAppLimits(raw)).toEqual({})
  })

  it('returns an empty map for garbage JSON', () => {
    expect(parseAppLimits('not json')).toEqual({})
  })
})

describe('clampLimitMinutes', () => {
  it('clamps into the allowed range', () => {
    expect(clampLimitMinutes(1)).toBe(5)
    expect(clampLimitMinutes(999)).toBe(240)
    expect(clampLimitMinutes(45)).toBe(45)
  })

  it('falls back to the minimum for non-finite input', () => {
    expect(clampLimitMinutes(Number.NaN)).toBe(5)
    expect(clampLimitMinutes(Number.POSITIVE_INFINITY)).toBe(5)
  })
})

describe('limits round-trip through the storage layer', () => {
  it('exposes the versioned storage key', () => {
    expect(APP_LIMITS_STORAGE_KEY).toBe('glacier_app_limits_v1')
  })

  it('resolves to an empty map when nothing is stored (server/no storage)', async () => {
    await expect(loadAppLimits()).resolves.toEqual({})
  })

  describe('with the Preferences web storage available', () => {
    const store = new Map<string, string>()
    const preferenceKey = (key: string) => `CapacitorStorage.${key}`

    beforeEach(() => {
      store.clear()
      vi.stubGlobal('window', {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => void store.set(key, value),
        },
      })
    })

    describe('Focus-pause preferences', () => {
      it('defaults missing app preferences to off', () => {
        expect(parseFocusPauseApps(null)).toEqual({})
        expect(parseFocusPauseApps('')).toEqual({})
        expect(parseFocusPauseApps('not json')).toEqual({})
      })

      it('parses only explicit package toggles', () => {
        expect(
          parseFocusPauseApps(
            '{"com.instagram.android":true,"com.twitter.android":false,"bad":"yes"}',
          ),
        ).toEqual({
          'com.instagram.android': true,
          'com.twitter.android': false,
        })
      })

      it('does not migrate legacy display-name selections into package preferences', () => {
        expect(
          parseFocusPauseApps(JSON.stringify({ pausedApps: ['Instagram', 'TikTok', 'Discord'] })),
        ).toEqual({})
      })

      it('uses a package-keyed versioned storage key', () => {
        expect(FOCUS_PAUSE_APPS_STORAGE_KEY).toBe('glacier_focus_pause_apps_v1')
      })
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('persists and reloads a map through the versioned key', async () => {
      const limits = { 'com.instagram.android': 60, 'com.twitter.android': null }
      await saveAppLimits(limits)
      await expect(loadAppLimits()).resolves.toEqual(limits)
    })

    it('round-trips exactly through the stored JSON', async () => {
      const limits = { 'com.instagram.android': 60, 'com.twitter.android': null }
      await saveAppLimits(limits)
      expect(store.get(preferenceKey(APP_LIMITS_STORAGE_KEY))).toBe(
        '{"com.instagram.android":60,"com.twitter.android":null}',
      )
    })
  })
})
