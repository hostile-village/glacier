'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  clearDebugLogs,
  formatDebugLogs,
  getDebugLogs,
  subscribeToDebugLogs,
  type DebugLogEntry,
} from '@/lib/debug-logs'

export default function DebugLogViewer() {
  const [open, setOpen] = useState(false)
  const [logs, setLogs] = useState<DebugLogEntry[]>([])

  useEffect(() => {
    const updateLogs = () => setLogs(getDebugLogs())
    updateLogs()
    return subscribeToDebugLogs(updateLogs)
  }, [])

  return (
    <>
      <button
        className="rounded-xl border border-[var(--line)] bg-[var(--ice)] px-4 py-3 text-left text-xs font-bold text-[var(--blue-dark)] hover:opacity-80"
        onClick={() => setOpen(true)}
        type="button"
      >
        View debug logs ({logs.length})
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/75 p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false)
            }}
          >
            <section
              aria-labelledby="debug-log-title"
              aria-modal="true"
              className="grid max-h-[85vh] w-full max-w-4xl grid-rows-[auto_1fr_auto] gap-3 rounded-2xl border border-white/15 bg-slate-950 p-4 text-slate-100 shadow-2xl"
              onKeyDown={(event) => {
                if (event.key === 'Escape') setOpen(false)
              }}
              role="dialog"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-[Manrope] text-sm font-extrabold" id="debug-log-title">
                  Debug logs
                </h2>
                <span className="text-xs text-slate-400">{logs.length} events</span>
              </div>
              <pre className="overflow-auto whitespace-pre-wrap break-words rounded-lg bg-black/40 p-3 font-mono text-[10px] leading-relaxed text-emerald-100">
                {formatDebugLogs(logs)}
              </pre>
              <div className="flex justify-end gap-2">
                <button
                  className="rounded-lg border border-white/20 px-3 py-2 text-xs font-bold hover:bg-white/10"
                  onClick={clearDebugLogs}
                  type="button"
                >
                  Clear logs
                </button>
                <button
                  autoFocus
                  className="rounded-lg bg-cyan-300 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-200"
                  onClick={() => setOpen(false)}
                  type="button"
                >
                  Close
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  )
}
