# Android Screen-Time API → Homepage UI Connector

## Goal

Pipe real Android `UsageStatsManager` screen-time data through a native Capacitor plugin method into the existing "Usage & daily limits" section at the bottom of the homepage, replacing the current hard-coded `appUsage` array and total.

**Aggregation lives in Kotlin.** The native plugin reads Android's usage database, computes the total / app count / top rows over the full app list, and ships display-ready numbers to the TS side. `src/lib/usage.ts` does NOT think about the data — it only formats values and maps app names to the frontend's design registry (colors/marks/categories) for rendering. The web build shows an honest empty state; no dummy data anywhere after wiring.

## Current context / assumptions

- Next.js 16 App Router + React 19 + Tailwind v4, **static export** (`output: 'export'`, webDir `out/`), wrapped in a Capacitor Android shell (Capacitor 8.6.3, Kotlin, AGP; `minSdk 24`, `target/compile 36`).
- Homepage: `src/app/(frontend)/page.tsx` renders `<GlacierApp socialData={DUMMY_SOCIAL_DATA} />`. Inside `GlacierApp.tsx`, the bottom section is `<UsageContent darkMode={darkMode} />` (line 1835).
- `UsageContent` (`src/components/GlacierApp.tsx:900`) currently shows HARD-CODED fake data: a module-level `appUsage` array (lines 485–520: Instagram 1h42m, YouTube 58m, …), a hard-coded total "4h 37m" (line 970), "69% / 6h 30m daily limit / 1h 53m remaining" (lines 982–990), an hourly bar chart (line 993), and per-app "weekly usage report" dialogs. This is exactly the UI to replace.
- Native bridge already exists: `GlacierPlugin.kt` (registered in `MainActivity.onCreate` via `registerPlugin`, Capacitor 8 style) exposes only `getPlatformInfo`. The TS side already wraps it in `src/lib/capacitor.ts` under a `window.Glacier` global. We extend this same pattern.
- **No test runners anywhere yet.** Two must be added:
  - TS: **vitest** (the only new devDependency in `package.json`).
  - Kotlin: **JUnit** is already a dependency in `android/app/build.gradle` (`testImplementation "junit:junit:$junitVersion"`) and the `src/test/java/` scaffold already exists — a Kotlin unit-test task only needs tests written and a `./gradlew testDebugUnitTest` run.
- The project is a **prototype for user evaluation** (does real screen-time help people avoid procrastinating?), deployed to Android only, **not published to the Play Store**. `QUERY_ALL_PACKAGES` is therefore acceptable.
- Server Components cannot call `window` or the Capacitor bridge; `UsageContent` is already a client component (uses `useState`/`useEffect`), so wiring the fetch there is correct.

## Architecture / proposed approach

Add two `@PluginMethod`s to the existing `GlacierPlugin`:

1. `getUsageStats(call)` — guarded by an `AppOpsManager` usage-access check; when `granted:false` it returns `{ granted:false }` only (NO runtime permission dialog — `PACKAGE_USAGE_STATS` is a special-access permission). When granted, query `UsageStatsManager` for today's per-app foreground time, feed the raw list into a **pure, JUnit-tested** Kotlin aggregation object, and return `{ granted:true, totalMinutes, totalAppCount, apps: [{appName, minutes}] }` — total + count computed over ALL apps, `apps` trimmed to the top 6.
2. `openUsageAccessSettings(call)` — deep-links to `Settings.ACTION_USAGE_ACCESS_SETTINGS` so the UI can hand the user straight to the grant screen.

Expose both through `src/lib/capacitor.ts`. Use `src/lib/usage.ts` (a thin, vitest-tested mapping module) to turn the native rows into the `appUsage`-shaped render rows by matching against `INSTALLED_APPS` (colors/marks/categories) with a stable generated fallback. `UsageContent` fetches on mount when native, refetches on app resume, and renders one of four states: real rows, honest empty state ("No app usage today"), a native denied-warning with an Enable button, or the web empty state.

The old dummy `appUsage`, the "18% from your daily average" line, and the per-app weekly-report dialogs are **removed entirely**.

