'use client'

import React from 'react'

export type AppNotification =
  | {
      id: string
      type: 'stole'
      friendName: string
      penguinName: string
      createdAt: string
    }
  | {
      id: string
      type: 'review'
      taskName: string
      createdAt: string
    }
  | {
      id: string
      type: 'verification'
      friendName: string
      sourceApp: string
      createdAt: string
    }

export function NotificationsPopover({
  notifications,
  darkMode,
  onClose,
  onSelectStoleNotification,
  onSelectVerificationNotification,
  onDismissNotification,
  onClearAll,
}: {
  notifications: AppNotification[]
  darkMode: boolean
  onClose: () => void
  onSelectStoleNotification: (notification: Extract<AppNotification, { type: 'stole' }>) => void
  onSelectVerificationNotification: (
    notification: Extract<AppNotification, { type: 'verification' }>,
  ) => void
  onDismissNotification: (id: string) => void
  onClearAll: () => void
}) {
  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className={`absolute right-0 top-14 z-50 w-80 sm:w-96 rounded-2xl border p-3 shadow-xl backdrop-blur-md transition-all ${
        darkMode
          ? 'border-[#3a4270] bg-[#161c3a]/95 text-[#eef0ff]'
          : 'border-[#d6eef5] bg-white/95 text-[#102d3b]'
      }`}
    >
      <div className="mb-2 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h2 className="font-[Manrope] text-sm font-extrabold tracking-tight">Notifications</h2>
          {notifications.length > 0 && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                darkMode ? 'bg-[#2c3463] text-[#c7cbff]' : 'bg-[#e6f6fa] text-[#14657d]'
              }`}
            >
              {notifications.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className={`text-xs font-semibold transition-opacity hover:opacity-80 ${
                darkMode ? 'text-[#9ea7e0]' : 'text-[#3a7082]'
              }`}
            >
              Clear all
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold transition-colors ${
              darkMode ? 'hover:bg-white/10 text-[#b5b4d4]' : 'hover:bg-[#eef7fa] text-[#587580]'
            }`}
          >
            ✕
          </button>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div
          className={`rounded-xl px-4 py-6 text-center text-xs ${
            darkMode ? 'bg-[#1e264d]/60 text-[#9ea7e0]' : 'bg-[#f4fbfd] text-[#587580]'
          }`}
        >
          All caught up! No new notifications.
        </div>
      ) : (
        <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-0.5">
          {notifications.map((item) => {
            if (item.type === 'stole') {
              return (
                <li
                  key={item.id}
                  className={`group relative flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                    darkMode
                      ? 'border-[#4a3e6b] bg-[#241f42]/80 hover:bg-[#2d2652]'
                      : 'border-[#ffd9d2] bg-[#fff5f3] hover:bg-[#ffebe7]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectStoleNotification(item)}
                    className="flex flex-1 items-start gap-3 text-left"
                  >
                    <span
                      className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-extrabold ${
                        darkMode ? 'bg-[#5c3659] text-[#ffd4e0]' : 'bg-[#ffe0da] text-[#b93822]'
                      }`}
                      aria-hidden="true"
                    >
                      !
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug">
                        {item.friendName} stole {item.penguinName}!
                      </p>
                      <p
                        className={`mt-1 text-[11px] font-semibold ${
                          darkMode ? 'text-[#f2a8b8]' : 'text-[#b93822]'
                        }`}
                      >
                        Click to go to the iceberg →
                      </p>
                      <p className="mt-1 text-[10px] opacity-60">{item.createdAt}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissNotification(item.id)}
                    aria-label={`Dismiss notification: ${item.friendName} stole ${item.penguinName}`}
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] opacity-50 transition-opacity hover:opacity-100"
                  >
                    ✕
                  </button>
                </li>
              )
            }

            if (item.type === 'verification') {
              return (
                <li
                  key={item.id}
                  className={`group relative flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                    darkMode
                      ? 'border-[#334f70] bg-[#1c2b47]/80 hover:bg-[#213553]'
                      : 'border-[#cfeaf3] bg-[#f2fbfd] hover:bg-[#e9f8fc]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectVerificationNotification(item)}
                    className="flex flex-1 items-start gap-3 text-left"
                  >
                    <span
                      className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${
                        darkMode ? 'bg-[#244e68] text-[#9ee8f7]' : 'bg-[#d9f3f8] text-[#13738c]'
                      }`}
                      aria-hidden="true"
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M12 3 5 6v5c0 4.6 2.7 8.1 7 10 4.3-1.9 7-5.4 7-10V6l-7-3Z" />
                        <path d="m9 12 2 2 4-4" />
                      </svg>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug">Image verification requested</p>
                      <p className="mt-1 text-[11px] font-semibold text-[var(--blue-dark)]">
                        {item.friendName} shared from {item.sourceApp} →
                      </p>
                      <p className="mt-1 text-[10px] opacity-60">{item.createdAt}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissNotification(item.id)}
                    aria-label={`Dismiss image verification request from ${item.friendName}`}
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] opacity-50 transition-opacity hover:opacity-100"
                  >
                    ✕
                  </button>
                </li>
              )
            }

            return (
              <li
                key={item.id}
                className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                  darkMode ? 'border-[#334070] bg-[#1c2447]/80' : 'border-[#d8eef5] bg-[#f4fbfd]'
                }`}
              >
                <span
                  className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-extrabold ${
                    darkMode ? 'bg-[#2a3b75] text-[#a9c7ff]' : 'bg-[#d9f1f8] text-[#0f5e75]'
                  }`}
                  aria-hidden="true"
                >
                  ★
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold leading-snug">{item.taskName} review incoming!</p>
                  <p className="mt-1 text-[10px] opacity-60">{item.createdAt}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissNotification(item.id)}
                  aria-label={`Dismiss notification: ${item.taskName} review incoming`}
                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] opacity-50 transition-opacity hover:opacity-100"
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
