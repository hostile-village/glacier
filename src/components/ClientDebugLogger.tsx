'use client'

import { useEffect } from 'react'
import { recordDebugLog } from '@/lib/debug-logs'

function describeError(reason: unknown): string {
  if (reason instanceof Error) return reason.message
  if (typeof reason === 'string') return reason
  return 'Unknown error'
}

function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input)
}

export default function ClientDebugLogger() {
  useEffect(() => {
    const logPageLoad = () => {
      recordDebugLog('lifecycle', 'page loaded', { path: window.location.pathname })
    }

    const logVisibilityChange = () => {
      recordDebugLog('lifecycle', 'visibility changed', {
        state: document.visibilityState,
        path: window.location.pathname,
      })
    }

    const logError = (event: ErrorEvent) => {
      recordDebugLog('error', event.message || 'Client error', {
        file: event.filename.split(/[?#]/, 1)[0],
        line: event.lineno,
        column: event.colno,
      })
    }

    const logUnhandledRejection = (event: PromiseRejectionEvent) => {
      recordDebugLog('error', 'Unhandled promise rejection', {
        reason: describeError(event.reason),
      })
    }

    document.addEventListener('visibilitychange', logVisibilityChange)
    window.addEventListener('error', logError)
    window.addEventListener('unhandledrejection', logUnhandledRejection)
    logPageLoad()

    const originalFetch = window.fetch
    const instrumentedFetch: typeof window.fetch = async (input, init) => {
      const url = requestUrl(input)
      const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
      const startedAt = performance.now()
      recordDebugLog('network', 'request started', { method, url })

      try {
        const response = await originalFetch.call(window, input, init)
        recordDebugLog('network', 'request completed', {
          method,
          url,
          status: response.status,
          ok: response.ok,
          durationMs: Math.round(performance.now() - startedAt),
        })
        return response
      } catch (error) {
        recordDebugLog('network', 'request failed', {
          method,
          url,
          error: describeError(error),
          durationMs: Math.round(performance.now() - startedAt),
        })
        throw error
      }
    }
    window.fetch = instrumentedFetch

    return () => {
      document.removeEventListener('visibilitychange', logVisibilityChange)
      window.removeEventListener('error', logError)
      window.removeEventListener('unhandledrejection', logUnhandledRejection)
      if (window.fetch === instrumentedFetch) window.fetch = originalFetch
    }
  }, [])

  return null
}
