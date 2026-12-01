'use client'

import { useEffect } from 'react'
import { recordDebugLog } from '@/lib/debug-logs'

function describeTarget(target: EventTarget | null): string {
  if (!(target instanceof Element)) return 'unknown target'

  const element =
    target.closest(
      'button, a, input, select, textarea, form, [role="button"], [role="checkbox"], [contenteditable="true"]',
    ) ?? target
  const tagName = element.tagName.toLowerCase()
  const id = element.id ? `#${element.id}` : ''
  const type = element.getAttribute('type')
  const name = element.getAttribute('name')
  const label =
    element.getAttribute('aria-label') ||
    element.getAttribute('title') ||
    (tagName === 'button' || tagName === 'a'
      ? element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80)
      : '')
  const description = [
    id,
    type ? `[type=${type}]` : '',
    name ? `[name=${name}]` : '',
    label ? ` "${label}"` : '',
  ].join('')

  return `${tagName}${description}`
}

function describeError(reason: unknown): string {
  if (reason instanceof Error) return reason.message
  if (typeof reason === 'string') return reason
  return 'Unknown error'
}

function requestUrl(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input)
}

export default function ClientInteractionLogger() {
  useEffect(() => {
    const logInteraction = (event: Event) => {
      if (event.type === 'keydown') {
        const keyEvent = event as KeyboardEvent
        if (keyEvent.key !== 'Enter' && keyEvent.key !== 'Escape') return
      }

      recordDebugLog('interaction', event.type, {
        target: describeTarget(event.target),
        path: window.location.pathname,
        ...(event.type === 'keydown' ? { key: (event as KeyboardEvent).key } : {}),
      })
    }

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

    const interactionEvents = [
      'click',
      'input',
      'change',
      'submit',
      'keydown',
      'pointerdown',
      'pointerup',
      'pointercancel',
    ] as const
    for (const eventName of interactionEvents) {
      document.addEventListener(eventName, logInteraction, true)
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
      for (const eventName of interactionEvents) {
        document.removeEventListener(eventName, logInteraction, true)
      }
      document.removeEventListener('visibilitychange', logVisibilityChange)
      window.removeEventListener('error', logError)
      window.removeEventListener('unhandledrejection', logUnhandledRejection)
      if (window.fetch === instrumentedFetch) window.fetch = originalFetch
    }
  }, [])

  return null
}
