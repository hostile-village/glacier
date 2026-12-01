'use client'

import { createPortal } from 'react-dom'

type Props = {
  mode: 'enable' | 'disable'
  requestState?: 'submitting' | 'submitted' | 'approved' | 'rejected' | 'error'
  requestError?: string
  onClose: () => void
  onConfirmEnable?: () => void
  onRetryRequest?: () => void
  onCheckStatus?: () => void
}

export default function FriendControlDialog({
  mode,
  requestState,
  requestError,
  onClose,
  onConfirmEnable,
  onRetryRequest,
  onCheckStatus,
}: Props) {
  const isEnableDialog = mode === 'enable'

  return createPortal(
    <div
      className="fixed inset-0 z-[150] grid place-items-center bg-[#102d3b]/45 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      role="presentation"
    >
      <section
        aria-labelledby="friend-control-dialog-title"
        aria-modal="true"
        className="w-full max-w-md rounded-[28px] border border-white/80 bg-[var(--card)] p-6 text-[var(--ink)] shadow-[0_30px_90px_rgba(16,45,59,.28)]"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              className="font-[Manrope] text-xl font-extrabold tracking-[-.03em]"
              id="friend-control-dialog-title"
            >
              {isEnableDialog
                ? 'Turn on friend control?'
                : requestState === 'approved'
                  ? 'Friend control disabled'
                  : 'Friend control can’t be turned off here'}
            </h2>
            <p
              aria-live="polite"
              className="mt-2 text-sm leading-5 text-[var(--muted)]"
              role={requestState === 'error' ? 'alert' : 'status'}
            >
              {isEnableDialog
                ? 'Turning on friend control means you won’t be able to turn it back off without friend permission.'
                : requestState === 'submitting'
                  ? 'Sending a permission request to the server…'
                  : requestState === 'submitted'
                    ? `Your request was sent. Friend control remains on while your friend reviews it.${requestError ? ` Status check: ${requestError}.` : ''}`
                    : requestState === 'approved'
                      ? 'Your friend approved the request. Friend control is now off.'
                      : requestState === 'rejected'
                        ? 'Your friend rejected the request. Friend control remains on.'
                        : requestState === 'error'
                          ? requestError
                          : 'You need friend permission to turn off friend control.'}
            </p>
          </div>
          <button
            aria-label="Close friend control dialog"
            className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-bold text-[var(--muted)]"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          {isEnableDialog ? (
            <>
              <button
                className="rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold text-[var(--muted)]"
                onClick={onClose}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-[#123f50] px-4 py-2 text-sm font-extrabold text-white"
                onClick={onConfirmEnable}
                type="button"
              >
                Enable friend control
              </button>
            </>
          ) : (
            <>
              {requestState === 'submitted' && (
                <button
                  className="rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold text-[var(--muted)]"
                  onClick={onCheckStatus}
                  type="button"
                >
                  Check status
                </button>
              )}
              {requestState === 'error' && (
                <button
                  className="rounded-xl border border-[var(--line)] px-4 py-2 text-sm font-bold text-[var(--muted)]"
                  onClick={onRetryRequest}
                  type="button"
                >
                  Retry request
                </button>
              )}
              <button
                className="rounded-xl bg-[#123f50] px-4 py-2 text-sm font-extrabold text-white"
                onClick={onClose}
                type="button"
              >
                Got it
              </button>
            </>
          )}
        </div>
      </section>
    </div>,
    document.body,
  )
}
