import { getItem, setItemStrict } from './storage'

export const COLONY_STATE_STORAGE_KEY = 'glacier-colony-state'

export type LocalColonyState = {
  bonusPenguins: number
  viewedBonusPenguins: number
  removedPenguinNames: string[]
}

export const DEFAULT_COLONY_STATE: LocalColonyState = {
  bonusPenguins: 0,
  viewedBonusPenguins: 0,
  removedPenguinNames: [],
}

export async function loadColonyState(): Promise<LocalColonyState> {
  const raw = await getItem(COLONY_STATE_STORAGE_KEY)
  let parsed: unknown
  try {
    parsed = JSON.parse(raw ?? '{}')
  } catch {
    return DEFAULT_COLONY_STATE
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return DEFAULT_COLONY_STATE
  }
  const stored = parsed as Partial<LocalColonyState>
  return {
    bonusPenguins: Math.max(0, Math.floor(Number(stored.bonusPenguins) || 0)),
    viewedBonusPenguins: Math.max(0, Math.floor(Number(stored.viewedBonusPenguins) || 0)),
    removedPenguinNames: Array.isArray(stored.removedPenguinNames)
      ? [
          ...new Set(
            stored.removedPenguinNames.filter(
              (name): name is string => typeof name === 'string' && name.length > 0,
            ),
          ),
        ]
      : [],
  }
}

export async function saveColonyState(state: LocalColonyState): Promise<void> {
  await setItemStrict(COLONY_STATE_STORAGE_KEY, JSON.stringify(state))
}

export async function sacrificePenguin(name: string): Promise<LocalColonyState> {
  const current = await loadColonyState()
  if (current.removedPenguinNames.includes(name)) return current
  const next = {
    ...current,
    removedPenguinNames: [...current.removedPenguinNames, name],
  }
  await saveColonyState(next)
  return next
}
