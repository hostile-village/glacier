# Focus-mode app pausing plan

## Goal

Make the Focus session pause selected installed apps using Glacier's existing
Android pause overlay. Let the user choose apps in the homepage's existing
**Edit app limits** popup, and require admin approval before disabling an
already-enabled Focus pause. This remains a single-user, on-device prototype;
do not add a backend or multi-user features.

## Agreed behavior

- Remove the **Focus protection / Pause apps during Focus** app list from
  Profile/Settings.
- Add a per-app **Pause this app in focus mode?** toggle to the selected app
  details in the homepage's **Edit app limits** popup. It is off by default.
  Store its state by Android package name, not display label.
- Never enable Focus pausing for an app on the native never-pause whitelist.
  Present the toggle as unavailable for protected apps, with a brief
  explanation consistent with the existing protected-app UI.
- Always show a short note at the bottom of the Focus page. Its action switches
  to Home and opens the existing **Edit app limits** popup.
- A selected app is Focus-paused only while a Focus session is active.
  Completion or reset ends that trigger. Navigating away from Focus or
  backgrounding the app does not end the session. A fresh app launch must clear
  stale active-session state.
- The native watcher pauses an app if either Focus is active and the app's
  toggle is on, or the app has exceeded its daily limit. Evaluate both reasons
  in the existing watcher and call the existing overlay once. Continue to
  enforce the native whitelist in all cases.
- Reuse the current countdown, YES/NO penalty interaction, and per-app
  quiet/re-pause cadence. Show daily usage/limit context only when the daily
  limit condition applies; Focus-only pauses should not invent a daily limit.
- Turning a Focus toggle OFF→ON takes effect immediately. Turning it ON→OFF
  requires approval. Keep it ON while approval is pending; turn it OFF only
  after approval. Rejection, failed submission, or unavailable status leaves it
  ON and reports the failure. Persist and surface pending/error state using the
  existing approval flow. A successful submission is pending, not approval.

## Current implementation facts

- `FocusPage` reports session active/inactive through `onSessionChange`, and
  the parent keeps that state while changing navigation tabs. It is currently
  in-memory only.
- Focus app choices currently live in Profile/Settings as a hardcoded list of
  display names, persisted in `pausedApps`. The app-limit editor instead uses
  the installed app catalog and package names.
- `AppWatcherService.onWatchTick` currently enforces only a configured daily
  limit, and `showOverlay` is the shared overlay entry point. The watcher reads
  Capacitor Preferences directly from Android's `CapacitorStorage`.
- The existing client approval helper uses fetch requests and the placeholder
  `http://localhost:8000`; no approval server is expected during this
  evaluation until deployment.

## Implementation steps

1. **Move Focus app configuration into the app-limit editor**
   - Add a package-name keyed Focus-pause preference, off when absent, and
     persist it through the existing on-device Preferences/localStorage layer.
   - Add the toggle to the selected app details in the homepage editor. Keep
     it separate from the daily-limit value so either setting can be changed
     without overwriting the other.
   - Remove the Profile/Settings focus-app selector and stop using the legacy
     `pausedApps` display-name list for enforcement. Read old profile data
     safely, but do not migrate old selected names into enabled toggles:
     every app's new setting defaults to off.
   - Add a small callback from the Focus-page note to switch Home on and open
     the existing editor directly.

2. **Add approval for disabling Focus pausing**
   - Extend the existing approval client boundary to submit and check a
     typed, exact per-app Focus-pause change through the same server/fetch
     flow. Include enough request context to distinguish a Focus-pause change
     from a daily-limit change and to match the approved package and target
     state. Keep Focus-pause pending records separate from daily-limit
     requests so both can coexist for one app.
   - While a disable request is pending, lock that toggle and retain its ON
     value. Apply OFF only on a matching approval; on rejection or submission
     failure retain ON and notify the user. Reuse the existing pending-status,
     foreground re-check, retry, and error-display patterns where practical.
   - Keep the current server URL/configuration boundary; do not simulate
     approvals or build server-side code. The deployed server must support
     identifying and checking this new request type before this flow can
     complete on-device.

3. **Connect Focus session state to Android enforcement**
   - Persist the current session-active state to a native-readable
     Capacitor Preferences key when Focus starts and whenever it completes or
     is reset. Keep it active when the web app is backgrounded or another app
     tab is selected.
   - Clear stale active state on a fresh app launch. Ensure an old persisted
     value cannot keep pausing apps after a session is no longer active.
   - In `AppWatcherService.onWatchTick`, derive the Focus and exceeded-limit
     conditions independently. If either applies, route through the existing
     `showOverlay`; pass limit values only for an exceeded-limit pause. Reuse
     the existing whitelist and dismissal/cadence checks rather than creating
     a second overlay path.
   - If a Focus-only overlay is visible when Focus ends, dismiss it unless the
     daily-limit condition still independently applies. Do not affect the
     existing limit-triggered overlay behavior.

4. **Add focused verification**
   - Test that missing app preferences mean OFF and legacy display-name
     selections do not silently enable Focus pausing.
   - Test both trigger combinations: Focus-only and limit-only trigger one
     overlay decision; both conditions together still produce one decision;
     neither condition produces none; whitelist always blocks.
   - Test approval transitions: OFF→ON is immediate; ON→OFF remains ON while
     pending and on failure/rejection, and changes only after matching
     approval. Include coexistence with a pending daily-limit request.
   - Test that the Focus note invokes the Home/editor action and that the
     Profile/Settings app list is gone.
   - Run the focused Vitest tests and `pnpm run build`; compile the Android
     project if the changed Kotlin/native code requires it. On-device checks
     should verify focus-only, limit-only, both-trigger, whitelist, session-end,
     and approval-pending behavior. Do not change Android permissions for this
     feature.

## Likely files

- [src/components/GlacierApp.tsx](./src/components/GlacierApp.tsx)
- [src/components/SettingsPage.tsx](./src/components/SettingsPage.tsx)
- [src/lib/storage.ts](./src/lib/storage.ts)
- [src/lib/local-profile.ts](./src/lib/local-profile.ts)
- [src/lib/app-limit-accountability.ts](./src/lib/app-limit-accountability.ts)
- [android/app/src/main/java/com/example/hcigroupproject/glacier/AppWatcherService.kt](./android/app/src/main/java/com/example/hcigroupproject/glacier/AppWatcherService.kt)
- Focused tests in `tests/` and, if useful, the Android unit-test source set.

## Execution handoff

This plan was grounded in the working tree, which already has uncommitted
changes in several related files, including `GlacierApp.tsx`,
`AppWatcherService.kt`, and the app-limit approval helper. Before implementing,
re-check `git status` and those file diffs; preserve existing work and adapt
the plan to any changes that have since landed. Do not overwrite or revert
unrelated work. Keep `plan.md` separate and unchanged.
