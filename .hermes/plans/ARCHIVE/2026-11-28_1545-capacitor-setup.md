# Plan: Set up Capacitor around the Next.js app with Kotlin

## Goal

Wrap the existing Next.js static build in a Capacitor Android shell so the app runs inside a WebView, and replace the Java MainActivity with Kotlin plus add one basic Kotlin Capacitor plugin. **Device/emulator install (`installDebug`) is out of scope for this plan — the verification ceiling is the Debug APK build.**

## Current context / assumptions

- Next.js app at `/home/april/glacier` has **already been switched to `output: 'export'`** (next.config.ts:21). The static export has been built: `out/` exists with `index.html`, `_next/`, and the static pages. Task 2 below only covers the remaining Capacitor-side config change.
- `capacitor.config.ts` at root still has `webDir: 'public'` — must be pointed at `'out'`.
- Android project at `/home/april/glacier/android/` has a skeleton Capacitor project: `settings.gradle` references `capacitor-cordova-android-plugins` and `capacitor.settings.gradle` (both missing), `app/build.gradle` references `capacitor.build.gradle` (missing), and `MainActivity.java` extends `BridgeActivity`.
- No `@capacitor` npm packages are installed yet (`node_modules/@capacitor` is empty).
- No Kotlin files exist anywhere in the project.
- The app uses pnpm as the package manager.
- Build environment: AGP 8.13.0, Gradle 8.14.3, JDK 21, Android SDK at `/opt/android-sdk`.

## Architecture / proposed approach

1. Install Capacitor npm packages (`@capacitor/cli`, `@capacitor/core`, `@capacitor/android`).
2. Fix `capacitor.config.ts` `webDir` → `'out'` (the static export switch itself is already done).
3. Rebuild the static export to confirm it stays clean after the config tidy-up.
4. Run `npx cap sync android` to generate the missing Gradle infrastructure (`capacitor.build.gradle`, `capacitor.settings.gradle`, `capacitor-cordova-android-plugins/`) and copy the built app into the Android assets.
5. Convert `MainActivity.java` to `MainActivity.kt` and update the Android build files for Kotlin.
6. Create a minimal Kotlin Capacitor plugin (e.g., `GlacierPlugin.kt`) that exposes a simple native bridge call (e.g., `getPlatformInfo()` returning the Android SDK version) to prove Kotlin integration works.
7. Add a small web-side helper (`src/lib/capacitor.ts`) to call the plugin.
8. Build the Android APK to verify everything compiles. **No device/emulator install.**

## Step-by-step tasks

### Task 1: Install Capacitor npm packages

```bash
cd /home/april/glacier && pnpm add @capacitor/cli @capacitor/core @capacitor/android
```

Expected output: pnpm adds the packages to `node_modules/@capacitor/` and updates `pnpm-lock.yaml`.

### Task 2: Fix `capacitor.config.ts` webDir (static export already done)

STATUS: partially done — `next.config.ts` is already on `output: 'export'` (line 21) and `out/` exists. Only the Capacitor config edit remains:

Edit `/home/april/glacier/capacitor.config.ts`:

- Change `webDir` from `'public'` to `'out'`

Also tidy `next.config.ts`: remove `experimental.cpus` (not needed for static export).

```ts
// capacitor.config.ts
webDir: 'out',
```

### Task 3: Rebuild the Next.js static export

```bash
cd /home/april/glacier && pnpm run build
```

Expected output: `next build` completes successfully and produces the `out/` directory with `index.html` and static assets. (The directory already exists from a previous export; rebuild confirms nothing regressed after the config change.)

### Task 4: Sync Capacitor with the built web assets

```bash
cd /home/april/glacier && npx cap sync android
```

Expected output:

- Creates `android/capacitor.build.gradle`, `android/capacitor.settings.gradle`, and `android/capacitor-cordova-android-plugins/` with the standard Capacitor Cordova plugin bridge.
- Copies the `out/` contents into the Android project's `app/src/main/assets/public/`.

### Task 5: Convert MainActivity.java to Kotlin

Delete `/home/april/glacier/android/app/src/main/java/com/example/hcigroupproject/glacier/MainActivity.java` and create `/home/april/glacier/android/app/src/main/java/com/example/hcigroupproject/glacier/MainActivity.kt`:

```kotlin
package com.example.hcigroupproject.glacier

import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity()
```

Also update the Android build files for Kotlin:

- Root `android/build.gradle`: add `classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:1.9.24'` to the `buildscript.dependencies` block.
- `android/variables.gradle`: add `kotlinVersion = '1.9.24'` to `ext`.
- `android/app/build.gradle`: add `apply plugin: 'kotlin-android'` and `implementation "org.jetbrains.kotlin:kotlin-stdlib:$kotlinVersion"`.

### Task 6: Create a basic Kotlin Capacitor plugin

Create the plugin file:

`android/app/src/main/java/com/example/hcigroupproject/glacier/GlacierPlugin.kt`:

