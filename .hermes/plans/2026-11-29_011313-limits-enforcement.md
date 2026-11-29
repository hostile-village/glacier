# Glacier — Per-App Limits: Storage + Enforcement Plan

Status: DESIGN INTERVIEW (grilling session) — COMPLETE 2026-11-29. Design
tree empty; all rounds answered. Awaiting the user's final confirmation of
shared understanding before any implementation. Note (round 4): the
PauseDecider refactor is explicitly DROPPED — no extraction, no new JUnit
tests; the limit gate stays inline in AppWatcherService.onWatchTick.
Last updated: 2026-11-29.
Plan written against: branch `android-deploy`, commit 44b9f13, clean tree
(pre-merge); re-validated at commits a90e566 (merged) + 3b13968 (whitelist
indicator).

## Post-merge re-validation (done 2026-11-29)

The merge landed (a90e566) and the whitelist indicator shipped after it
(3b13968). All blast-radius files were re-read against the merged tree.
Deltas vs. the pre-merge assumptions:

- Decision 7 is IMPLEMENTED: `GlacierPlugin.getWhitelist()` +
  `UNBLOCKABLE_PACKAGES` as a public `val`, badge + locked editor controls,
  web hydration on App mount. No work remains there.
- Decisions 1, 2, 5, 6 are NOT implemented. The limits editor
  (src/components/GlacierApp.tsx `UsageContent`) is name-keyed React state
  labeled "preview-only and not saved yet"; presets and "Reset defaults"
  still exist (contradicting locked decision 4 — resolved in round 3 Q1).
- The watcher still overlays every open with `?app=<label>` only, so finding
  2's bug (overlay countdown always reads the 2 s default: the raw WebView
  has no Capacitor bridge and a separate empty localStorage) is LIVE.
- `getUsageStats` returns labels only (no packageName); usage rows join the
  catalog by NAME today.
- Onboarding pages are still empty shells (round 3: OUT of scope, Q8).
- Archived plan 2026-11-29_135138-steady-state-repause (PauseDecider) was
  NEVER applied; the steady-state re-pause behavior it was about already
  exists inline in onWatchTick (PAUSE_INTERVAL_MS / DECLINED_RECHECK_MS
  intact). Per round 4 the refactor is dropped entirely — no extraction, no
  new JUnit tests; the limit gate will be implemented inline.

## Goal

1. Make the per-app limits edited in the UI actually persist until midnight via
   @capacitor/preferences (SharedPreferences on device, localStorage on web).
2. Make the native app watcher overlay the paused flow ONLY for an app whose
   daily limit is exceeded, re-checking on every open/cadence tick.
3. Show an indicator in the limit-selection UI when an app is part of the
   global (system-only) whitelist of unblockable apps.

## Decisions (locked in grilling, rounds 1–2)

1. Identity — real apps, not the Figma dummy list. The 20-app INSTALLED_APPS
   registry (Instagram, Safari, Messages, ...) is a Figma design artifact.
   Replace it with the real app list supplied from Kotlin. Limits keyed by
   Android package name; display name = app label.
2. Storage — web-owned via @capacitor/preferences. One JSON key
   `glacier_app_limits_v1` written through `src/lib/storage.ts` (native:
   SharedPreferences group "CapacitorStorage", keys unprefixed; web:
   localStorage). The native watcher reads the same SharedPreferences file
   directly on every check — no push/sync layer, no new plugin methods for
   limits storage. The edit UI round-trips through the same store as the rest
   of the app.
3. Enforcement window — daily since midnight. Same window as the visible usage
   report (queryUsageStats(INTERVAL_DAILY, start-of-day → now)).
4. Defaults — EMPTY. No presets. An app is limited only if the user (or the
   onboarding questionnaire) sets a limit. Apps with no entry or "No limit"
   (null) are never overlaid.
