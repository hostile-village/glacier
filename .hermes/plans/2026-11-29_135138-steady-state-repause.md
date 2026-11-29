# Steady-state re-pause after the 10-minute cooldown: verify + lock in with unit tests

## Goal

Guarantee (and regression-lock) that `AppWatcherService` re-shows the pause
overlay while the user STAYS in a paused app once the post-"continue"
10-minute quiet window elapses — no app switch required.

## Current context / assumptions

- **The behavior already exists at HEAD.** `onWatchTick()` in
  `android/app/src/main/java/com/example/hcigroupproject/glacier/AppWatcherService.kt`
  (lines ~162-169) already fires `showOverlay(pkg)` when
  `elapsed >= PAUSE_INTERVAL_MS` (10 min) even with `changed == false`, and
  `watchRunnable` re-posts itself every 1 s so steady state is polled forever.
  The class KDoc (line ~52) and `PAUSE_INTERVAL_MS`'s doc both state this.
- **The user's ask was clarified, but the clarify prompt timed out.** This
  plan implements the most defensible reading: "make sure it happens" =
  prove it and lock it in. Two alternative readings exist and are flagged as
  open questions (see Risks); neither is silently assumed.
- **Established test pattern to mirror:** pure Kotlin logic extracted from the
  Android code into its own object, tested with plain JUnit under
  `app/src/test/` — exactly what `UsageSummarizer.kt` +
  `app/src/test/java/com/example/hcigroupproject/glacier/UsageSummarizerTest.kt`
  do. `app/build.gradle` already has `testImplementation "junit:junit:..."`
  (line 43). No Robolectric, no new dependencies (YAGNI).
- **Gradle wrapper exists:** `android/gradlew`.
- **Pre-existing uncommitted changes in the SAME file:** the working tree has
  an uncommitted diff adding 2 entries + a doc tweak to `UNBLOCKABLE_PACKAGES`
  (see `git diff -- AppWatcherService.kt`). DO NOT touch those hunks, and do
  not sweep them into any commit.
- **No web-app or asset changes:** `out/`, `src/`, capacitor config untouched;
  no `npx cap sync` needed. Behavior is preserved, so no phone redeploy is
  strictly required (an optional on-device proof is step 5).
- Working branch: `android-deploy`. All gradle commands run from `android/`.

## Architecture / proposed approach

Extract the per-tick pause decision out of the Android `Service` into a pure,
dependency-free object `PauseDecider` (same package, same pattern as
`UsageSummarizer`), returning a `PauseReason` enum so the service keeps its
three distinct logcat lines ("App opened:", "Reopen after decline:",
"Pause cadence:"). `onWatchTick()` becomes a thin caller. Semantics are
copied branch-for-branch from the current code — this is a behavior-preserving
refactor whose only new artifact is the unit test locking the steady-state
rule.

## Step-by-step tasks

### Task 0 — Preconditions (2 min)

1. From repo root: `git status --short` — expect `M AGENTS.md`,
   `M android/.../AppWatcherService.kt`, `?? .hermes/...` (do not clean them).
2. Read the current decision block:
   `android/app/src/main/java/com/example/hcigroupproject/glacier/AppWatcherService.kt`
   lines ~121-170 (`onWatchTick`) and the companion constants near
   `PAUSE_INTERVAL_MS` (git-show grep found it at line 394; re-read around
   lines 386-398 to confirm exact text before editing).
3. Do NOT modify the `UNBLOCKABLE_PACKAGES` hunks.

No commit in this task.

### Task 1 — RED: write the failing test (10 min)

Create `android/app/src/test/java/com/example/hcigroupproject/glacier/PauseDeciderTest.kt`
with EXACTLY this content (copy-paste):

