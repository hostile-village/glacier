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
  savePenguinCollection,
} from '../src/lib/penguins'

describe('penguin collection persistence', () => {
  beforeEach(() => storage.clear())

  it('starts a new island with five penguins', () => {
    expect(MY_PENGUIN_COLLECTION).toHaveLength(5)
  })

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

  it('appends and reloads a server-approved penguin once', async () => {
    storage.set(PENGUIN_COLLECTION_STORAGE_KEY, JSON.stringify(MY_PENGUIN_COLLECTION))
    const rewardPenguin = {
      ...MY_PENGUIN_COLLECTION[0],
      id: 'task-reward-cycle-1',
      name: 'Glacier 27',
      role: 'Task Champion',
      daysOld: 0,
    }

    await savePenguinCollection([...MY_PENGUIN_COLLECTION, rewardPenguin])
    await expect(loadPenguinCollection(MY_PENGUIN_COLLECTION)).resolves.toEqual([
      ...MY_PENGUIN_COLLECTION,
      rewardPenguin,
    ])
  })
})