## User decisions (settled — do not revisit)

| #            | Decision                                                                                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Total        | Totals/aggregation computed in Kotlin (native); `usage.ts` only formats + maps rows to the frontend registry for display.                                              |
| Q2           | Usage access denied on native → warning in the usage cards + "Enable usage access" button (deep-links via `openUsageAccessSettings`). NO dummy data fill.              |
| Q3           | Real total + per-app rows for today. Hourly bar chart STAYS but gets an explicit "sample data" label. Weekly numbers deferred (out of scope).                          |
| Q4           | Refetch on native app resume (`App.appStateChange`); web mounts once.                                                                                                  |
| Q5           | `QUERY_ALL_PACKAGES` accepted (prototype, not Play-published).                                                                                                         |
| Q6           | Granted with zero usage → honest "No app usage today" empty state. **Dummy `appUsage` completely wiped** once the API is wired.                                        |
| Q7           | "18% from your daily average" line removed on real data (no history to back it).                                                                                       |
| Q8           | Web preview shows the same honest empty state — the fake array is gone everywhere.                                                                                     |
| Q9           | Per-app weekly-report dialog removed entirely.                                                                                                                         |
| Q10          | Show top 6 rows; footer line `+ n more apps not shown`. Header "Today · N apps" and all sums reflect the FULL underlying list (`totalAppCount`), not just the 6 shown. |
| Kotlin tests | Kotlin unit-test suite (JUnit) for the pure aggregation, separate from the TS vitest suite.                                                                            |

## Step-by-step tasks

Each code task follows TDD: write failing test → run to see it fail → implement → run to see it pass → commit.

---

### Task 0 — Add the TS test runner (vitest)

- File: `package.json`.
- Command: `pnpm add -D vitest` (installs latest vitest; Node ≥24 is fine).
- Add a `test` script: `"test": "vitest run"`.
- Verify: `pnpm test` runs (an empty suite exits 0); `pnpm run build` still succeeds (vitest is not imported by app code). Vitest's version is checked via `pnpm exec vitest --version`, not `pnpm test --version`.

---

### Task 1 (TDD) — Pure TS display-mapping module

Build the TS display layer: `src/lib/usage.ts` (pure functions, no Capacitor imports) plus its test. This module does NOT aggregate data — it receives pre-computed rows from native and only formats + maps to the design registry.

File: `src/lib/usage.ts`

```ts
export interface NativeUsageStat {
  appName: string // already label-resolved in Kotlin
  minutes: number // already a positive integer
}

export interface UsageSummary {
  granted: boolean
  totalMinutes: number // summed over ALL apps on device, done in Kotlin
  totalAppCount: number // count of ALL apps with usage today, done in Kotlin
  apps: NativeUsageStat[] // top 6, already selected in Kotlin
}

export interface RegistryApp {
  name: string
  category: string
  color: string
  mark: string
}

export interface UsageRow {
  name: string
  category: string
  time: string
  minutes: number
  color: string
  mark: string
}

export const TOP_ROWS = 6

const PALETTE = [
  '#ef799b',
  '#f26464',
  '#53bd8c',
  '#58a7dc',
  '#e9a458',
  '#47b87d',
  '#915ce6',
  '#3b82c4',
  '#e6635a',
  '#2b3240',
  '#845ec2',
  '#4b9be0',
]

export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  const hours = Math.floor(m / 60)
  const mins = m % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}

function firstTwoChars(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  return trimmed.length >= 2 ? trimmed.slice(0, 2) : trimmed
}

export function buildUsageList(stats: NativeUsageStat[], registry: RegistryApp[]): UsageRow[] {
  return stats
    .filter((s) => s.minutes > 0)
    .map((s, i) => {
      const known = registry.find((a) => a.name.toLowerCase() === s.appName.toLowerCase())
      const color = known?.color ?? PALETTE[i % PALETTE.length]
      return {
        name: known?.name ?? s.appName,
        category: known?.category ?? 'Other',
        time: formatMinutes(s.minutes),
        minutes: s.minutes,
        color,
        mark: known?.mark ?? firstTwoChars(s.appName),
      }
    })
}
```