```kotlin
package com.example.hcigroupproject.glacier

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "Glacier")
class GlacierPlugin : Plugin() {

    @PluginMethod
    fun getPlatformInfo(call: PluginCall) {
        val result = JSObject()
        result.put("platform", "android")
        result.put("sdkVersion", android.os.Build.VERSION.SDK_INT)
        result.put("model", android.os.Build.MODEL)
        call.resolve(result)
    }
}
```

Register the plugin in `MainActivity.kt`:

```kotlin
package com.example.hcigroupproject.glacier

import com.getcapacitor.BridgeActivity
import com.getcapacitor.Plugin
import com.example.hcigroupproject.glacier.GlacierPlugin

class MainActivity : BridgeActivity() {
    override fun plugins(): List<Class<out Plugin>> {
        return listOf(GlacierPlugin::class.java)
    }
}
```

### Task 7: Add a call to the plugin from the web app

Create a small JS helper in the Next.js app so the web side can call the native plugin:

`src/lib/capacitor.ts`:

```ts
import { Capacitor } from '@capacitor/core'

declare global {
  interface Window {
    Glacier?: {
      getPlatformInfo: () => Promise<{ platform: string; sdkVersion: number; model: string }>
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
```

### Task 8: Build the Android APK to verify compilation

```bash
cd /home/april/glacier/android && ./gradlew assembleDebug
```

Expected output: `BUILD SUCCESSFUL` and the APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.

**Out of scope (removed from plan):** installing/launching on a device or emulator (`./gradlew installDebug`). Task 8 (APK assembly) is the verification ceiling.

## Tests / validation

1. **Task 1 (infra)**: Verify `node_modules/@capacitor/cli` exists.
2. **Task 2-3 (build)**: Run `pnpm run build` and confirm `out/index.html` exists with content.
3. **Task 4 (sync)**: Verify `android/capacitor.build.gradle` is generated and `android/app/src/main/assets/public/index.html` exists.
4. **Task 5-6 (Kotlin)**: Run `./gradlew compileDebugKotlin` — should succeed with no Kotlin compilation errors.
5. **Task 8 (APK build)**: Run `./gradlew assembleDebug` — `BUILD SUCCESSFUL` with APK at `app/build/outputs/apk/debug/app-debug.apk`.

## Risks, tradeoffs, and open questions

- **`output: 'export'` vs `output: 'standalone'`**: RESOLVED — already switched to `'export'` and the static export builds cleanly (`out/` exists). Static export cannot use server-side features (API routes, ISR, middleware); since the export succeeds, none are in active use.
- **`webDir` path**: The plan sets `webDir: 'out'`; the export directory is confirmed at `out/`.
- **Capacitor plugin registration**: The `@CapacitorPlugin` annotation and `plugins()` override in `MainActivity` are the modern Capacitor 6+ pattern. If the installed Capacitor version uses a different registration mechanism, the plugin may not be discovered automatically.
- **Kotlin version**: `kotlinVersion = '1.9.24'` is pinned; AGP 8.13.0 / Gradle 8.14.3 may expect a different Kotlin version. If the build fails, bump the Kotlin Gradle plugin to a 2.x release.
- **Missing `capacitor-cordova-android-plugins`**: The `settings.gradle` references this project directory which `npx cap sync` should create; if it doesn't, the build fails with a missing project error.
- **No device install by design**: Device/emulator install was removed from this plan. `assembleDebug` is the verification ceiling.

## Execution log (2026-11-28, done)

All tasks completed: `assembleDebug` → **BUILD SUCCESSFUL**; APK at `android/app/build/outputs/apk/debug/app-debug.apk` (4.6 MB, 65 web assets bundled incl. `assets/public/index.html`). All five validation items passed.

Deviations from plan text (all verified working):

- **Plugin registration (Task 6)**: the installed Capacitor is 8.6.3, which removed `BridgeActivity.plugins()` — the plan's `plugins()` override failed with `'plugins' overrides nothing`. Fixed with the Capacitor 8 pattern: `registerPlugin(GlacierPlugin::class.java)` inside `onCreate`.
- **Android SDK (Task 8)**: `~/.zshrc` overrides the system `ANDROID_HOME=/opt/android-sdk` with an empty `~/Android/Sdk` for login shells, and `/opt/android-sdk` is root-owned with no accepted licenses and no build-tools 35.0.0 (AGP's per-module default; `buildToolsVersion` in `:app` does not cover `:capacitor-android`). Fixed by copying the SDK to `~/Android/Sdk` (`cp -a`, user-writable), installing `build-tools;35.0.0` via sdkmanager (modern Android CLI auto-accepts licenses), pinning `android/local.properties` `sdk.dir`, and passing `ANDROID_HOME`/`ANDROID_SDK_ROOT` explicitly on every gradle command.
- **Build tools** (Task 8): `buildToolsVersion = "36.0.0"` added to `app/build.gradle` to use the preinstalled revision for `:app`.
- **Kotlin plugin**: stays on 1.9.24 (plan's pinned version) — compiled cleanly with AGP 8.13.0 / Gradle 8.14.3 / JDK 21.
- **Formatting**: `pnpm run format` was run as the repo verify step; oxfmt also normalized ~18 files that were clean, so those unrelated reformats were reverted (`git checkout`) — only in-scope files remain modified.
