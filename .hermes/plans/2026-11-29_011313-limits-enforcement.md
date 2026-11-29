# Limits enforcement + real app catalog (plan in progress)

Status: design interview (grilling). This file is updated after every turn with
recent context, so decisions and open questions are always current.

## Decided so far

1. **Identity — real apps, not the Figma dummy list.** The 20-app INSTALLED_APPS
   registry (Safari, Messages, ...) is a Figma design artifact. Replace it with
   the real list of apps "the system provides", supplied from Kotlin (a
   GlacierPlugin method). Limits become keyed by Android package name; display
   name is the app label.
2. **Storage — web-owned via @capacitor/preferences.** One JSON key
   `glacier_app_limits_v1` written through `src/lib/storage.ts` (native:
   SharedPreferences group `CapacitorStorage`, keys unprefixed; web:
   localStorage). The native watcher reads the same SharedPreferences file
   directly on every check — no push/sync layer, no new plugin methods for
   limits. The edit UI rounds through the same storage as the rest of the app.
3. **Enforcement window — daily since midnight.** Same window as the visible
   usage report (GlacierPlugin.getUsageStats → queryUsageStats(INTERVAL_DAILY,
   start-of-day → now)).
4. **Defaults — empty.** No presets. An app is limited only if the user (or the
   onboarding questionnaire, which is being built separately) sets a limit.
   Apps with no entry or "No limit" are never overlaid.
5. **Post-exceeded behavior — keep the existing soft gate.** Flow unchanged
   (countdown → confirm/penalty → Continue = 10 min quiet → re-check cadence
   re-overlays if still exceeded; NO = 30 s recheck). Only the trigger changes:
   overlay fires when the app HAS a limit AND it is exceeded, instead of on
   every open.
6. **Overlay reason (Q6) — native passes it in.** The watcher passes
   limit/usage (and pause_seconds, see finding 2 below) into the overlay URL at
   showOverlay time, extending the existing `?app=<name>` mechanism.
7. **NEW (user, round 1) — whitelist indicator.** The limit-selection UI must
   indicate when an app is part of the global whitelist. From conversation
   traces (Nov 28 watcher session), the "global whitelist" = the native
   never-pause list: UNBLOCKABLE_PACKAGES (settings, home screen, phone, system
   shells, permission controllers) + the resolved launcher + Glacier itself,
   checked before every "display over other apps" call. Design decision
   deferred earlier ("don't worry about making ui elements"), now requested.

## Key findings (facts, verified this session)

1. **The overlay WebView cannot use @capacitor/preferences.** AppWatcherService
   draws the paused flow in a raw WebView: no Capacitor bridge, and a different
   origin (https://glacier.local via WebViewAssetLoader) than the main app
   (https://localhost — no `server` block in capacitor.config). So in the
   overlay, `storage.ts` degrades to the web fallback and touches a SEPARATE,
   empty localStorage. Reads return null → defaults.
2. **Latent bug this implies:** `glacier_pause_seconds` is written by
   SettingsPage to native SharedPreferences, but the overlay's paused page reads
   it via storage.ts → on-device the overlay countdown is always the 2 s
   default. The URL-fed design (decision 6) fixes this: native reads
   pause_seconds from SharedPreferences at show time and passes it in the URL.
3. **Native can read web-written Preferences directly.**
   @capacitor/preferences stores in SharedPreferences group "CapacitorStorage"
   with unprefixed keys (verified in plugin source), so the watcher reads
   `glacier_app_limits_v1` and `glacier_pause_seconds` natively with
   `getSharedPreferences("CapacitorStorage", MODE_PRIVATE)`.
4. Watcher: 1 s poll on UsageStatsManager events; overlay only on
   ACTIVITY_RESUMED transitions; whitelist gate is the single choke point in
   showOverlay; PAUSE_INTERVAL_MS = 10 min after "continue",
   DECLINED_RECHECK_MS = 30 s after "nevermind". Usage access + overlay
   permission gated in pre-checks.
5. Web app has no package names today; usage rows match the registry by label.
   GlacierPlugin is registered in MainActivity (main WebView has the bridge);
   the overlay WebView has only the AndroidOverlay JS interface.

## Proposed architecture

- Kotlin: new plugin method (working name `getAppCatalog`) returning per-app:
  `packageName`, `label`, `whitelisted: boolean`, `todayMinutes`. Whitelist
  flag computed from the SAME native source (UNBLOCKABLE_PACKAGES + launcher +
  own package) so UI can't drift from enforcement. Replaces INSTALLED_APPS on
  the web side; keep the design decoration (colors/categories/marks) as
  label-matched styling with the existing palette fallback.
- Web: `Record<packageName, minutes | null>` under `glacier_app_limits_v1`;
  shared parse/validate helper (versioned key + a single parser both writers
  and readers use).
- Watcher: on each open transition AND cadence re-check: read limits + pause
  seconds from SharedPreferences; if app has a limit and today ≥ limit →
  showOverlay with `?app=<label>&limit=<min>&used=<min>&pause=<seconds>`.
  Whitelist/self/unblockable check stays first.
- Overlay pages: render entirely from URL params in the overlay context (no
  storage.ts reads there); fall back to storage.ts only when params are absent
  (dev/preview in the main app).

## Open questions — round 2

- Q7 whitelist indicator semantics (badge only vs badge + locked editing; any
  user-editable whitelist?)
- Q8 catalog scope (all installed launchable apps vs only-used-today; how
  whitelisted system apps without launcher icons appear)
- Q9 overlay data reconciliation (URL-fed, no store access in overlay vs
  injecting the Capacitor bridge for genuine shared storage)
- Q10 onboarding scope (ship mechanisms only this task, or wire
  questionnaire→limits now)

## Resolved — whitelist indicator (branch whitelist-indicator-in-homescreen, 2026-11-29)

A clarify on mapping/wording timed out; implemented the most defensible
reading, with alternatives flagged below.

1. **Catalog:** the Figma list stays, but every entry now carries a real
   `packageName`, and three whitelisted system apps — Settings
   (com.android.settings), Phone (com.android.dialer), Clock
   (com.sec.android.app.clockpackage) — were added so the indicator is
   actually visible. Full real-catalog swap (getAppCatalog) remains future
   work (Q8).
2. **Indicator semantics (Q7):** badge ("Protected") on the modal app rows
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