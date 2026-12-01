import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  COLONY_STATE_STORAGE_KEY,
  DEFAULT_COLONY_STATE,
  loadColonyState,
  sacrificePenguin,
  saveColonyState,
} from '../src/lib/colony-state'

describe('colony state Preferences', () => {
  const store = new Map<string, string>()
  const preferenceKey = `CapacitorStorage.${COLONY_STATE_STORAGE_KEY}`

  beforeEach(() => {
    store.clear()
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads and sanitizes colony state from Preferences', async () => {
    store.set(
      preferenceKey,
      JSON.stringify({
        bonusPenguins: 2.8,
        viewedBonusPenguins: -1,
        removedPenguinNames: ['Pip', '', 'Pip', 4],
      }),
    )

    await expect(loadColonyState()).resolves.toEqual({
      bonusPenguins: 2,
      viewedBonusPenguins: 0,
      removedPenguinNames: ['Pip'],
    })
  })

  it('persists sacrifices through Preferences and avoids duplicates', async () => {
    await saveColonyState({
      bonusPenguins: 1,
      viewedBonusPenguins: 0,
      removedPenguinNames: [],
    })

    await expect(sacrificePenguin('Pip')).resolves.toEqual({
      bonusPenguins: 1,
      viewedBonusPenguins: 0,
      removedPenguinNames: ['Pip'],
    })
    await expect(sacrificePenguin('Pip')).resolves.toEqual({
      bonusPenguins: 1,
      viewedBonusPenguins: 0,
      removedPenguinNames: ['Pip'],
    })
    expect(store.get(preferenceKey)).toBe(
      '{"bonusPenguins":1,"viewedBonusPenguins":0,"removedPenguinNames":["Pip"]}',
    )
  })

  it('defaults malformed data but surfaces Preferences read failures', async () => {
    store.set(preferenceKey, 'not json')
    await expect(loadColonyState()).resolves.toEqual(DEFAULT_COLONY_STATE)
    store.set(preferenceKey, 'null')
    await expect(loadColonyState()).resolves.toEqual(DEFAULT_COLONY_STATE)

    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('storage unavailable')
        },
        setItem: () => {},
      },
    })
    await expect(loadColonyState()).rejects.toThrow('storage unavailable')
  })
})
