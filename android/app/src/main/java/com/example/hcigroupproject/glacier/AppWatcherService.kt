package com.example.hcigroupproject.glacier

import android.app.KeyguardManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import java.io.IOException
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Foreground service that watches for apps opening and interrupts the user
 * with Glacier's pause screen drawn OVER the offending app.
 *
 * Detection: polls [UsageStatsManager.queryEvents] every second and derives
 * the foreground package from the activity transitions in the window.
 *
 * Enforcement (state-based, every tick): an app is only ever paused when
 * the user has a daily limit on it (glacier_app_limits_v1 in
 * @capacitor/preferences' SharedPreferences) AND today's usage has reached
 * that limit — computed from the same midnight window as the visible usage
 * report. Limits are read from SharedPreferences on every tick, so a limit
 * crossed mid-session is caught on the next tick without a re-open.
 *
 * Overlay: a full-screen TYPE_APPLICATION_OVERLAY window whose WebView loads
 * the real exported pause screen
 * (`paused.html?app=<label>&limit=<min>&used=<min>&pause=<seconds>`) from the
 * app's bundled web assets, served through [WebViewAssetLoader] — the static
 * export references absolute `/_next/...` chunk paths, so a plain file://
 * load would resolve nothing. Requires the "Display over other apps"
 * special permission (SYSTEM_ALERT_WINDOW). The limit, used-minutes and
 * pause-seconds are fed through the URL because the overlay WebView has no
 * Capacitor bridge and its own empty localStorage — it can't read the
 * Preferences store itself.
 *
 * Dismissal: the overlay closes when the user finishes the flow (see
 * [OVERLAY_SCRIPT]) or leaves the paused app. The outcome decides the
 * credit: "continue" (penalty accepted) earns [PAUSE_INTERVAL_MS] of quiet
 * foreground time — the prompt reappears after that even with no re-open —
 * while "nevermind" earns only [DECLINED_RECHECK_MS] before the prompt
 * returns. If the user leaves while the overlay is still open, that
 * interruption grants no quiet time and the prompt returns on the next visit.
 *
 * Safety net: the overlay always dismisses itself (no credit) when the
 * paused app stops being the foreground — user left via Home/recents, screen
 * off/keyguard, crash, or force-stop — and when the overlay page fails to
 * load or its WebView renderer dies, so the block can never outlive the app
 * it is pausing or leave a dead layer over the screen.
 *
 * The watcher never pauses [UNBLOCKABLE_PACKAGES] and it is started on device
 * boot (see [BootReceiver]) with no in-app kill switch.
 */
class AppWatcherService : Service() {

    private val mainHandler = Handler(Looper.getMainLooper())

    private var overlayRoot: ViewGroup? = null
    private var overlayWebView: WebView? = null
    private var overlayPackage: String? = null
    private var overlayHasLimitContext = false

    @Volatile
    private var overlayVisible = false

    @Volatile
    private var lastForeground: String? = null

    private var watcherStarted = false

    /** Dismisses the overlay if its page never finishes loading. */
    private val overlayLoadTimeout = Runnable {
        Log.w(TAG, "Overlay page load timed out — dismissing overlay")
        dismissOverlay()
    }

    private val dismissedAt = HashMap<String, Long>()

    /** True when the last dismissal of a package was the "nevermind" outcome. */
    private val declined = HashMap<String, Boolean>()

    private val launcherPackage: String? by lazy { resolveLauncherPackage() }

    private val watchRunnable = object : Runnable {
        override fun run() {
            try {
                onWatchTick()
            } catch (t: Throwable) {
                Log.w(TAG, "watch tick failed", t)
            }
            mainHandler.postDelayed(this, WATCH_INTERVAL_MS)
        }
    }

    /**
     * Sets the initial foreground baseline and starts the per-second watch
     * loop. Runs once per process, [WATCH_START_DELAY_MS] after the service
     * starts — see that constant for the crash-loop safety rationale. The
     * baseline only seeds the carry-forward state used to read the current
     * foreground; enforcement itself is state-based (limit + usage) on every
     * tick.
     */
    private val startWatchRunnable = Runnable {
        // Baseline: remember whatever is foreground when the loop starts so
        // the event replay has something to carry forward from.
        lastForeground = foregroundPackageNow()
        mainHandler.post(watchRunnable)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundWithNotification()
        isRunning = true
        if (!watcherStarted) {
            watcherStarted = true
            // Safety valve: keep the watcher quiet for WATCH_START_DELAY_MS
            // after (re)start so a crash -> overlay -> crash loop (process
            // dies, START_STICKY restarts, overlay reappears) gives the user
            // a window to force-stop or uninstall before any pause can be
            // shown again. The baseline is taken when the loop actually
            // starts, so whatever is open at that moment stays exempt.
            mainHandler.postDelayed(startWatchRunnable, WATCH_START_DELAY_MS)
        }
        return START_STICKY
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(watchRunnable)
        mainHandler.removeCallbacks(startWatchRunnable)
        dismissOverlay()
        isRunning = false
        super.onDestroy()
    }

    // ------------------------------------------------------------------
    // Detection
    // ------------------------------------------------------------------

    private fun onWatchTick() {
        if (overlayVisible) {
            // The paused app is no longer the foreground thing: the user left
            // (Home / recents), the screen went off / keyguard came up, or the
            // paused app crashed or was force-stopped and something else came
            // forward. Drop the overlay instead of floating it over whatever
            // comes next; an interrupted pause grants no quiet time.
            if (foregroundPackageNow() != overlayPackage) {
                dismissOverlay("interrupted")
                return
            }
            if (overlayHasLimitContext) return
            val pkg = overlayPackage
            if (pkg != null) {
                val limitExceeded = if (!keyguardLocked()) {
                    val limit = readLimitMinutes(pkg)
                    val used = todayUsedMinutes(pkg)
                    limit != null && used != null && used >= limit
                } else false
                val trigger = evaluatePauseTrigger(
                    readFocusSessionActive(),
                    readFocusPauseEnabled(pkg),
                    readBlockAllAppsInFocusMode(),
                    limitExceeded,
                    pkg in UNBLOCKABLE_PACKAGES
                )
                if (trigger == PauseTrigger.NONE) dismissOverlay("trigger-ended")
            }
            return
        }
        val pkg = foregroundPackageNow() ?: return
        if (pkg == packageName || pkg == launcherPackage || pkg in UNBLOCKABLE_PACKAGES) {
            lastForeground = pkg
            return
        }
        lastForeground = pkg

        val limit = if (!keyguardLocked()) readLimitMinutes(pkg) else null
        val used = if (limit != null && !keyguardLocked()) todayUsedMinutes(pkg) else null
        val limitTrigger = limit != null && used != null && used >= limit
        val trigger = evaluatePauseTrigger(
            readFocusSessionActive(),
            readFocusPauseEnabled(pkg),
            readBlockAllAppsInFocusMode(),
            limitTrigger,
            pkg in UNBLOCKABLE_PACKAGES
        )
        if (trigger == PauseTrigger.NONE) return
        val focusTrigger = trigger == PauseTrigger.FOCUS || trigger == PauseTrigger.BOTH
        val hasLimitContext = trigger == PauseTrigger.LIMIT || trigger == PauseTrigger.BOTH

        // Reuse the existing per-app quiet and dismissal cadence for both
        // Focus pauses and daily-limit pauses.
        val dismissed = dismissedAt[pkg]
        if (dismissed == null) {
            if (limitTrigger) {
                Log.i(TAG, "Pause trigger: $pkg ($used m of $limit m limit, focus=$focusTrigger)")
            } else {
                Log.i(TAG, "Focus-only pause trigger: $pkg")
            }
            showOverlay(pkg, if (hasLimitContext) limit else null, if (hasLimitContext) used else null)
            return
        }

        val elapsed = System.currentTimeMillis() - dismissed
        val declinedThisRound = declined[pkg] == true
        val quiet = if (declinedThisRound) DECLINED_RECHECK_MS else PAUSE_INTERVAL_MS
        if (elapsed >= quiet) {
            Log.i(TAG, "Pause cadence: $pkg still matches a pause trigger")
            showOverlay(pkg, if (hasLimitContext) limit else null, if (hasLimitContext) used else null)
        }
    }

    /**
     * Reads the most recent activity events for the lookback window and
     * derives the current foreground app via [ForegroundTracker]. Carries the
     * last known package forward when the window holds no new activity events
     * (a resumed app sits quietly in the foreground without emitting events
     * every second).
     */
    private fun foregroundPackageNow(): String? {
        if (!WatcherPermissions.usageAccessGranted(this)) return null
        val usm = getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return null
        val end = System.currentTimeMillis()
        val events = runCatching { usm.queryEvents(end - LOOKBACK_MS, end) }.getOrNull() ?: return null

        val decoded = ArrayList<ForegroundTracker.Event>()
        val event = UsageEvents.Event()
        while (events.getNextEvent(event)) {
            decoded.add(ForegroundTracker.Event(event.eventType, event.packageName))
        }
        return ForegroundTracker.foregroundAfter(decoded, lastForeground)
    }

    private fun resolveLauncherPackage(): String? {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        return intent.resolveActivity(packageManager)?.packageName
    }

    // ------------------------------------------------------------------
    // Overlay
    // ------------------------------------------------------------------

    private fun showOverlay(pkg: String, limitMinutes: Int?, usedMinutes: Int?) {
        if (overlayVisible) return
        // Whitelist gate: never draw over settings, the home screen, the
        // phone, or this app — checked at the single choke point where the
        // "display over other apps" window gets created.
        if (pkg == packageName || pkg == launcherPackage || pkg in UNBLOCKABLE_PACKAGES) {
            Log.w(TAG, "Refusing to show pause overlay over whitelisted package: $pkg")
            return
        }
        if (!WatcherPermissions.canDrawOverlays(this)) {
            Log.w(TAG, "SYSTEM_ALERT_WINDOW not granted — cannot show pause overlay for $pkg")
            return
        }

        val label = appLabel(pkg)
        val pauseSeconds = readPauseSeconds()
        // The overlay WebView has no Capacitor bridge and a separate, empty
        // localStorage (finding 2 of the limits plan): everything the pause
        // screen needs — the app name, the limit context and the countdown
        // length — travels in the URL. The countdown was previously always
        // the 2 s default on-device because storage.ts fell back to that
        // empty web store.
        val contextParams =
            if (limitMinutes != null && usedMinutes != null) {
                "&limit=$limitMinutes&used=$usedMinutes"
            } else ""
        val url = OVERLAY_BASE_URL + "assets/paused.html?app=" + Uri.encode(label) +
            contextParams + "&pause=$pauseSeconds" + readPenguinContextParams()
        if (limitMinutes != null && usedMinutes != null) {
            Log.i(TAG, "Loading limit pause overlay for $pkg ($label, ${usedMinutes}m of ${limitMinutes}m limit)")
        } else {
            Log.i(TAG, "Loading focus-only pause overlay for $pkg ($label)")
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(OVERLAY_DOMAIN)
            .addPathHandler("/", BundledAssetsHandler(this))
            .build()

        val webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest
                ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

                override fun onPageFinished(view: WebView?, url: String?) {
                    mainHandler.removeCallbacks(overlayLoadTimeout)
                    // Installed on every page the overlay loads; see
                    // OVERLAY_SCRIPT for the dismissal rules.
                    runCatching { view?.evaluateJavascript(OVERLAY_SCRIPT, null) }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    // A failed main-frame load (paused.html missing or corrupt
                    // in the asset bundle) would leave a blank overlay trapping
                    // the screen — dismiss it instead.
                    if (request?.isForMainFrame == true) {
                        Log.w(TAG, "Overlay page failed to load (code ${error?.errorCode}) — dismissing overlay")
                        dismissOverlay()
                    }
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?
                ): Boolean {
                    // The overlay's renderer crashed (OOM / WebView bug); the
                    // frozen layer would block the screen with no way out.
                    // Returning true takes over the crash so the service stays
                    // alive long enough to dismiss.
                    Log.w(TAG, "Overlay renderer crashed — dismissing overlay")
                    dismissOverlay()
                    return true
                }
            }
            addJavascriptInterface(OverlayBridge(pkg), "AndroidOverlay")
            loadUrl(url)
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0b1f2a"))
        }
        root.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_PHONE
            },
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply { gravity = Gravity.TOP or Gravity.START }

        wm.addView(root, params)

        // Safety net: if the overlay page never finishes loading (stale asset
        // bundle, wedged renderer), do not leave a dead layer over the screen.
        mainHandler.postDelayed(overlayLoadTimeout, OVERLAY_LOAD_TIMEOUT_MS)

        overlayRoot = root
        overlayWebView = webView
        overlayPackage = pkg
        overlayHasLimitContext = limitMinutes != null && usedMinutes != null
        overlayVisible = true
    }

    private fun dismissOverlay(outcome: String = "decline") {
        mainHandler.post {
            mainHandler.removeCallbacks(overlayLoadTimeout)
            val root = overlayRoot
            val webView = overlayWebView
            overlayRoot = null
            overlayWebView = null

            if (root != null) {
                try {
                    val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
                    wm.removeView(root)
                } catch (_: Exception) {
                    // Window already detached — nothing to clean up.
                }
                root.removeAllViews()
            }
            webView?.destroy()

            overlayPackage?.let { pkg ->
                when (outcome) {
                    "continue" -> {
                        // Penalty accepted: the app earns a full quiet window.
                        dismissedAt[pkg] = System.currentTimeMillis()
                        declined.remove(pkg)
                    }
                    "interrupted" -> {
                        // Switching away before finishing the flow grants no
                        // quiet time, even if a previous pause earned credit.
                        dismissedAt.remove(pkg)
                        declined.remove(pkg)
                    }
                    "trigger-ended" -> {
                        dismissedAt.remove(pkg)
                        declined.remove(pkg)
                    }
                    else -> {
                        // "Nevermind": no free pass. Keep a record so a quick
                        // reopen pauses immediately and a stay-open gets only a
                        // short recheck before the prompt returns.
                        dismissedAt[pkg] = System.currentTimeMillis()
                        declined[pkg] = true
                    }
                }
            }
            overlayPackage = null
            overlayHasLimitContext = false
            overlayVisible = false
        }
    }

    private fun appLabel(pkg: String): String {
        return try {
            val info = packageManager.getApplicationInfo(pkg, 0)
            info.loadLabel(packageManager)?.toString()?.takeIf { it.isNotBlank() } ?: pkg
        } catch (_: PackageManager.NameNotFoundException) {
            pkg
        }
    }

    /** True while the device is locked — usage stats are unreliable there (Android R+). */
    private fun keyguardLocked(): Boolean {
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager ?: return false
        return km.isKeyguardLocked
    }

    /**
     * The web app's @capacitor/preferences store: SharedPreferences group
     * "CapacitorStorage", unprefixed keys. The limits map and pause seconds
     * are written here by the web UI and read directly on every tick — no
     * push/sync layer between the two sides.
     */
    private fun capacitorPreferences(): SharedPreferences =
        getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)

    /** The app's configured daily limit in minutes, or null when none is set ("No limit"). */
    private fun readLimitMinutes(pkg: String): Int? {
        val raw = capacitorPreferences().getString(LIMITS_STORAGE_KEY, null) ?: return null
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return null
        if (!json.has(pkg) || json.isNull(pkg)) return null
        val value = json.optInt(pkg)
        return if (value >= 1) value else null
    }

    /** Focus session state and package toggles are written by the web app. */
    private fun readFocusSessionActive(): Boolean =
        capacitorPreferences().getString(FOCUS_SESSION_ACTIVE_STORAGE_KEY, "false") == "true"

    private fun readFocusPauseEnabled(pkg: String): Boolean {
        val raw = capacitorPreferences().getString(FOCUS_PAUSE_APPS_STORAGE_KEY, null)
            ?: return false
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return false
        return json.optBoolean(pkg, false)
    }

    private fun readBlockAllAppsInFocusMode(): Boolean {
        val raw = capacitorPreferences().getString(ONBOARDING_ANSWERS_STORAGE_KEY, null)
            ?: return false
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return false
        return json.optBoolean(BLOCK_ALL_APPS_IN_FOCUS_MODE_KEY, false)
    }

    /** The pause countdown seconds chosen in Settings, clamped to the editor's range. */
    private fun readPauseSeconds(): Int {
        val raw = capacitorPreferences().getString(PAUSE_SECONDS_STORAGE_KEY, null)
            ?: return DEFAULT_PAUSE_SECONDS
        val parsed = raw.toIntOrNull()
        return if (parsed != null && parsed in MIN_PAUSE_SECONDS..MAX_PAUSE_SECONDS) {
            parsed
        } else {
            DEFAULT_PAUSE_SECONDS
        }
    }

    /** Adds the first penguin's hourly production and remaining island count to the pause URL. */
    private fun readPenguinContextParams(): String {
        val raw = capacitorPreferences().getString(PENGUIN_COLLECTION_STORAGE_KEY, null) ?: return ""
        val penguins = try {
            JSONArray(raw)
        } catch (error: JSONException) {
            Log.e(TAG, "Invalid stored penguin collection", error)
            return ""
        }
        if (penguins.length() == 0) return ""

        return buildString {
            append("&penguinsRemaining=")
            append(penguins.length() - 1)

            val pengiesPerHour = penguins.optJSONObject(0)
                ?.optDouble("pengiesRate", Double.NaN)
                ?.div(2.0)
                ?.takeIf { it.isFinite() && it >= 0.0 }
            if (pengiesPerHour != null) {
                append("&pengiesPerHour=")
                append(pengiesPerHour)
            }
        }
    }

    /** Foreground minutes since midnight for one package; null when the query is unavailable. */
    private fun todayUsedMinutes(pkg: String): Int? {
        if (!WatcherPermissions.usageAccessGranted(this)) return null
        return DailyUsage.todayMinutes(this)[pkg]
    }

    private inner class OverlayBridge(private val pkg: String) {
        @JavascriptInterface
        fun applyPenalty(fallbackCollection: String): String? {
            if (pkg != overlayPackage) return null
            val preferences = capacitorPreferences()
            val raw = preferences.getString(PENGUIN_COLLECTION_STORAGE_KEY, null)
            val penguins = try {
                JSONArray(raw ?: fallbackCollection)
            } catch (error: JSONException) {
                Log.e(TAG, "Invalid stored penguin collection", error)
                return null
            }
            if (penguins.length() == 0) {
                if (raw == null) {
                    preferences.edit()
                        .putString(PENGUIN_COLLECTION_STORAGE_KEY, penguins.toString())
                        .apply()
                }
                return null
            }

            val fallenPenguinName = penguins.optJSONObject(0)?.optString("name")
                ?.takeIf { it.isNotBlank() }
            val remainingPenguins = JSONArray()
            for (index in 1 until penguins.length()) {
                remainingPenguins.put(penguins.opt(index))
            }
            preferences.edit()
                .putString(PENGUIN_COLLECTION_STORAGE_KEY, remainingPenguins.toString())
                .apply()
            return fallenPenguinName
        }

        @JavascriptInterface
        fun dismiss(outcome: String) {
            if (pkg == overlayPackage) dismissOverlay(outcome)
        }
    }

    // ------------------------------------------------------------------
    // Foreground bookkeeping
    // ------------------------------------------------------------------

    private fun startForegroundWithNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(
                android.app.NotificationChannel(
                    CHANNEL_ID,
                    "App watcher",
                    NotificationManager.IMPORTANCE_LOW
                ).apply {
                    description = "Detects apps opening and shows the Glacier pause screen"
                }
            )
        }

        val contentIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Glacier is watching")
            .setContentText("If you open apps past your limits, a pause will be enforced")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .build()

        ServiceCompat.startForeground(
            this,
            NOTIFICATION_ID,
            notification,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        )
    }

    companion object {
        private const val TAG = "AppWatcherService"

        private const val NOTIFICATION_ID = 42
        private const val CHANNEL_ID = "app_watcher"

        private const val WATCH_INTERVAL_MS = 1_000L
        private const val LOOKBACK_MS = 2_000L

        /**
         * Keys the web app writes through @capacitor/preferences (localStorage
         * on web, SharedPreferences group "CapacitorStorage" on device). The
         * watcher reads both directly on every tick — see [readLimitMinutes]
         * and [readPauseSeconds].
         */
        private const val LIMITS_STORAGE_KEY = "glacier_app_limits_v1"
        private const val FOCUS_PAUSE_APPS_STORAGE_KEY = "glacier_focus_pause_apps_v1"
        private const val FOCUS_SESSION_ACTIVE_STORAGE_KEY = "glacier_focus_session_active"
        private const val ONBOARDING_ANSWERS_STORAGE_KEY = "glacier_onboarding_answers_v1"
        private const val BLOCK_ALL_APPS_IN_FOCUS_MODE_KEY = "blockAllAppsInFocusMode"
        private const val PAUSE_SECONDS_STORAGE_KEY = "glacier_pause_seconds"
        private const val PENGUIN_COLLECTION_STORAGE_KEY = "glacier_penguins_v1"

        /** Fallback when Settings has never set pause seconds (matches the UI default). */
        private const val DEFAULT_PAUSE_SECONDS = 2
        private const val MIN_PAUSE_SECONDS = 1
        private const val MAX_PAUSE_SECONDS = 300

        /**
         * Grace period after the service (re)starts before the watch loop
         * begins. Safety valve: if a crash -> overlay -> crash loop starts
         * (process dies, START_STICKY brings the service back, the overlay
         * reappears), the user gets this window — with the foreground
         * notification already showing — to force-stop or uninstall before
         * any pause can be displayed again. The baseline is taken when the
         * loop actually starts, so whatever is open at that moment stays
         * exempt; only transitions after the delay can trigger a pause.
         */
        private const val WATCH_START_DELAY_MS = 15_000L

        /**
         * Re-pause cadence, anchored to the moment the overlay was last
         * dismissed for a given app. The app gets this much quiet foreground
         * time; once it elapses with the app still open, the pause prompt
         * reappears — a fresh open transition is NOT required. Also
         * suppresses an immediate re-pause when the user returns to an app
         * within the window (e.g. switching away and back after 1 minute).
         */
        /** Credit a "continue" (penalty accepted) dismissal earns. */
        private const val PAUSE_INTERVAL_MS = 10 * 60 * 1000L

        /** How long a "nevermind" dismissal stays quiet while the app stays open. */
        private const val DECLINED_RECHECK_MS = 30_000L

        /**
         * Packages the watcher must never pause: settings, home screens,
         * phone/telephony UI, system shells and permission dialogs. The
         * resolved launcher is additionally excluded at runtime. Also
         * includes Glacier itself and the system clock app.
         *
         * Exposed to the web UI through [GlacierPlugin.getWhitelist] so the
         * homescreen limit editor can mark protected apps — the UI reads the
         * same source the watcher enforces and cannot drift from it.
         */
        val UNBLOCKABLE_PACKAGES = setOf(
            "com.android.systemui",
            "com.android.keyguard",
            "android",
            "com.android.settings",
            "com.android.launcher3",
            "com.google.android.apps.nexuslauncher",
            "com.miui.home",
            "com.sec.android.app.launcher",
            "com.oppo.launcher",
            "com.oplus.launcher",
            "com.huawei.android.launcher",
            "org.lineageos.trebuchet",
            "com.android.dialer",
            "com.samsung.android.dialer",
            "com.google.android.dialer",
            "com.android.phone",
            "com.android.incallui",
            "com.android.server.telecom",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.example.hcigroupproject.glacier",
            "com.sec.android.app.clockpackage"
        )

        private const val OVERLAY_DOMAIN = "glacier.local"
        private const val OVERLAY_BASE_URL = "https://$OVERLAY_DOMAIN/"

        /** How long the overlay page may take to load before it is dismissed. */
        private const val OVERLAY_LOAD_TIMEOUT_MS = 10_000L

        /**
         * Runs on every page the overlay loads (paused → confirm → penalty,
         * and the /paused/home dead-end). Navigation INSIDE /paused/ is left
         * alone so the real flow renders over the offending app. The overlay
         * is dismissed at the terminal points of the flow, reporting the
         * user's decision to the service:
         *  - "continue" — the penalty page's "Continue" button: penalty
         *    accepted, the app earns its full quiet window.
         *  - "decline" — a click on any link that leaves /paused/ (confirm's
         *    "NO" → "/") or arriving on /paused/home (the "NO, don't use the
         *    app" outcome; that page has no exit, so leaving it up would
         *    trap the user under the overlay), or the confirm page's "Close
         *    App" button: no credit granted. Other buttons are handled by
         *    the page, including "Yes, Proceed" and its sacrifice animation.
         */
        private const val OVERLAY_SCRIPT =
            "(function(){if(window.location.pathname.indexOf('/paused/home')!==-1)" +
                "{window.AndroidOverlay.dismiss('decline');return;}" +
                "document.addEventListener('click',function(ev){" +
                "var el=ev.target;while(el&&el.tagName!=='A'&&el.tagName!=='BUTTON'){el=el.parentElement;}" +
                "if(!el)return;" +
                "if(el.tagName==='A'){var u=new URL(el.href,window.location.href);" +
                "if(u.pathname.indexOf('/paused/')!==0){ev.preventDefault();ev.stopPropagation();window.AndroidOverlay.dismiss('decline');}" +
                "}else{var outcome=el.getAttribute('data-overlay-dismiss');" +
                "if(outcome!=='continue'&&outcome!=='decline')return;" +
                "ev.preventDefault();ev.stopPropagation();window.AndroidOverlay.dismiss(outcome);}" +
                "},true);})();"

        @Volatile
        var isRunning = false
            private set

        fun start(context: Context) {
            if (isRunning) return
            val intent = Intent(context, AppWatcherService::class.java)
            ContextCompat.startForegroundService(context, intent)
        }
    }

    /**
     * Serves the bundled static export. The web app lives in
     * `assets/public/`; the `/assets/` URL prefix is treated as the web
     * root, and everything else (the export's absolute `/_next/...` chunk
     * paths) is resolved under `public/` too.
     */
    private class BundledAssetsHandler(private val context: Context) :
        WebViewAssetLoader.PathHandler {

        override fun handle(path: String): WebResourceResponse? {
            val webPath = path.trimStart('/').removePrefix("assets/").trimStart('/')
            val assetPath = "public/$webPath"
            return try {
                val stream = context.assets.open(assetPath)
                WebResourceResponse(
                    mimeTypeFor(assetPath),
                    if (isText(assetPath)) "utf-8" else null,
                    stream
                )
            } catch (_: IOException) {
                null
            }
        }

        private fun mimeTypeFor(assetPath: String): String {
            val ext = assetPath.substringAfterLast('.', "").lowercase()
            return when (ext) {
                "html" -> "text/html"
                "js" -> "application/javascript"
                "css" -> "text/css"
                "json" -> "application/json"
                "svg" -> "image/svg+xml"
                "png" -> "image/png"
                "jpg", "jpeg" -> "image/jpeg"
                "webp" -> "image/webp"
                "ico" -> "image/x-icon"
                "woff" -> "font/woff"
                "woff2" -> "font/woff2"
                "txt" -> "text/plain"
                else -> android.webkit.MimeTypeMap.getSingleton()
                    .getMimeTypeFromExtension(ext) ?: "application/octet-stream"
            }
        }

        private fun isText(assetPath: String): Boolean {
            val ext = assetPath.substringAfterLast('.', "").lowercase()
            return ext in setOf("html", "js", "css", "json", "svg", "txt")
        }
    }
}
