# Glacier — Per-App Limits: Storage + Enforcement Plan

Status: DESIGN INTERVIEW (grilling session) — PAUSED by user.
Last updated: 2026-11-29.
Plan written against: branch `android-deploy`, commit 44b9f13, clean tree.

## IMPORTANT — new code is being merged

The user is about to merge new code into this repo. That code may change things
that are directly related to this plan. Treat every decision and question below
as VALID ONLY AGAINST THE PRE-MERGE CODE. Before implementing anything:

1. Re-read the files in "Blast radius" against the merged tree.
2. Re-validate each decision (storage key, plugin contract, watcher gate,
   overlay URL, onboarding wiring) against whatever the merge changed.
3. Where the merged code contradicts a decision here, STOP and ask the user —
   do not silently reconcile.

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

- Kotlin: new plugin method (working name `getAppCatalog`) returning per-app:
  `packageName`, `label`, `whitelisted: boolean`, `todayMinutes`. Whitelisted
  from UNBLOCKABLE_PACKAGES + launcher + own package.
- Web: `Record<packageName, minutes | null>` under `glacier_app_limits_v1`;
  versioned key + one shared parse/validate helper (no schema/events in
  storage.ts today — components re-read on mount; whole-map writes).
- Watcher: on each open transition AND cadence re-check: read limits +
  pause_seconds from SharedPreferences; if app has a limit and today ≥ limit →
  showOverlay with `?app=<label>&limit=<min>&used=<min>&pause=<seconds>`.
  Whitelist/self/unblockable check stays first.
- Overlay pages: render entirely from URL params in the overlay context; keep
  the existing flow. storage.ts fallback only when params absent (dev).
- Limits UI: catalog-driven list (see Q11), whitelisted = badge + locked;
  keep the Figma look as label-matched colors/categories/marks with palette
  fallback; existing search input covers the longer list.

## Blast radius (files this plan touches — RE-READ AFTER MERGE)

- android/app/src/main/java/.../AppWatcherService.kt (trigger gate, overlay URL)
- android/app/src/main/java/.../GlacierPlugin.kt (new catalog method)
- android/app/src/main/java/.../UsageSummarizer.kt, MainActivity.kt (likely
  unchanged — verify)
- src/lib/storage.ts (limits key + parse helpers)
- src/lib/usage.ts, src/lib/capacitor.ts (catalog types + client)
- src/components/GlacierApp.tsx (limits UI: remove INSTALLED_APPS, whitelist
  badge/lock, persist on change, load on mount)
- src/app/(frontend)/paused/* (URL-fed rendering)
- src/app/(frontend)/onboarding-questions*.tsx (Q12 wiring)
- src/components/SettingsPage.tsx (pause seconds — unchanged, feeds overlay URL)

## Remaining questions (unanswered — round 3, grilling paused)

Q11 — Catalog = launcher-visible apps only (per finding 5): queryIntentActivities
(MAIN+LAUNCHER), dedupe by package, whitelist flag per entry; Settings/Phone
appear naturally with badges; icon-less system components stay out of the list.
Recommendation: YES.

Q12 — Onboarding wiring (decision: wire it now, but pages are empty shells):
(a) design the questionnaire questions + answers→limits mapping myself as part
of this task; or (b) build the write path + a typed derive contract
(answers_in → limits map, e.g. per-app target minutes + a distracting-app
picker) with documented structure, and the Figma-designed questions plug into
it when they land. Recommendation: (b) — mechanism before questions; question
UI/copy stays theirs.

Q13 — Browser/preview fallback for the limits editor: the catalog comes from
the Kotlin plugin, which only exists on device. (a) keep a small static list
strictly as a dev-only fallback (clearly marked, used only when the plugin
catalog is unavailable) so the preview still demos the limits UI; (b) hide
limits editing entirely when no catalog is available. Recommendation: (a).

## Post-merge todo (do this before any implementation)

1. `git log` / diff the merge; re-read every file in Blast radius.
2. Re-validate decisions 1–7 + findings against merged code; ask the user where
   they contradict.
3. Re-open Q11–Q13 (reword if the merged code changed the premises).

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
