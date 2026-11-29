package com.example.hcigroupproject.glacier

import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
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

/**
 * Foreground service that watches for apps opening and interrupts the user
 * with Glacier's pause screen drawn OVER the offending app.
 *
 * Detection: polls [UsageStatsManager.queryEvents] every second and reacts
 * to ACTIVITY_RESUMED transitions (an app actually opening), not to the
 * steady state. Requires the "Usage access" special permission.
 *
 * Overlay: a full-screen TYPE_APPLICATION_OVERLAY window whose WebView loads
 * the real exported pause screen (`paused.html?app=<name>`) from the app's
 * bundled web assets, served through [WebViewAssetLoader] — the static
 * export references absolute `/_next/...` chunk paths, so a plain file://
 * load would resolve nothing. Requires the "Display over other apps"
 * special permission (SYSTEM_ALERT_WINDOW).
 *
 * Dismissal: the overlay closes when the user finishes the flow (see
 * [OVERLAY_SCRIPT]) or leaves the paused app. The outcome decides the
 * credit: "continue" (penalty accepted) earns [PAUSE_INTERVAL_MS] of quiet
 * foreground time — the prompt reappears after that even with no re-open —
 * while "nevermind" earns nothing: reopening the refused app pauses it
 * again immediately.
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
     * starts — see that constant for the crash-loop safety rationale.
     */
    private val startWatchRunnable = Runnable {
        // Baseline: never pause the app that is ALREADY open when the
        // watcher starts. Only react to app-open transitions from here on.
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
            // forward. The pause has served its purpose — drop the overlay
            // instead of floating it over whatever comes next. "Decline": an
            // interrupted pause grants no credit, so a reopen pauses again.
            if (foregroundPackageNow() != overlayPackage) dismissOverlay()
            return
        }
        val pkg = foregroundPackageNow() ?: return
        if (pkg == packageName || pkg == launcherPackage || pkg in UNBLOCKABLE_PACKAGES) {
            lastForeground = pkg
            return
        }
        val changed = pkg != lastForeground
        lastForeground = pkg

        val dismissed = dismissedAt[pkg]
        if (dismissed == null) {
            // No dismissal record: either the first open of an app since the
            // watcher started, or a REOPEN after the user said "nevermind"
            // (which grants no credit). Either way, pause the opening. An
            // app already open when the watcher started stays untouched (no
            // transition, no record).
            if (changed) {
                Log.i(TAG, "App opened: $pkg — showing pause overlay")
                showOverlay(pkg)
            }
            return
        }

        val elapsed = System.currentTimeMillis() - dismissed
        val declinedThisRound = declined[pkg] == true

        // Returned to an app the user just refused: "nevermind" grants no
        // free pass — pause again immediately, no waiting.
        if (changed && declinedThisRound) {
            Log.i(TAG, "Reopen after decline: $pkg — showing pause overlay")
            showOverlay(pkg)
            return
        }

        // Cadence: with "continue" the app gets PAUSE_INTERVAL_MS of quiet
        // foreground time (even with no re-open); with "nevermind" it gets
        // only a short window to actually leave before the prompt returns.
        val quiet = if (declinedThisRound) DECLINED_RECHECK_MS else PAUSE_INTERVAL_MS
        if (elapsed >= quiet) {
            Log.i(TAG, "Pause cadence: $pkg — showing pause overlay")
            showOverlay(pkg)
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

    private fun showOverlay(pkg: String) {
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
        val url = OVERLAY_BASE_URL + "assets/paused.html?app=" + Uri.encode(label)
        Log.i(TAG, "Loading pause overlay for $pkg ($label) at $url")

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
                if (outcome == "continue") {
                    // Penalty accepted: the app earns a full quiet window.
                    dismissedAt[pkg] = System.currentTimeMillis()
                    declined.remove(pkg)
                } else {
                    // "Nevermind": no free pass. Keep a record so a quick
                    // reopen pauses immediately and a stay-open gets only a
                    // short recheck before the prompt returns.
                    dismissedAt[pkg] = System.currentTimeMillis()
                    declined[pkg] = true
                }
            }
            overlayPackage = null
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

    private inner class OverlayBridge(private val pkg: String) {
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
         *  - "continue" — the penalty page's "Continue" button (a plain
         *    button, no href, so it cannot be caught as a link): penalty
         *    accepted, the app earns its full quiet window.
         *  - "decline" — a click on any link that leaves /paused/ (confirm's
         *    "NO" → "/") or arriving on /paused/home (the "NO, don't use the
         *    app" outcome; that page has no exit, so leaving it up would
         *    trap the user under the overlay): no credit granted.
         */
        private const val OVERLAY_SCRIPT =
            "(function(){if(window.location.pathname.indexOf('/paused/home')!==-1)" +
                "{window.AndroidOverlay.dismiss('decline');return;}" +
                "document.addEventListener('click',function(ev){" +
                "var el=ev.target;while(el&&el.tagName!=='A'&&el.tagName!=='BUTTON'){el=el.parentElement;}" +
                "if(!el)return;" +
                "if(el.tagName==='A'){var u=new URL(el.href,window.location.href);" +
                "if(u.pathname.indexOf('/paused/')!==0){ev.preventDefault();ev.stopPropagation();window.AndroidOverlay.dismiss('decline');}" +
                "}else{ev.preventDefault();ev.stopPropagation();window.AndroidOverlay.dismiss('continue');}" +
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
