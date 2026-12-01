'use client'

import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  getNotificationAccess,
  getWatcherStatus,
  openFocusTimerNotificationSettings,
  openOverlaySettings,
  openUsageAccessSettings,
  requestBatteryOptimizationExemption,
  requestNotificationAccess,
  startWatcher,
  type WatcherStatus,
} from '@/lib/capacitor'

type Props = {
  onWatcherStatusChange?: (status: WatcherStatus) => void
  onBatteryOptimizationPreferenceChange?: (requested: boolean) => void
}

export default function AppPermissionControls({
  onWatcherStatusChange,
  onBatteryOptimizationPreferenceChange,
}: Props) {
  const native = Capacitor.isNativePlatform()
  const [watcherStatus, setWatcherStatus] = useState<WatcherStatus>({
    running: false,
    overlayPermission: false,
    usageAccess: false,
    batteryOptimizationExempt: false,
  })
  const [notificationAccessAvailable, setNotificationAccessAvailable] = useState<boolean | null>(
    null,
  )
  const [notificationAccessGranted, setNotificationAccessGranted] = useState(false)
  const [requestingNotificationAccess, setRequestingNotificationAccess] = useState(false)
  const [openingNotificationSettings, setOpeningNotificationSettings] = useState(false)
  const [startingWatcher, setStartingWatcher] = useState(false)
  const [error, setError] = useState('')
  const watcherPermissionsGranted = watcherStatus.overlayPermission && watcherStatus.usageAccess

  useEffect(() => {
    let active = true
    const refresh = async () => {
      const status = await getWatcherStatus()
      if (!active) return
      setWatcherStatus(status)
      onWatcherStatusChange?.(status)
    }

    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [onWatcherStatusChange])

  useEffect(() => {
    let active = true
    const refresh = () => {
      void getNotificationAccess()
        .then((status) => {
          if (!active) return
          setNotificationAccessAvailable(status.available)
          setNotificationAccessGranted(status.granted)
        })
        .catch(() => {
          if (!active) return
          setNotificationAccessAvailable(native)
          setError('Notification access status could not be checked. Please try again.')
        })
    }

    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [native])

  async function openWatcherPermissionSettings(permission: 'overlay' | 'usage') {
    setError('')
    if (!native) {
      setError('Permission settings are available in the Android app.')
      return
    }
    const opened =
      permission === 'overlay' ? await openOverlaySettings() : await openUsageAccessSettings()
    if (!opened) {
      setError(
        permission === 'overlay'
          ? 'Could not open Display over other apps settings on this device.'
          : 'Could not open Usage access settings on this device.',
      )
    }
  }

  async function enableNotificationAccess() {
    setError('')
    setRequestingNotificationAccess(true)
    try {
      const status = await requestNotificationAccess()
      setNotificationAccessAvailable(status.available)
      setNotificationAccessGranted(status.granted)
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Notification access could not be enabled. Please try again.',
      )
    } finally {
      setRequestingNotificationAccess(false)
    }
  }

  async function openFocusNotificationSettings() {
    setError('')
    setOpeningNotificationSettings(true)
    try {
      if (!(await openFocusTimerNotificationSettings())) {
        setError(
          native
            ? 'Could not open notification settings on this device.'
            : 'Change this site’s notification permission in your browser settings, then retry.',
        )
      }
    } catch (settingsError) {
      setError(
        settingsError instanceof Error
          ? settingsError.message
          : 'Notification settings could not be opened. Please try again.',
      )
    } finally {
      setOpeningNotificationSettings(false)
    }
  }

  async function startAppWatcher() {
    setError('')
    if (!native) {
      setError('The app watcher can only be started in the Android app.')
      return
    }
    if (!watcherPermissionsGranted) {
      setError('Enable Display over other apps and Usage access before starting the watcher.')
      return
    }

    setStartingWatcher(true)
    try {
      if (!(await startWatcher())) {
        setError('Could not start the app watcher. Please try again.')
        return
      }

      for (let attempt = 0; attempt < 30; attempt++) {
        const status = await getWatcherStatus()
        setWatcherStatus(status)
        onWatcherStatusChange?.(status)
        if (status.running) return
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      setError('The app watcher did not start. Please try again.')
    } finally {
      setStartingWatcher(false)
    }
  }

  async function openBatteryOptimizationSettings() {
    setError('')
    if (!native) {
      setError('Battery optimization settings are available on the Android app.')
      return
    }
    const opened = await requestBatteryOptimizationExemption()
    if (opened) {
      onBatteryOptimizationPreferenceChange?.(true)
    } else {
      setError('Could not open battery optimization settings on this device.')
    }
  }

  return (
    <>
      <fieldset className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-[var(--ink)]">
        <legend className="px-1 text-xs font-bold text-[var(--muted)]">
          App watcher permissions
        </legend>
        <p className="text-sm leading-5 text-[var(--muted)]">
          Allow both so Glacier can detect distracting apps and show its pause screen.
        </p>
        <div className="mt-3 space-y-3">
          <div
            className={`rounded-xl border p-3 ${
              watcherStatus.overlayPermission
                ? 'border-[var(--permission-success-border)] bg-[var(--permission-success-bg)]'
                : 'border-[var(--line)] bg-[var(--ice)]'
            }`}
          >
            <strong className="block text-sm">Display over other apps</strong>
            <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
              Shows Glacier’s pause screen over other apps.
            </p>
            {watcherStatus.overlayPermission ? (
              <p
                className="mt-2 flex items-center gap-2 text-xs font-bold text-[var(--permission-success)]"
                role="status"
              >
                <svg aria-hidden="true" className="size-5 shrink-0" fill="none" viewBox="0 0 20 20">
                  <circle cx="10" cy="10" r="9" fill="currentColor" />
                  <path
                    d="m5.5 10 3 3 6-6"
                    stroke="white"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
                Permission enabled
              </p>
            ) : (
              <button
                className="mt-2 w-full rounded-xl bg-[#123f50] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#0d3341]"
                onClick={() => void openWatcherPermissionSettings('overlay')}
                type="button"
              >
                Enable permission
              </button>
            )}
          </div>
          <div
            className={`rounded-xl border p-3 ${
              watcherStatus.usageAccess
                ? 'border-[var(--permission-success-border)] bg-[var(--permission-success-bg)]'
                : 'border-[var(--line)] bg-[var(--ice)]'
            }`}
          >
            <strong className="block text-sm">Usage access</strong>
            <p className="mt-1 text-xs leading-5 text-[var(--muted)]">Detects which app is open.</p>
            {watcherStatus.usageAccess ? (
              <p
                className="mt-2 flex items-center gap-2 text-xs font-bold text-[var(--permission-success)]"
                role="status"
              >
                <svg aria-hidden="true" className="size-5 shrink-0" fill="none" viewBox="0 0 20 20">
                  <circle cx="10" cy="10" r="9" fill="currentColor" />
                  <path
                    d="m5.5 10 3 3 6-6"
                    stroke="white"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
                Permission enabled
              </p>
            ) : (
              <button
                className="mt-2 w-full rounded-xl bg-[#123f50] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#0d3341]"
                onClick={() => void openWatcherPermissionSettings('usage')}
                type="button"
              >
                Enable permission
              </button>
            )}
          </div>
        </div>
      </fieldset>

      <fieldset
        className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-[var(--ink)]"
        id="focus-session-notifications-settings"
        tabIndex={-1}
      >
        <legend className="px-1 text-xs font-bold text-[var(--muted)]">
          Focus session notifications
        </legend>
        <p className="text-sm leading-5 text-[var(--muted)]">
          Allow notifications to see your focus timer and receive an alert when a session ends.
        </p>
        {notificationAccessAvailable === null ? (
          <p className="mt-3 text-xs text-[var(--muted)]" role="status">
            Checking notification access…
          </p>
        ) : !notificationAccessAvailable ? (
          <p className="mt-3 text-xs text-[var(--muted)]">
            Notifications are not available in this browser.
          </p>
        ) : notificationAccessGranted ? (
          <p className="mt-3 text-xs font-bold text-[var(--permission-success)]" role="status">
            Notification access enabled.
          </p>
        ) : (
          <>
            <div className="mt-3 grid gap-2">
              <button
                className="w-full rounded-xl bg-[#123f50] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#0d3341] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={requestingNotificationAccess}
                onClick={() => void enableNotificationAccess()}
                type="button"
              >
                {requestingNotificationAccess ? 'Requesting…' : 'Enable notifications'}
              </button>
              <button
                className="w-full rounded-xl border border-[var(--line)] px-4 py-3 text-xs font-extrabold text-[var(--muted)] transition hover:bg-[var(--ice)] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={openingNotificationSettings}
                onClick={() => void openFocusNotificationSettings()}
                type="button"
              >
                {openingNotificationSettings ? 'Opening settings…' : 'Open notification settings'}
              </button>
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              If you’ve blocked notifications before, enable them in your device or browser
              settings.
            </p>
          </>
        )}
      </fieldset>

      {native && (
        <fieldset className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-[var(--ink)]">
          <legend className="px-1 text-xs font-bold text-[var(--muted)]">
            Start the app watcher
          </legend>
          <p className="text-sm leading-5 text-[var(--muted)]">
            Start the watcher after enabling both permissions.
          </p>
          <button
            className="mt-3 w-full rounded-xl bg-[#123f50] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#0d3341] disabled:cursor-not-allowed disabled:bg-[var(--permission-disabled-bg)] disabled:text-[var(--permission-disabled-text)] disabled:hover:bg-[var(--permission-disabled-bg)]"
            disabled={!watcherPermissionsGranted || startingWatcher || watcherStatus.running}
            onClick={() => void startAppWatcher()}
            type="button"
          >
            {startingWatcher
              ? 'Starting…'
              : watcherStatus.running
                ? 'App watcher started'
                : 'Start app watcher'}
          </button>
          {watcherStatus.running && (
            <p className="mt-2 text-xs font-bold text-[var(--permission-success)]" role="status">
              The app watcher is running.
            </p>
          )}
        </fieldset>
      )}

      <fieldset className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-4 text-[var(--ink)]">
        <legend className="px-1 text-xs font-bold text-[var(--muted)]">Battery optimization</legend>
        <p className="text-sm leading-5 text-[var(--muted)]">
          Turn off battery optimization to help keep the watcher running.
        </p>
        {watcherStatus.batteryOptimizationExempt ? (
          <p className="mt-3 rounded-xl border border-[var(--permission-success-border)] bg-[var(--permission-success-bg)] px-3 py-2 text-xs font-bold text-[var(--permission-success)]">
            Battery optimization is off.
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-2">
            <button
              className="rounded-xl bg-[#123f50] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#0d3341]"
              onClick={() => void openBatteryOptimizationSettings()}
              type="button"
            >
              Open battery settings
            </button>
            {onBatteryOptimizationPreferenceChange && (
              <button
                className="rounded-xl border border-[var(--line)] px-4 py-3 text-xs font-extrabold text-[var(--muted)]"
                onClick={() => onBatteryOptimizationPreferenceChange(false)}
                type="button"
              >
                Not now
              </button>
            )}
          </div>
        )}
      </fieldset>

      {error && (
        <p className="text-sm font-semibold text-[var(--permission-error)]" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