5. Post-exceeded behavior — keep the existing soft gate. Flow unchanged
   (countdown → confirm/penalty → Continue = 10 min quiet; NO = 30 s recheck;
   cadence re-overlays if still exceeded even without a re-open). Only the
   trigger changes: overlay fires when the app HAS a limit AND today's usage ≥
   limit, instead of on every app open.
6. Overlay is read-only, URL-fed (reconciliation). The main app owns writes;
   the native watcher passes limit/usage/pause_seconds into the overlay URL at
   showOverlay time, extending the existing `?app=<name>`. The paused pages
   render from URL params; they call storage.ts only when params are absent
   (dev/preview). This also fixes a latent bug (finding 2 below).
7. Whitelist indicator — the limit-selection UI shows a badge AND locked
   (disabled) controls for whitelisted apps. The whitelist is system-only:
   UNBLOCKABLE_PACKAGES + resolved launcher + Glacier itself. The whitelisted
   flag is computed per-app in Kotlin from that single native source, so the UI
   can't drift from enforcement. Not user-writable.

## Decisions (locked in grilling, round 3 — 2026-11-29)

8. Defaults — EMPTY confirmed (Q1). Presets are removed: no defaultLimit per
   app, `DEFAULT_APP_LIMITS` gone, "Reset defaults" button removed. Every app
   starts at "No limit"; the map fills only from the user's explicit edits
   (questionnaire later, out of scope). Enforcement is dormant until the user
   sets at least one limit.
9. Package-keyed identity everywhere (Q2). `getUsageStats` gains a
   `packageName` per app (native + TS types + summary). Web joins usage →
   catalog by package with label fallback; duplicate labels in the display
   are acceptable. Limits map stays `Record<packageName, minutes | null>`.
10. Persistence — auto-save (Q3): every editor change writes the whole
    `glacier_app_limits_v1` map through storage.ts. "Preview-only" copy is
    removed; there is no Save button.
11. Enforcement — state-based, every tick (Q4): the overlay fires when the
    foreground app has a limit AND today's usage ≥ limit, subject to the
    quiet windows (10 min after "continue", 30 s after "nevermind"). No
    throttling — simplicity over performance; the per-second tick reads
    limits + pause_seconds from SharedPreferences and queries today's usage
    for the foreground package. Whitelist/self/launcher gate stays first.
    Crossing the limit mid-session is caught on the next tick.
12. Overlay copy (Q5): the paused countdown screen renders a one-line limit
    context ("You've used 75m of your 60m Instagram limit") from the URL-fed
    params, and the countdown uses the URL-fed pause seconds.
13. Catalog (Q6/Q11 + Q7/Q13): ship `getAppCatalog` — launcher-visible apps
    (queryIntentActivities MAIN+LAUNCHER), dedupe by package, per-app
    packageName / label / whitelisted / todayMinutes. The web preview
    fallback (no native plugin) is an obviously-fake list — "app 1",
    "app 2", "app 3" — NOT the current Figma-named list. The Figma
    INSTALLED_APPS registry is deleted. Presentation on device (Q-A): the
    editor lists the catalog alphabetically, one deterministic palette color
    per package (hash of packageName), no category chips, each row shows
    today's minutes.
14. Onboarding (Q8): OUT of scope for this plan. No derive contract, no write
    path, no wiring — the questionnaire design lands first, then a future
    plan plugs answers → limits into the now-existing storage key.
15. Home breakdown scope (Q-B): stays top-6 by minutes — no union with limited
    apps. A limited app outside the top 6 shows no %-of-limit bar in the
    breakdown; its limit still enforces in the watcher.

## Key findings (verified this session)

