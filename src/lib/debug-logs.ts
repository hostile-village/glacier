export const DEBUG_LOGS_STORAGE_KEY = 'glacier_debug_logs_v1'
export const MAX_DEBUG_LOG_ENTRIES = 1000

export interface DebugLogEntry {
  timestamp: string
  category: 'network' | 'error' | 'lifecycle'
  message: string
  details?: Record<string, string | number | boolean | null>
}

type DebugLogListener = () => void

let entries: DebugLogEntry[] = []
let hasLoaded = false
const listeners = new Set<DebugLogListener>()

function isDebugLogEntry(entry: unknown): entry is DebugLogEntry {
  if (typeof entry !== 'object' || entry === null) return false
  const candidate = entry as Record<string, unknown>
  return (
    typeof candidate.timestamp === 'string' &&
    (candidate.category === 'network' ||
      candidate.category === 'error' ||
      candidate.category === 'lifecycle') &&
    typeof candidate.message === 'string' &&
    (candidate.details === undefined ||
      (typeof candidate.details === 'object' && candidate.details !== null))
  )
}

function loadEntries(): void {
  if (hasLoaded || typeof window === 'undefined') return
  hasLoaded = true

  try {
    const stored = window.localStorage.getItem(DEBUG_LOGS_STORAGE_KEY)
    if (!stored) return

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed)) {
      const filtered = parsed.filter(isDebugLogEntry)
      entries = filtered.slice(-MAX_DEBUG_LOG_ENTRIES)
      if (entries.length !== parsed.length) persistEntries()
    } else {
      console.warn('Stored Glacier debug logs have an unexpected format.')
    }
  } catch (error) {
    console.warn('Glacier debug logs could not be loaded from local storage.', error)
  }
}

function persistEntries(): void {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(DEBUG_LOGS_STORAGE_KEY, JSON.stringify(entries))
  } catch (error) {
    console.warn('Glacier debug logs could not be saved to local storage.', error)
  }
}

function notifyListeners(): void {
  for (const listener of listeners) listener()
}

export function getDebugLogs(): DebugLogEntry[] {
  loadEntries()
  return [...entries]
}

export function recordDebugLog(
  category: DebugLogEntry['category'],
  message: string,
  details?: DebugLogEntry['details'],
): void {
  loadEntries()
  entries.push({ timestamp: new Date().toISOString(), category, message, details })
  if (entries.length > MAX_DEBUG_LOG_ENTRIES) {
    entries = entries.slice(-MAX_DEBUG_LOG_ENTRIES)
  }
  persistEntries()
  notifyListeners()
}

export function clearDebugLogs(): void {
  loadEntries()
  entries = []
  persistEntries()
  notifyListeners()
}

export function subscribeToDebugLogs(listener: DebugLogListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function formatDebugLogs(logs: DebugLogEntry[]): string {
  if (logs.length === 0) return 'No debug events recorded yet.'

  return logs
    .map((entry) => {
      const details = entry.details ? ` ${JSON.stringify(entry.details)}` : ''
      return `${entry.timestamp} [${entry.category}] ${entry.message}${details}`
    })
    .join('\n')
}
