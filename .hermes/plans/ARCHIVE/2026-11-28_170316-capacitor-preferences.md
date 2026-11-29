# Link web app storage to @capacitor/preferences (native SharedPreferences)

## Goal

Replace all `localStorage` reads/writes in the web app (`out/`) with
`@capacitor/preferences`, so that on Android the data lives in native
`SharedPreferences` (via the plugin's built-in `PreferencesPlugin`) while the
web/browser path keeps working exactly as it does today.

## Current context / assumptions

- Next.js 16 static export (`output: 'export'`, emits `out/`), wrapped by
  Capacitor 8 (`webDir: 'out'`, appId `com.example.hcigroupproject.glacier`).
- `@capacitor/preferences` is NOT installed (`@capacitor/core`, `@capacitor/cli`,
  `@capacitor/android` are). It ships its own native Android `PreferencesPlugin`
  backed by `SharedPreferences`, so only the npm package needs adding —
  `npx cap sync android` registers it. No Kotlin changes are required.
- Persisted data lives in `window.localStorage` today. Keys:
  - `glacier_user_data_v1` — main profile/state (toggled in `src/lib/local-profile.ts`)
  - `glacier-pengies`, `glacier-next-payout` — reading/writing in `src/components/GlacierApp.tsx`
  - `glacier_pause_seconds` — writing in `src/components/SettingsPage.tsx`, reading in `src/app/(frontend)/paused/page.tsx`
  - Cookie `glacier_theme=dark` — web-only dark-mode fallback; left untouched
    (theme is already persisted in `glacier_user_data_v1.darkMode`).
- `@capacitor/preferences` is async (Promise-based); the current code is

  synchronous. The refactor converts the touched call sites to async.

- No JS test framework exists in this repo (no vitest/jest, no `tests/` dir),
  and `next.config.ts` sets `typescript.ignoreBuildErrors: true`, so the only
  reliable static gate is `pnpm exec tsc --noEmit`. Verification therefore uses
  typecheck + web build + `cap sync` + Gradle + a manual browser check, not TDD
  unit tests. If the user wants a test harness added, that is a separate,
  larger task (see Open questions).

## Architecture / proposed approach

Add a thin async storage wrapper `src/lib/storage.ts` that, on native Android,
delegates to `@capacitor/preferences` (which maps to `SharedPreferences`) and on
web/browser reads/writes `window.localStorage` directly (preserves today's
behavior and existing browser data). Replace every direct `localStorage` call
site with this wrapper, converting the affected `loadLocalUserState` /
`saveLocalUserState` and the React effects to async. Then re-sync and rebuild
the Android shell. No changes to `MainActivity.kt` / `GlacierPlugin.kt`.

---

## Step-by-step tasks

### Task 1 — Install @capacitor/preferences

```bash
cd /home/april/glacier
pnpm add @capacitor/preferences@^8
```

Verify:

```bash
pnpm ls @capacitor/preferences
```

Expected: a line showing `@capacitor/preferences` version `8.x.y`
(matches the `@capacitor/core` `^8` range in `package.json`).

Commit: `git add package.json pnpm-lock.yaml && git commit -m "add @capacitor/preferences"`

### Task 2 — Create the storage wrapper

Create `src/lib/storage.ts` (new file):

```ts
import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'

function isServer(): boolean {
  return typeof window === 'undefined'
}

export async function getItem(key: string): Promise<string | null> {
  if (isServer()) return null
  if (Capacitor.isNativePlatform()) {
    const { value } = await Preferences.get({ key })
    return value ?? null
  }
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export async function setItem(key: string, value: string): Promise<void> {
  if (isServer()) return
  if (Capacitor.isNativePlatform()) {
    await Preferences.set({ key, value })
    return
  }
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignore storage access errors
  }
}
```

Verify (typecheck must stay clean):

```bash
cd /home/april/glacier && pnpm exec tsc --noEmit
```

Expected: no errors (baseline was clean).

### Task 3 — Make `src/lib/local-profile.ts` async

In `src/lib/local-profile.ts`:

1. Add the import after `@/lib/social-types`:
   ```ts
   import { getItem, setItem } from '@/lib/storage'
   ```
2. Change the signature of `loadLocalUserState` (line 122) and its `localStorage`
   read. Keep the entire parsing block (current lines 129–209) byte-for-byte
   identical.
   ```ts
   export async function loadLocalUserState(): Promise<LocalUserState> {
     if (typeof window === 'undefined') return DEFAULT_LOCAL_USER_STATE

     try {
       const raw = await getItem(LOCAL_USER_STORAGE_KEY)
       if (!raw) return DEFAULT_LOCAL_USER_STATE
       // ...keep parsing block unchanged from line 129 through the return...
     } catch {
       return DEFAULT_LOCAL_USER_STATE
     }
   }
   ```
   (i.e. delete `const raw = window.localStorage.getItem(...)`; use
   `const raw = await getItem(...)`.)
3. Change `saveLocalUserState` (line 212):
   ```ts
   export async function saveLocalUserState(state: LocalUserState): Promise<void> {
     if (typeof window === 'undefined') return
     try {
       await setItem(LOCAL_USER_STORAGE_KEY, JSON.stringify(state))
     } catch {
       // Ignore storage access errors
     }
   }
   ```

Verify:

```bash
cd /home/april/glacier && pnpm exec tsc --noEmit
```

Expected: no errors.

Commit: `git commit -am "make local-profile storage async via preferences wrapper"`

### Task 4 — Update `src/components/GlacierApp.tsx`

1. Add import next to the existing `@/lib/local-profile` import:
   ```ts
   import { getItem, setItem } from '@/lib/storage'
   ```
2. Replace the first `useEffect` (currently lines 1105–1148) with the async
   version below. The `refreshIncome` callback becomes pure (only updates React
   state; the persistence moves to the save effect). `cancelled` guards state
   updates if the effect cleanup races the awaited load.

   ```tsx
   useEffect(() => {
     let cancelled = false
     const refreshIncome = () => {
       const now = Date.now()
       setCurrentTime(now)
       setNextPayout((scheduledPayout) => {
         if (now < scheduledPayout) return scheduledPayout
         const completedCycles = Math.floor((now - scheduledPayout) / PENGIES_INTERVAL) + 1
         const newPayout = scheduledPayout + completedCycles * PENGIES_INTERVAL
         setPengies((balance) => balance + completedCycles * PENGIES_PAYOUT)
         return newPayout
       })
     }

     void (async () => {
       const storedState = await loadLocalUserState()
       if (cancelled) return
       const legacyPengies = Number(await getItem('glacier-pengies'))
       const storedPengies =
         Number.isFinite(legacyPengies) && legacyPengies > 0
           ? legacyPengies
           : storedState.currentUser.pengies
       const initialNow = Date.now()
       const storedNextPayout =
         Number(await getItem('glacier-next-payout')) || initialNow + PENGIES_INTERVAL

       setCurrentUser({ ...storedState.currentUser, pengies: storedPengies })
       setDailyStudyHours(storedState.dailyStudyHours)
       setStudyLengthMinutes(storedState.studyLengthMinutes)
       setPausedApps(new Set(storedState.pausedApps))
       setCompletedTasks(new Set(storedState.completedTasks))
       setFocusTasks(storedState.focusTasks)
       setNextTaskId(storedState.nextTaskId)
       setDarkMode(storedState.darkMode || document.cookie.includes('glacier_theme=dark'))
       setPengies(storedPengies)
       setNextPayout(storedNextPayout)
       setCurrentTime(initialNow)
       hasLoadedLocalState.current = true
     })()

     const interval = window.setInterval(refreshIncome, 60_000)
     return () => {
       cancelled = true
       window.clearInterval(interval)
     }
   }, [])
   ```

3. Replace the second `useEffect` (currently lines 1150–1163) so it persists via
   the wrapper and also writes `glacier-next-payout` (previously only written
   inside `refreshIncome`):

   ```tsx
   useEffect(() => {
     if (!hasLoadedLocalState.current) return
     void (async () => {
       await saveLocalUserState({
         currentUser: { ...currentUser, pengies },
         dailyStudyHours,
         studyLengthMinutes,
         pausedApps: [...pausedApps],
         completedTasks: [...completedTasks],
         focusTasks,
         nextTaskId,
         darkMode,
       })
       await setItem('glacier-pengies', String(pengies))
       await setItem('glacier-next-payout', String(nextPayout))
     })()
   }, [
     completedTasks,
     currentUser,
     dailyStudyHours,
     darkMode,
     focusTasks,
     nextPayout,
     nextTaskId,
     pausedApps,
     pengies,
     studyLengthMinutes,
   ])
   ```

Verify:

```bash
cd /home/april/glacier && pnpm exec tsc --noEmit
```

Expected: no errors.

Commit: `git commit -am "route pengies/payout persistence through preferences wrapper"`

### Task 5 — Update `src/components/SettingsPage.tsx` (pause seconds)

1. Add import:
   ```ts
   import { getItem, setItem } from '@/lib/storage'
   ```
2. Replace the load `useEffect` (lines 78–90):
   ```tsx
   useEffect(() => {
     let cancelled = false
     void (async () => {
       const saved = await getItem(PAUSE_SECONDS_STORAGE_KEY)
       if (cancelled || !saved) return
       const parsed = Number.parseInt(saved, 10)
       if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 300) {
         setPauseSeconds(parsed)
       }
     })()
     return () => {
       cancelled = true
     }
   }, [])
   ```
3. Replace `updatePauseSeconds` (lines 92–100):
   ```tsx
   const updatePauseSeconds = (next: number) => {
     const clamped = Math.max(5, Math.min(300, next))
     setPauseSeconds(clamped)
     void setItem(PAUSE_SECONDS_STORAGE_KEY, String(clamped))
   }
   ```

Verify:

```bash
cd /home/april/glacier && pnpm exec tsc --noEmit
```

Expected: no errors.

Commit: `git commit -am "persist pause seconds via preferences wrapper"`

### Task 6 — Update `src/app/(frontend)/paused/page.tsx`

1. Add import:
   ```ts
   import { getItem } from '@/lib/storage'
   ```
2. Replace the load `useEffect` (lines 17–30):
   ```tsx
   useEffect(() => {
     let cancelled = false
     void (async () => {
       const saved = await getItem(STORAGE_KEY)
       if (cancelled || !saved) return
       const parsed = Number.parseInt(saved, 10)
       if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 300) {
         setSecondsLeft(parsed)
         setTotalSeconds(parsed)
       }
     })()
     return () => {
       cancelled = true
     }
   }, [])
   ```

Verify:

```bash
cd /home/april/glacier && pnpm exec tsc --noEmit
```

Expected: no errors.

Commit: `git commit -am "read pause seconds via preferences wrapper"`

### Task 7 — Rebuild the web export and sync Android

```bash
cd /home/april/glacier
pnpm run build
npx cap sync android
```

Expected: `pnpm run build` succeeds and prints `Export`/`out/` output with
`out/index.html` present. `npx cap sync android` reports it copied web assets to
`android/app/src/main/assets/public/` and added the Preferences plugin.

Verify plugin registration:

```bash
cd /home/april/glacier
cat android/app/src/main/assets/capacitor.plugins.json
```

Expected: the JSON array now contains an entry for `@capacitor/preferences`
(e.g. `["@capacitor/preferences"]`). If it is still `[]`, re-check that the
package is in `package.json` `dependencies` and re-run `npx cap sync android`.

Commit: `git add out android && git commit -m "sync android shell with preferences plugin"`

### Task 8 — Gradle build (proves the native module links)

```bash
cd /home/april/glacier/android
ANDROID_HOME="$ANDROID_HOME" ANDROID_SDK_ROOT="$ANDROID_SDK_ROOT" ./gradlew assembleDebug
```

(Keep the skill guidance in mind: pass `ANDROID_HOME`/`ANDROID_SDK_ROOT`
explicitly and confirm the `Using Android SDK:` line is correct.)

Expected: `BUILD SUCCESSFUL` and APK at
`android/app/build/outputs/apk/debug/app-debug.apk`.

### Task 9 — Format

```bash
cd /home/april/glacier && pnpm run format
```

Expected: oxfmt runs clean (no errors).

### Task 10 — Manual browser verification (persistence round-trip)

With the dev server running on `$PORT` (preview panel):

1. Change profile name / toggle theme dark → state survives a full page reload.
2. Pause seconds slider → reopen the Settings page after reload → value retained.
3. Open a paused app screen → configured pause seconds are used.
   Expected: all three persist across reload, same as before the refactor.

---

## Validation summary

- Static typecheck: `pnpm exec tsc --noEmit` (clean) — the only real gate,
  because `next.config.ts` disables build-time type errors.
- Web build: `pnpm run build` → `out/index.html`.
- Native plugin linkage: `npx cap sync android` + `capacitor.plugins.json`
  contains `@capacitor/preferences`.
- Native build: `./gradlew assembleDebug` → APK.
- Behavior: manual round-trip in Task 10.
- No Kotlin changes; `GlacierPlugin.kt` / `MainActivity.kt` untouched.

## Risks, tradeoffs, and open questions

- Importing `@capacitor/preferences` at module scope is expected to be safe
  during Next.js build-time prerender (its web impl accesses `window` only at
  call time). If `pnpm run build` throws a `window is not defined` during
  prerender, fall back to lazy-loading it inside `getItem`/`setItem` via
  `const { Preferences } = await import('@capacitor/preferences')`.
- The web path intentionally keeps using `localStorage` (not Preferences' own
  web fallback) to stay byte-identical with today's behavior and existing
  stored data. This means three `localStorage` references remain, but all go
  through `src/lib/storage.ts`.
- The `glacier_theme` cookie (dark mode) is left as-is; it is web-only and
  dark mode already persists through `glacier_user_data_v1.darkMode`. Out of
  scope, but can be consolidated later if desired.
- Open question for the user: there is no test framework in this repo, so this
  plan verifies via typecheck/build/`cap sync`/Gradle/manual checks rather than
  a RED-GREEN unit test. Adding vitest + tests for `loadLocalUserState`
  parsing/storage would be a separate, larger change — say the word if you want
  it.