(Note: native returns `appName` only; the packageName→registry match that an earlier draft had is not needed, because Kotlin resolves friendly labels via `loadLabel` before anything reaches TS.)

File: `tests/usage.test.ts`

```ts
import { describe, expect, it } from 'vitest'
import { buildUsageList, formatMinutes, TOP_ROWS } from '../src/lib/usage'

const REGISTRY = [
  { name: 'Instagram', category: 'Social', color: '#ef799b', mark: 'Ig' },
  { name: 'YouTube', category: 'Entertainment', color: '#f26464', mark: 'Yt' },
]

describe('formatMinutes', () => {
  it('formats minutes as compact duration', () => {
    expect(formatMinutes(102)).toBe('1h 42m')
    expect(formatMinutes(58)).toBe('58m')
    expect(formatMinutes(60)).toBe('1h')
    expect(formatMinutes(0)).toBe('0m')
    expect(formatMinutes(-5)).toBe('0m')
  })
})

describe('buildUsageList', () => {
  it('maps known apps to registry colors/marks and formats time', () => {
    const rows = buildUsageList([{ appName: 'Instagram', minutes: 102 }], REGISTRY)
    expect(rows[0]).toMatchObject({
      name: 'Instagram',
      category: 'Social',
      color: '#ef799b',
      mark: 'Ig',
      minutes: 102,
      time: '1h 42m',
    })
  })

  it('falls back to generated color and mark for unknown apps', () => {
    const rows = buildUsageList([{ appName: 'Spotify', minutes: 24 }], REGISTRY)
    expect(rows[0]).toMatchObject({ name: 'Spotify', category: 'Other' })
    expect(rows[0].mark).toBe('Sp')
  })

  it('filters out non-positive minutes', () => {
    const rows = buildUsageList(
      [
        { appName: 'A', minutes: 10 },
        { appName: 'B', minutes: 0 },
      ],
      REGISTRY,
    )
    expect(rows).toHaveLength(1)
  })
})

describe('TOP_ROWS', () => {
  it('exposes a top-rows cap of 6 for the visible list', () => {
    expect(TOP_ROWS).toBe(6)
  })
})
```

- Verify (RED): `pnpm test` → fails (module `../src/lib/usage` not found).
- Implement `src/lib/usage.ts`, `pnpm test` → passes (GREEN). Commit.

---

### Task 2 — Add `PACKAGE_USAGE_STATS` permission + app visibility

- File: `android/app/src/main/AndroidManifest.xml`, inside the top-level `<manifest>` (below the existing `<uses-permission android:name="android.permission.INTERNET" />`):
  ```xml
  <uses-permission android:name="android.permission.PACKAGE_USAGE_STATS" />
  <uses-permission android:name="android.permission.QUERY_ALL_PACKAGES" />
  ```
- `QUERY_ALL_PACKAGES` is needed on API 30+ to resolve other apps' display labels via `PackageManager`. It's Play-restricted, but this prototype is NOT Play-published (settled), so we keep it.
- Verify: `grep PACKAGE_USAGE_STATS android/app/src/main/AndroidManifest.xml` returns the line.

---

### Task 3 (TDD) — Native aggregation object + JUnit tests

Extract the pure aggregation into a plain Kotlin class that the `@PluginMethod` calls — so the real math is JVM-testable with JUnit (no emulator, no Robolectric).

File: `android/app/src/main/java/com/example/hcigroupproject/glacier/UsageSummarizer.kt`

```kotlin
package com.example.hcigroupproject.glacier

// Decoupled input: one stat per app, before filtering. Units are milliseconds.
data class AppStat(val appName: String, val foregroundMillis: Long)

data class UsageSummary(
    val totalMinutes: Int,   // summed over ALL apps (>= 0)
    val totalAppCount: Int,  // apps with > 0 foreground time
    val topApps: List<Pair<String, Int>>, // (appName, minutes), sorted desc, capped at topN
)

object UsageSummarizer {
    fun summarize(stats: List<AppStat>, topN: Int): UsageSummary {
        val positive = stats.filter { it.foregroundMillis > 0 }
        val byMinutes = positive.map {
            Pair(it.appName, (it.foregroundMillis / 60000L).toInt())
        }
        val total = byMinutes.sumOf { it.second }
        return UsageSummary(
            totalMinutes = total,
            totalAppCount = byMinutes.size,
            topApps = byMinutes.sortedByDescending { it.second }.take(topN),
        )
    }
}
```

