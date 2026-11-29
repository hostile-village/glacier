/**
 * Whitelist hydration helpers.
 *
 * The app's whitelist is defined natively in AppWatcherService's
 * UNBLOCKABLE_PACKAGES (settings, home screens, dialers, system shells,
 * permission controllers, Glacier itself) plus the resolved launcher —
 * the packages the watcher never pauses. On launch the web app fetches that
 * list from the native Glacier plugin (getWhitelist) and uses these helpers
 * to decide which apps in the limit editor are protected.
 */

export type Whitelist = ReadonlySet<string>

export const EMPTY_WHITELIST: Whitelist = new Set<string>()

/** Builds a lookup set from the raw package list the native side returns. */
export function toWhitelist(packages: string[]): Whitelist {
  return new Set(packages)
}

/** True when the app's package is on the never-pause whitelist. */
export function isWhitelisted(packageName: string | undefined, whitelist: Whitelist): boolean {
  return packageName !== undefined && whitelist.has(packageName)
}
