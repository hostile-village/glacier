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