```kotlin
package com.example.hcigroupproject.glacier

import org.junit.Assert.assertEquals
import org.junit.Test

class PauseDeciderTest {

    private val now = 1_000_000L
    private fun justInside(window: Long) = now - window + 1L
    private fun justOutside(window: Long) = now - window

    // --- The steady-state guarantee (the reported requirement) ---

    @Test
    fun `re-pauses an app that stayed foreground past the continue cooldown, with no app change`() {
        val reason = PauseDecider.decide(
            changed = false,
            dismissedAtMillis = justOutside(PauseDecider.QUIET_AFTER_CONTINUE_MS),
            declined = false,
            nowMillis = now,
        )
        assertEquals(PauseReason.CADENCE_EXPIRED, reason)
    }

    @Test
    fun `stays quiet within the continue cooldown while the app stays foreground`() {
        val reason = PauseDecider.decide(
            changed = false,
            dismissedAtMillis = justInside(PauseDecider.QUIET_AFTER_CONTINUE_MS),
            declined = false,
            nowMillis = now,
        )
        assertEquals(PauseReason.NONE, reason)
    }

    // --- First-open behavior ---

    @Test
    fun `no dismissal record and an open transition pauses the opening`() {
        assertEquals(
            PauseReason.OPEN_TRANSITION,
            PauseDecider.decide(changed = true, dismissedAtMillis = null, declined = false, nowMillis = now)
        )
    }

    @Test
    fun `no dismissal record and no change never pauses (watcher-start baseline)`() {
        assertEquals(
            PauseReason.NONE,
            PauseDecider.decide(changed = false, dismissedAtMillis = null, declined = false, nowMillis = now)
        )
    }

    // --- Declined ("nevermind") behavior ---

    @Test
    fun `reopening right after a decline pauses immediately, no waiting`() {
        assertEquals(
            PauseReason.REOPEN_AFTER_DECLINE,
            PauseDecider.decide(changed = true, dismissedAtMillis = now - 1_000L, declined = true, nowMillis = now)
        )
    }

    @Test
    fun `declined app that stays open re-pauses after the short recheck window`() {
        val reason = PauseDecider.decide(
            changed = false,
            dismissedAtMillis = justOutside(PauseDecider.QUIET_AFTER_DECLINE_MS),
            declined = true,
            nowMillis = now,
        )
        assertEquals(PauseReason.CADENCE_EXPIRED, reason)
    }

    @Test
    fun `declined app stays quiet within the short recheck window`() {
        val reason = PauseDecider.decide(
            changed = false,
            dismissedAtMillis = justInside(PauseDecider.QUIET_AFTER_DECLINE_MS),
            declined = true,
            nowMillis = now,
        )
        assertEquals(PauseReason.NONE, reason)
    }

    // --- Boundary + cross-case guards ---

    @Test
    fun `cadence fires when elapsed equals the quiet window exactly (>= semantics)`() {
        val reason = PauseDecider.decide(
            changed = false,
            dismissedAtMillis = now - PauseDecider.QUIET_AFTER_CONTINUE_MS,
            declined = false,
            nowMillis = now,
        )
        assertEquals(PauseReason.CADENCE_EXPIRED, reason)
    }

    @Test
    fun `a return to an app mid-cooldown is quiet, after the cooldown it re-pauses`() {
        assertEquals(
            PauseReason.NONE,
            PauseDecider.decide(changed = true, dismissedAtMillis = now - 60_000L, declined = false, nowMillis = now)
        )
        assertEquals(
            PauseReason.CADENCE_EXPIRED,
            PauseDecider.decide(changed = true, dismissedAtMillis = justOutside(PauseDecider.QUIET_AFTER_CONTINUE_MS), declined = false, nowMillis = now)
        )
    }
}
```

Verify RED (compile failure is a valid failing test for a new symbol):

```
cd /home/april/glacier/android
./gradlew testDebugUnitTest
```

Expected: build FAILS with `Unresolved reference: PauseDecider` (or similar)
in `PauseDeciderTest.kt`. Screenshot/log this output as the RED evidence.

Commit: only if the user requests commits — ask first. Never commit the
pending whitelist diff.

### Task 2 — GREEN: implement `PauseDecider` (10 min)

Create `android/app/src/main/java/com/example/hcigroupproject/glacier/PauseDecider.kt`
with EXACTLY this content (copy-paste):

