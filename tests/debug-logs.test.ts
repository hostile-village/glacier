import { afterEach, describe, expect, it } from 'vitest'
import {
  clearDebugLogs,
  formatDebugLogs,
  getDebugLogs,
  MAX_DEBUG_LOG_ENTRIES,
  recordDebugLog,
} from '../src/lib/debug-logs'

afterEach(() => {
  clearDebugLogs()
})

describe('debug logs', () => {
  it('formats entries as timestamped, readable text', () => {
    recordDebugLog('network', 'request completed', { status: 200, ok: true })

    const [entry] = getDebugLogs()
    expect(formatDebugLogs([entry])).toContain(
      '[network] request completed {"status":200,"ok":true}',
    )
  })

  it('keeps only the most recent entries when the log reaches its limit', () => {
    for (let index = 0; index <= MAX_DEBUG_LOG_ENTRIES; index += 1) {
      recordDebugLog('interaction', `event ${index}`)
    }

    const logs = getDebugLogs()
    expect(logs).toHaveLength(MAX_DEBUG_LOG_ENTRIES)
    expect(logs[0].message).toBe('event 1')
    expect(logs.at(-1)?.message).toBe(`event ${MAX_DEBUG_LOG_ENTRIES}`)
  })
})