File: `android/app/src/test/java/com/example/hcigroupproject/glacier/UsageSummarizerTest.kt`

```kotlin
package com.example.hcigroupproject.glacier

import org.junit.Assert.assertEquals
import org.junit.Test

class UsageSummarizerTest {
    private val stats = listOf(
        AppStat("Instagram", 102 * 60_000L),
        AppStat("YouTube", 58 * 60_000L),
        AppStat("Spotify", 24 * 60_000L),
        AppStat("Zero", 0L),
    )

    @Test
    fun `excludes non-positive foreground time from everything`() {
        val s = UsageSummarizer.summarize(stats, 6)
        assertEquals(3, s.totalAppCount)
        assertEquals(102 + 58 + 24, s.totalMinutes)
        assertEquals(0, s.topApps.count { it.second <= 0 })
    }

    @Test
    fun `total sums ALL apps, not just the returned top rows`() {
        val s = UsageSummarizer.summarize(stats, 2)
        assertEquals(2, s.topApps.size)
        assertEquals(102 + 58 + 24, s.totalMinutes) // total still covers all 3
    }

    @Test
    fun `sorts top apps by minutes descending`() {
        val s = UsageSummarizer.summarize(stats, 6)
        assertEquals("Instagram", s.topApps[0].first)
        assertEquals("YouTube", s.topApps[1].first)
        assertEquals(102, s.topApps[0].second)
    }

    @Test
    fun `caps the returned list at topN`() {
        val s = UsageSummarizer.summarize(stats, 1)
        assertEquals(1, s.topApps.size)
    }

    @Test
    fun `empty input yields empty summary`() {
        val s = UsageSummarizer.summarize(emptyList(), 6)
        assertEquals(0, s.totalMinutes)
        assertEquals(0, s.totalAppCount)
        assertEquals(0, s.topApps.size)
    }
}
```

- Verify (RED): `cd android && ANDROID_HOME=$ANDROID_SDK_ROOT ./gradlew testDebugUnitTest` → new test class fails to compile (file missing).
- Create `UsageSummarizer.kt`, re-run → passes (GREEN). Commit.

---

### Task 4 — Native `getUsageStats` + `openUsageAccessSettings` plugin methods

File: `android/app/src/main/java/com/example/hcigroupproject/glacier/GlacierPlugin.kt` (extend the existing file; keep `getPlatformInfo`).

Imports to add:

```kotlin
import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.provider.Settings
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import java.util.Calendar
```

Add inside the class `GlacierPlugin`:

```kotlin
@PluginMethod
fun getUsageStats(call: PluginCall) {
    val ctx = context
    val appOps = ctx.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager
    val granted = appOps?.let { ops ->
        val op = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ops.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName
            )
        } else {
            @Suppress("DEPRECATION")
            ops.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName
            )
        }
        op == AppOpsManager.MODE_ALLOWED
    } ?: false

    val result = JSObject()
    result.put("granted", granted)
    if (!granted) {
        result.put("totalMinutes", 0)
        result.put("totalAppCount", 0)
        result.put("apps", JSArray())
        call.resolve(result)
        return
    }

    val usageStatsManager = ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
    if (usageStatsManager == null) {
        result.put("totalMinutes", 0)
        result.put("totalAppCount", 0)
        result.put("apps", JSArray())
        call.resolve(result)
        return
    }

    val cal = Calendar.getInstance()
    cal.set(Calendar.HOUR_OF_DAY, 0)
    cal.set(Calendar.MINUTE, 0)
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)

    val stats = usageStatsManager.queryUsageStats(
        UsageStatsManager.INTERVAL_DAILY, cal.timeInMillis, System.currentTimeMillis()
    )
    val pm = ctx.packageManager
    val appStats = stats
        .filter { it.packageName != ctx.packageName }
        .map { usage ->
            val time = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                usage.totalTimeInForeground
            } else {
                usage.totalTime
            }
            val label = try {
                pm.getApplicationInfo(usage.packageName, 0).loadLabel(pm).toString()
            } catch (e: Exception) {
                usage.packageName
            }
            AppStat(label, time)
        }

    val summary = UsageSummarizer.summarize(appStats, topN = 6)

    result.put("totalMinutes", summary.totalMinutes)
    result.put("totalAppCount", summary.totalAppCount)
    val arr = JSArray()
    for ((label, minutes) in summary.topApps) {
        val entry = JSObject()
        entry.put("appName", label)
        entry.put("minutes", minutes)
        arr.put(entry)
    }
    result.put("apps", arr)
    call.resolve(result)
}

@PluginMethod
fun openUsageAccessSettings(call: PluginCall) {
    val ctx = context
    try {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(intent)
        call.resolve()
    } catch (e: Exception) {
        call.reject("Unable to open usage access settings", e)
    }
}
```