```kotlin
package com.example.hcigroupproject.glacier

/**
 * Pure decision kernel for when the watcher shows the pause overlay.
 *
 * No Android dependencies — plain JVM code so it runs under JUnit (same
 * pattern as [UsageSummarizer]). The service feeds it the per-tick state
 * snapshot and acts on the returned [PauseReason].
 *
 * The steady-state guarantee: once a package has a dismissal record, the
 * overlay can re-fire while the app STAYS in the foreground — an app switch
 * is NOT required. After a "continue" dismissal the app earns
 * [QUIET_AFTER_CONTINUE_MS] (10 min) of quiet foreground time; after a
 * "nevermind" dismissal only [QUIET_AFTER_DECLINE_MS] (30 s) before the
 * prompt returns.
 */
internal object PauseDecider {

    /** Quiet foreground time a "continue" (penalty accepted) dismissal earns. */
    const val QUIET_AFTER_CONTINUE_MS = 10 * 60 * 1000L

    /** How long a "nevermind" dismissal stays quiet while the app stays open. */
    const val QUIET_AFTER_DECLINE_MS = 30_000L

    /**
     * Decides whether the pause overlay fires for the current tick. Mirrors
     * the original AppWatcherService.onWatchTick() branches in the same
     * order:
     *
     *  1. No dismissal record + app opened (changed) -> pause the opening.
     *  2. No record + no change -> baseline steady state, never paused.
     *  3. Reopen right after a "nevermind" -> pause again immediately.
     *  4. Otherwise: quiet window elapsed (10 min continue / 30 s declined)
     *     while the app is still foreground -> re-pause. No re-open needed.
     *
     * @param changed           current foreground package differs from the
     *                          previous tick's (an open transition)
     * @param dismissedAtMillis time of the last overlay dismissal for this
     *                          package, or null when never dismissed
     * @param declined          true when that last dismissal was "nevermind"
     * @param nowMillis         current clock, passed in for testability
     */
    fun decide(
        changed: Boolean,
        dismissedAtMillis: Long?,
        declined: Boolean,
        nowMillis: Long,
    ): PauseReason {
        if (dismissedAtMillis == null) {
            return if (changed) PauseReason.OPEN_TRANSITION else PauseReason.NONE
        }
        val elapsed = nowMillis - dismissedAtMillis
        if (changed && declined) return PauseReason.REOPEN_AFTER_DECLINE
        val quiet = if (declined) QUIET_AFTER_DECLINE_MS else QUIET_AFTER_CONTINUE_MS
        return if (elapsed >= quiet) PauseReason.CADENCE_EXPIRED else PauseReason.NONE
    }
}

/** Why the overlay is firing; keeps the service's per-reason log lines intact. */
internal enum class PauseReason(val logLabel: String) {
    OPEN_TRANSITION("App opened:"),
    REOPEN_AFTER_DECLINE("Reopen after decline:"),
    CADENCE_EXPIRED("Pause cadence:"),
    NONE(""),
}
```

Verify GREEN:

```
cd /home/april/glacier/android
./gradlew testDebugUnitTest
```

Expected: `BUILD SUCCESSFUL`, all 10 `PauseDeciderTest` tests PASSED, 0
failures. Commit only if the user requests.

### Task 3 — REFACTOR: rewire `onWatchTick` to the decider (15 min)

Edit `android/app/src/main/java/com/example/hcigroupproject/glacier/AppWatcherService.kt`:

1. In `onWatchTick()`, replace the whole decision block — from
   `val dismissed = dismissedAt[pkg]` through the closing brace of the
   final `if (elapsed >= quiet) { ... }` — with:

