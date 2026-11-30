import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MY_PENGUIN_COLLECTION } from '../src/components/IcebergFullscreen'

const storage = vi.hoisted(() => new Map<string, string>())

vi.mock('../src/lib/storage', () => ({
  getItem: vi.fn(async (key: string) => storage.get(key) ?? null),
  setItem: vi.fn(async (key: string, value: string) => {
    storage.set(key, value)
  }),
}))

import {
  loadPenguinCollection,
  PENGUIN_COLLECTION_STORAGE_KEY,
  removePenguinFromIsland,
} from '../src/lib/penguins'

describe('penguin collection persistence', () => {
  beforeEach(() => storage.clear())

  it('initializes the Preferences collection from the current island list', async () => {
    await expect(loadPenguinCollection(MY_PENGUIN_COLLECTION)).resolves.toEqual(
      MY_PENGUIN_COLLECTION,
    )
    expect(JSON.parse(storage.get(PENGUIN_COLLECTION_STORAGE_KEY) ?? 'null')).toEqual(
      MY_PENGUIN_COLLECTION,
    )
  })

  it('persists the selected penguin being removed from the island', async () => {
    storage.set(PENGUIN_COLLECTION_STORAGE_KEY, JSON.stringify(MY_PENGUIN_COLLECTION))

    await expect(removePenguinFromIsland(MY_PENGUIN_COLLECTION)).resolves.toEqual(
      MY_PENGUIN_COLLECTION[0],
    )
    expect(JSON.parse(storage.get(PENGUIN_COLLECTION_STORAGE_KEY) ?? 'null')).toEqual(
      MY_PENGUIN_COLLECTION.slice(1),
    )
  })
})