1. The overlay WebView cannot use @capacitor/preferences. The watcher draws the
   paused flow in a raw WebView with no Capacitor bridge and a different origin
   (https://glacier.local via WebViewAssetLoader) than the main app
   (https://localhost — no `server` block in capacitor.config). In the overlay,
   storage.ts silently falls back to web localStorage, which is a SEPARATE,
   empty store for that origin. Nothing written by the main app is readable
   there.
2. Latent bug this implies: `glacier_pause_seconds` (written by SettingsPage to
   native SharedPreferences) is read by the overlay's paused page via
   storage.ts → on-device the overlay countdown is ALWAYS the 2 s default. The
   URL-fed design (decision 6) fixes this: native reads pause_seconds from
   SharedPreferences at show time and passes it in the URL.
3. Native can read web-written Preferences directly. @capacitor/preferences
   stores in SharedPreferences group "CapacitorStorage" with unprefixed keys
   (verified in plugin source), so the watcher can read `glacier_app_limits_v1`
   and `glacier_pause_seconds` via
   `getSharedPreferences("CapacitorStorage", MODE_PRIVATE)`.
4. What the native side hands the TS today is NOT a homescreen list and NOT
   all-installed apps: getUsageStats = "used since midnight, top 6 by minutes",
   no launcher filter, no system filter (only Glacier itself excluded) → system
   components with foreground activity can appear, and unused apps never do.
5. A launcher-query (PackageManager.queryIntentActivities(ACTION_MAIN +
   CATEGORY_LAUNCHER)) returns exactly the apps that typically show up on a
   homescreen, including system apps with launcher activities (Settings, Phone
   — both have MAIN+LAUNCHER on standard Android). Truly icon-less components
   (SystemUI, keyguard, permission controllers, telecom) have no launcher
   activity and stay out. Dedupe by package (some packages expose multiple
   launcher activities). Launcher-intent queries remain visible under Android
   11+ package-visibility filtering. Android R+ caveat: usage stats return null
   while the device is locked (watcher reads must treat that as "skip check",
   not as zero usage).
6. Watcher today: 1 s poll on UsageStatsManager; overlay only on
   ACTIVITY_RESUMED transitions; whitelist gate is the single choke point in
   showOverlay; PAUSE_INTERVAL_MS = 10 min after "continue",
   DECLINED_RECHECK_MS = 30 s after "nevermind". MainActivity registers
   GlacierPlugin (main WebView has the bridge); the overlay WebView has only
   the AndroidOverlay JS interface.
7. Onboarding pages (onboarding-questions, onboarding-questions-cont) are empty
   shells — no questions, no fields. The questionnaire design is being worked
   on separately.

## Proposed architecture

- Kotlin: `getAppCatalog` returning per launcher-visible app: `packageName`,
  `label`, `whitelisted: boolean`, `todayMinutes` (whitelisted flag from
  UNBLOCKABLE_PACKAGES + resolved launcher + own package). `getUsageStats`
  additionally returns `packageName` per entry (decision 9).
- Web: `Record<packageName, minutes | null>` under `glacier_app_limits_v1`;
  versioned key + one shared parse/validate helper (no schema/events in
  storage.ts today — components re-read on mount; whole-map auto-saves,
  decision 10).
- Watcher: every tick (state-based, decision 11), after the whitelist gate:
  read limits + pause_seconds from SharedPreferences and query today's usage
  for the foreground package; if the app has a limit and usage ≥ limit and no
  quiet window is active → showOverlay with
  `?app=<label>&limit=<min>&used=<min>&pause=<seconds>`. Mid-session crossing
  is caught on the next tick. The gate stays inline in onWatchTick — no
  PauseDecider extraction (round 4).
- Overlay pages: render entirely from URL params in the overlay context
  (countdown from pause; one context line from limit/used); keep the existing
  flow. storage.ts fallback only when params absent (dev/preview).
- Limits UI: catalog-driven (decision 13). On device: real launcher catalog,
  whitelisted = badge + locked, deterministic palette color per package, no
  categories (none exist natively), search covers the list. Off-native
  preview: obviously-fake "app 1 / app 2 / app 3" fallback.

## Blast radius (re-read post-merge; re-validated 2026-11-29)

- android/app/src/main/java/.../AppWatcherService.kt (state-based trigger gate,
  SharedPreferences limits read, usage query at tick, overlay URL params)
- android/app/src/main/java/.../GlacierPlugin.kt (getAppCatalog; getUsageStats
  - packageName)
- android/app/src/main/java/.../UsageSummarizer.kt (package-keyed AppStat)
- src/lib/storage.ts (glacier_app_limits_v1 parse/validate helpers)
- src/lib/usage.ts, src/lib/capacitor.ts, src/lib/whitelist.ts (catalog types,
  package-keyed joins)
- src/components/GlacierApp.tsx (catalog-driven limits UI: delete
  INSTALLED_APPS/DEFAULT_APP_LIMITS/reset, fake web fallback, auto-save,
  load on mount)
- src/app/(frontend)/paused/* (URL-fed rendering: app, limit, used, pause)
- src/components/SettingsPage.tsx (pause seconds — unchanged; the watcher
  reads the key natively and passes it in the URL)

## Resolved — round 3 (2026-11-29)

Q11 (catalog): YES — launcher-visible catalog via getAppCatalog. [decision 13]
Q12 (onboarding): NO mechanism now — wait for the designed questions. [14]
Q13 (preview fallback): (a) dev-only fallback, but obviously fake: "app 1 /
app 2 / app 3" entries, never the Figma-named list. [13]
New decisions this round: defaults empty (Q1), package-keyed usage (Q2),
auto-save (Q3), state-based every-tick enforcement (Q4), overlay limit
context line (Q5). See "Decisions (locked in grilling, round 3)".

## Post-merge todo — DONE (2026-11-29)

1. Re-read every file in Blast radius against the merged tree. ✔
2. Re-validated decisions + findings; one contradiction (presets vs. decision 4) surfaced and resolved in round 3 Q1. ✔
3. Re-opened Q11–Q13. ✔ (answered above)

## Resolved — whitelist indicator (branch whitelist-indicator-in-homescreen, 2026-11-29)

A clarify on mapping/wording timed out; implemented the most defensible
reading, with alternatives flagged below.

1. **Catalog:** the Figma list stays, but every entry now carries a real
   `packageName`, and three whitelisted system apps — Settings
   (com.android.settings), Phone (com.android.dialer), Clock
   (com.sec.android.app.clockpackage) — were added so the indicator is
   actually visible. Full real-catalog swap (getAppCatalog) remains future
   work (Q11).
2. **Indicator semantics (decision 7):** badge ("Protected") on the modal app rows
   and the home usage breakdown rows, PLUS locked editing in the detail view
   (guard panel, no slider, no Reset) — a limit on a whitelisted app can
   never be enforced, so offering one would be misleading. Alternative
   reading (badge only, editing stays enabled) rejected as misleading.
3. **Hydration:** new `GlacierPlugin.getWhitelist()` returns
   UNBLOCKABLE_PACKAGES ∪ resolved launcher — the exact `showOverlay` gate —
   so the UI reads the same source the watcher enforces. Web hydrates it
   once on app launch (`App` mount → `UsageContent` prop). `UNBLOCKABLE_PACKAGES`
   changed from `private` to `val` (single word) to be readable by the plugin.
4. **Web preview shows no badges by design:** the plugin wrapper returns
   `{ packages: [] }` off-native (there is no watcher in a browser). If the
   user wants the preview to mirror the list, that's a one-line fallback —
   deliberately NOT added to avoid a drifted mirror. Device behavior is the
   source of truth.
5. **Known limits:** catalog package names are static per entry, so a
   device whose dialer/clock package differs (e.g. Pixel com.google.android.dialer
   vs com.android.dialer) won't badge that row even though the watcher
   protects it — inherent to the mock catalog until getAppCatalog lands.
   Launcher resolution is duplicated (plugin + service); acceptable, 3 lines.
6. Verified: vitest 11/11, tsc clean, `next build` export OK, cap sync,
   `gradlew assembleDebug` + `testDebugUnitTest` OK. On-device visual check
   outstanding (needs test.py / USB phone).