```kotlin
        val dismissed = dismissedAt[pkg]
        val declinedThisRound = declined[pkg] == true

        val reason = PauseDecider.decide(
            changed = changed,
            dismissedAtMillis = dismissed,
            declined = declinedThisRound,
            nowMillis = System.currentTimeMillis(),
        )
        if (reason != PauseReason.NONE) {
            Log.i(TAG, "${reason.logLabel} $pkg — showing pause overlay")
            showOverlay(pkg)
        }
```

   (This preserves the exact logcat strings: "App opened:", "Reopen after
   decline:", "Pause cadence:" — the `—` em-dash and `$pkg — showing pause
   overlay` tail stay the same.)

2. Delete the now-unused companion constants and their KDoc block:
   `PAUSE_INTERVAL_MS` and `DECLINED_RECHECK_MS` (around lines 386-398;
   re-read first). Their KDoc ("Re-pause cadence, anchored to...", "Credit a
   'continue'...", "How long a 'nevermind' dismissal...") moves conceptually
   into `PauseDecider.kt`, which already carries equivalent docs.

3. Update stale references to the deleted constants:
   - Class KDoc line ~52: `earns [PAUSE_INTERVAL_MS] of quiet foreground
     time` -> `earns [PauseDecider.QUIET_AFTER_CONTINUE_MS] of quiet
     foreground time`.
   - Grep the whole file for `PAUSE_INTERVAL_MS` and `DECLINED_RECHECK_MS`;
     after step 2 there must be ZERO matches in `app/src/main`.
   - Re-read the modified `onWatchTick` and confirm the nearby comments
     ("Cadence: with 'continue' the app gets...", "Returned to an app the
     user just refused...") still describe the flow accurately; trim if they
     now duplicate the decider's KDoc.

4. Confirm you did NOT touch the `UNBLOCKABLE_PACKAGES` hunks or any line
   outside `onWatchTick` / the constants / the KDoc.

Verify:

```
cd /home/april/glacier/android
./gradlew testDebugUnitTest
```

Expected: `BUILD SUCCESSFUL`, 10/10 tests still green (behavior preserved).

```
git diff --stat -- app/src/main/java/com/example/hcigroupproject/glacier/AppWatcherService.kt
```

Expected: the diff shows only the refactor hunks PLUS the pre-existing
whitelist hunks (2 additions + 1 comment line) that were already there —
nothing else.

Commit: only if the user requests; if so, stage ONLY
`AppWatcherService.kt`, `PauseDecider.kt`, `PauseDeciderTest.kt` with
`git add -p`-style care, or `git commit` the decider+test first and ask
about the service file.

### Task 4 — Full Android build validation (5 min)

```
cd /home/april/glacier/android
./gradlew assembleDebug
```

Expected: `BUILD SUCCESSFUL` (validates the service compiles in the real
Android build, beyond the unit-test source set). No `npx cap sync` needed —
no web assets changed.

### Task 5 — OPTIONAL: on-device proof (only if user wants to see it live)

The 10-minute wait is impractical, so temporarily shrink the constant, deploy,
watch the log, revert:

1. In `PauseDecider.kt` temporarily set `QUIET_AFTER_CONTINUE_MS = 30_000L`.
2. Build + deploy per repo convention: `npx cap run android` (from repo
   root, after `pnpm build` if needed).
3. Open a limited app -> tap Continue on the penalty page -> stay in the app.
   Expect within ~30 s a new pause overlay AND this logcat line:
   `adb logcat -s AppWatcherService` ->
   `AppWatcherService: Pause cadence: <pkg> — showing pause overlay`
   (the key evidence: it fired with NO app change).
4. Revert the constant to `10 * 60 * 1000L`; re-run the Task 2/3 test
   command. Never ship the 30 s value.

## Risks, tradeoffs, and open questions

- **Clarify timed out — two alternative readings NOT implemented here:**
  (a) the user observed the re-pause never firing on a real phone — Task 5's
  logcat probe is the debug path, and the decision logic is now unit-locked,
  so any real-device failure narrows to `foregroundPackageNow()`/usage-events
  behavior, not decision logic; (b) the user meant "the app that was open
  BEFORE the watcher started should eventually get paused too" (today it
  never gets a dismissal record, so decision rule #2 keeps it quiet forever —
  by design). If either is the real intent, stop and confirm before changing
  anything; rule #2 is a semantics change, not a refactor.
- **Behavior-preserving refactor:** the only functional delta is tests
  asserting behavior. If a test contradicts current behavior at HEAD, the
  TEST is wrong — re-check the original branch order, do not "fix" the test
  to match new behavior.
- **Log-parsing consumers:** the three log messages are kept byte-identical
  (only the colon position: "App opened:", "Reopen after decline:",
  "Pause cadence:" — same as today).
- **Tradeoff — enum over Boolean:** slightly more code than `shouldPause()`,
  but it preserves distinct logcat lines and documents WHY; negligible cost.
- **Tradeoff — constants moved into PauseDecider:** single source of truth;
  old names removed (DRY), greps must come back empty (Task 3.3).
- **First gradle run may download dependencies** if the cache is cold
  (network required). The repo has been built for phone deploys, so cache is
  likely warm.
- **No new dependencies, no Robolectric** (YAGNI for a single-user prototype).
- **Commit policy:** per standing instructions, nothing is committed unless
  the user explicitly asks. The pending `UNBLOCKABLE_PACKAGES` whitelist
  diff must never ride along in a refactor commit.

## Files touched

- NEW `android/app/src/main/java/com/example/hcigroupproject/glacier/PauseDecider.kt`
- NEW `android/app/src/test/java/com/example/hcigroupproject/glacier/PauseDeciderTest.kt`
- EDIT `android/app/src/main/java/com/example/hcigroupproject/glacier/AppWatcherService.kt`
  (onWatchTick decision block, two deleted constants, KDoc references)