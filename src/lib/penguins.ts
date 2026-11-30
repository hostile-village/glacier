export type {
  CollectionPenguin,
  PenguinAccessory,
  PenguinBodyTone,
} from '../components/IcebergFullscreen'
export { MY_PENGUIN_COLLECTION } from '../components/IcebergFullscreen'
import type { CollectionPenguin } from '../components/IcebergFullscreen'
import { getItem, setItem } from './storage'

export const PENGUIN_COLLECTION_STORAGE_KEY = 'glacier_penguins_v1'

function isCollectionPenguin(item: unknown): item is CollectionPenguin {
  if (typeof item !== 'object' || item === null) return false
  const penguin = item as Record<string, unknown>
  return (
    typeof penguin.id === 'string' &&
    typeof penguin.name === 'string' &&
    typeof penguin.role === 'string' &&
    typeof penguin.daysOld === 'number' &&
    typeof penguin.pengiesRate === 'number' &&
    typeof penguin.accent === 'string' &&
    typeof penguin.bodyTone === 'string' &&
    ['slate', 'navy', 'charcoal', 'frost'].includes(penguin.bodyTone) &&
    typeof penguin.accessory === 'string' &&
    ['scarf', 'beanie', 'earmuffs', 'bowtie', 'glasses', 'crown'].includes(penguin.accessory) &&
    (penguin.facing === 'left' || penguin.facing === 'right')
  )
}

function parsePenguinCollection(
  raw: string | null,
  fallback: CollectionPenguin[],
): CollectionPenguin[] {
  if (raw === null) return fallback
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return fallback
    return parsed.filter(isCollectionPenguin)
  } catch {
    return fallback
  }
}

export async function loadPenguinCollection(
  fallback: CollectionPenguin[],
): Promise<CollectionPenguin[]> {
  const raw = await getItem(PENGUIN_COLLECTION_STORAGE_KEY)
  const collection = parsePenguinCollection(raw, fallback)
  if (raw === null) await savePenguinCollection(collection)
  return collection
}

export async function savePenguinCollection(penguins: CollectionPenguin[]): Promise<void> {
  await setItem(PENGUIN_COLLECTION_STORAGE_KEY, JSON.stringify(penguins))
}

export async function removePenguinFromIsland(
  fallback: CollectionPenguin[],
): Promise<CollectionPenguin | null> {
  const raw = await getItem(PENGUIN_COLLECTION_STORAGE_KEY)
  const collection = parsePenguinCollection(raw, fallback)
  const [fallenPenguin, ...remainingPenguins] = collection
  if (!fallenPenguin) {
    if (raw === null) await savePenguinCollection(collection)
    return null
  }
  await savePenguinCollection(remainingPenguins)
  return fallenPenguin
}

declare global {
  interface Window {
    AndroidOverlay?: {
      applyPenalty: (fallbackCollection: string) => string | null
    }
  }
}