- The plugin method is a thin wrapper; all data math lives in the JUnit-tested `UsageSummarizer`.
- Note: the hour-level bucketing/timezone caveat of `queryUsageStats` (a returned interval may start on the previous evening's boundary) is accepted as approximate "today" for this prototype.
- Verify (native): `cd android && ANDROID_HOME=$ANDROID_SDK_ROOT ./gradlew assembleDebug testDebugUnitTest` compiles AND tests pass. (See capacitor-android skill pitfalls: pass `ANDROID_HOME`/`ANDROID_SDK_ROOT` explicitly and confirm the "Using Android SDK:" line.)

---

### Task 5 (TDD) — TS bridge + shared type

File: `src/lib/capacitor.ts`. Expand the `Window.Glacier` global and add wrappers.

Full new content:

```ts
import { Capacitor } from '@capacitor/core'
import type { UsageSummary } from './usage'

declare global {
  interface Window {
    Glacier?: {
      getPlatformInfo: () => Promise<{ platform: string; sdkVersion: number; model: string }>
      getUsageStats: () => Promise<UsageSummary>
      openUsageAccessSettings: () => Promise<void>
    }
  }
}

export async function getPlatformInfo() {
  if (!Capacitor.isNativePlatform()) {
    return { platform: 'web', sdkVersion: null, model: null }
  }
  // @ts-ignore — Glacier plugin is registered natively
  return window.Glacier?.getPlatformInfo() ?? { platform: 'android', sdkVersion: null, model: null }
}

export async function getUsageData(): Promise<UsageSummary> {
  if (!Capacitor.isNativePlatform()) {
    return { granted: false, totalMinutes: 0, totalAppCount: 0, apps: [] }
  }
  // @ts-ignore — Glacier plugin is registered natively
  return (
    window.Glacier?.getUsageStats() ?? {
      granted: false,
      totalMinutes: 0,
      totalAppCount: 0,
      apps: [],
    }
  )
}

export async function openUsageAccessSettings() {
  if (!Capacitor.isNativePlatform()) return
  // @ts-ignore — Glacier plugin is registered natively
  await window.Glacier?.openUsageAccessSettings()
}
```

- The bridge is intentionally thin; all real logic lives in `UsageSummarizer` (Kotlin) and `usage.ts` (TS).
- Verify: `pnpm exec tsc --noEmit` passes (ignores the intentional `@ts-ignore`s).

---

### Task 6 (TDD) — Wire real data into UsageContent

Rework `UsageContent` in `src/components/GlacierApp.tsx` and delete the dummy/fake paths.

1. Imports: add `import { getUsageData, openUsageAccessSettings } from '@/lib/capacitor'`, `import { buildUsageList, formatMinutes, type UsageRow, type UsageSummary, TOP_ROWS } from '@/lib/usage'`, `import { Capacitor } from '@capacitor/core'`, and `import { App as CapacitorApp } from '@capacitor/app'`.
2. **Delete** the module-level dummy `appUsage` array (lines 485–520). Keep `INSTALLED_APPS`, `DEFAULT_APP_LIMITS`, `MIN/MAX_APP_LIMIT_MINUTES` (the limits / Edit-limits feature is unchanged).
3. Inside `UsageContent`, add state:
   ```tsx
   const [capNative, setCapNative] = useState(false)
   const [summary, setSummary] = useState<UsageSummary | null>(null)
   ```
   set `capNative` once from `Capacitor.isNativePlatform()`.
4. Add a `useEffect` (runs only when `capNative`):
   ```tsx
   useEffect(() => {
     if (!capNative) return
     let cancelled = false
     const load = async () => {
       const data = await getUsageData()
       if (!cancelled) setSummary(data)
     }
     load()
     const app = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
       if (isActive) load()
     })
     return () => {
       cancelled = true
       app?.then((l) => l.remove())
     }
     // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [capNative])
   ```
   This handles both the mount fetch (Q4) and the resume refetch. `CapacitorApp` is the official Capacitor core plugin for `appStateChange`.
5. Derive the rendered state:
   ```tsx
   const granted = summary?.granted ?? false
   const hasApps = (summary?.apps.length ?? 0) > 0
   const liveRows: UsageRow[] = summary ? buildUsageList(summary.apps, INSTALLED_APPS) : []
   const usageRows = capNative ? liveRows : [] // web → empty
   const totalAppCount = summary?.totalAppCount ?? 0
   const displayTotalMinutes = summary?.totalMinutes ?? 0
   const moreCount = Math.max(0, totalAppCount - TOP_ROWS)
   ```
6. Render states (replace the old hard-coded block):
   - **Web (non-native):** render the usage card header + a single honest empty-state row — `No app usage today` (Q6/Q8). No dummy rows, no total ring/bars.
   - **Native && !granted:** same header + empty-state row, PLUS a warning row with an "Enable usage access" button calling `openUsageAccessSettings()` (Q2).
   - **Native && granted && !hasApps:** `No app usage today` empty state (Q6).
   - **Native && granted && hasApps (real data):**
     - Total (line ~970): replace `4<span>h</span> 37<span>m</span>` with `{formatMinutes(displayTotalMinutes)}`. Simplify the markup (drop the inner `<span>` unit-tint styling; acceptable cosmetic loss).
     - Daily limit (lines ~982–990): `DAILY_LIMIT_MINUTES = 390` (6h 30m; literal stays for the label); `goalPct = Math.min(100, Math.round((displayTotalMinutes / DAILY_LIMIT_MINUTES) * 100))`; `remaining = Math.max(0, DAILY_LIMIT_MINUTES - displayTotalMinutes)` rendered as `{formatMinutes(remaining)} remaining`.
     - Header (line ~1041): `Today · {totalAppCount} apps` (full underlying count, Q10).
     - List (line ~1052): `{liveRows.map(...)}`; key by `app.name`.
     - Footer under the list: `+ {moreCount} more apps not shown` (only when `moreCount > 0`).
     - Limits mapping: `appLimits[app.name] === undefined ? (DEFAULT_APP_LIMITS[app.name] ?? 60) : appLimits[app.name]` — known apps match `DEFAULT_APP_LIMITS`; unknown apps fall back to 60m. Existing logic handles this.
   - **Remove** the fabricated "18% from your daily average" line (Q7) and the per-app weekly-report dialogs + all `weeklyMinutes`/`weeklyTime`/`reportId` code (Q9).
   - **Bar chart** (line ~993): keep the hard-coded hourly bars, but add a small visible caption — e.g. `Sample data — hourly breakdown`. (Q3)
7. Ensure `formatMinutes`, `UsageRow`, `UsageSummary`, `TOP_ROWS`, `buildUsageList` are exported from `@/lib/usage` (they are, from Task 1).

Test/verification:

- Tests are already in `tests/usage.test.ts` (Task 1), including the `TOP_ROWS` reproducibility guard. No new TS unit needed here — the only new derivations (`moreCount`, `goalPct`) are trivial arithmetic on Kotlin-provided numbers.
- Type gate: `pnpm exec tsc --noEmit` passes.
- Full build: `pnpm run build` succeeds (web shows the honest empty state).
- Native smoke check (manual): build the APK, install, granted case → top 6 real apps + total; denied case → warning + Enable button opens Settings. (Cannot be automated headlessly; documented manual acceptance step.)

---

### Task 7 — Format + final verification

- Files: unchanged from prior tasks.
- Run:
  - `pnpm test` (all TS tests pass).
  - `pnpm run format` (oxfmt — auto-formats `src/**` and `tests/**`; expect no diffs if clean).
  - `pnpm run build` (succeeds, static export present at `out/index.html`, route table stays static).
  - `cd android && ANDROID_HOME=$ANDROID_SDK_ROOT ./gradlew assembleDebug testDebugUnitTest` (APK compiles; Kotlin unit tests pass).
- Commit final state with a message like `Connect Android screen-time usage to homepage UI`.

## Tests / validation

- **TS (vitest):** `tests/usage.test.ts` covers `formatMinutes`, `buildUsageList` (known-app registry match, unknown-app fallback, non-positive filtering), and the `TOP_ROWS` cap. Run with `pnpm test`.
- **Kotlin (JUnit):** `UsageSummarizerTest.kt` covers total-over-all-apps, top-N cap, descending sort, non-positive exclusion, and empty input. Run with `android/./gradlew testDebugUnitTest`. This is the portion that guarantees the total computed on-device is correct, independent of the Android framework.
- **Type gate:** `pnpm exec tsc --noEmit` (tsconfig has `ignoreBuildErrors: true`, so rely on the explicit `tsc --noEmit`).
- **Web build:** `pnpm run build` succeeds; browser preview shows the honest empty state (no dummy rows).
- **Native:** `./gradlew assembleDebug` compiles; on-device: granted → real top-6 + total; denied → warning + Enable button. Android-framework interactions are manually tested (cannot be headlessly tested).
- AGENTS-style delivery check: home page stays static (no Server Component handlers introduced; usage fetch is a client `useEffect`). No Auth/permission added (usage-access is a system special permission, not OAuth). Confirm the page route table stays static after build.

## Risks, tradeoffs, and open questions

- **Usage-access permission is user-gated.** `PACKAGE_USAGE_STATS` is granted in Settings → Usage access, not by a dialog. The UI now surfaces a warning + deep-link button on native when denied, so the user is guided to enable it. No runtime permission dialog attempted.
- **`QUERY_ALL_PACKAGES` is Play-restricted.** Accepted here because the prototype is not Play-distributed. For any future store publication, package-visibility `queries` would need revisiting (you can't enumerate every package, so label lookup is genuinely constrained).
- **`queryUsageStats` "today" is approximate.** The daily interval bucket it returns can start on the previous evening's boundary, so a stat that elapses across midnight may bleed in. Accepted for a prototype.
- **App display names vs. registry names may not align.** A real device label that isn't in `INSTALLED_APPS` falls through to a generated color/mark and "Other" category for display. Acceptable for a first connector (the per-app limit still applies via the `?? 60` fallback). Localized labels may also differ from registry names.
- **The hourly bar chart stays hard-coded/sample.** Real hourly distribution needs a more expensive `queryEvents` + bucketing pass in Kotlin; explicitly not in scope. It carries an honest "sample data" label.
- **The web build shows an empty state, not sample data.** This is intentional: the dummy `appUsage` array is deleted entirely once wiring lands, so browser preview shows blank usage cards. Visual QA of the populated design must be done on the Android device.
- **`tsconfig` `ignoreBuildErrors` is on** — a Next build can hide type errors. The explicit `pnpm exec tsc --noEmit` step is the real gate; do not skip it.
- **No emulator/device for automated native assertion.** The on-device manual step is the only true end-to-end check; CI can verify compile via `assembleDebug` and the pure logic via `testDebugUnitTest`.
- **Deferred (follow-up, not v1):** real weekly numbers (needs 7-day `queryUsageStats` bucketing + historical averages in Kotlin, JUnit-tested) — the weekly figures already live in the OS settings app, which is fine for this prototype's evaluation; live hourly bar chart with real bucketing; any future store publication restriction on `QUERY_ALL_PACKAGES`.
