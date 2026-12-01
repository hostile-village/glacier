package com.example.hcigroupproject.glacier

import android.Manifest
import android.app.AppOpsManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.Calendar

@CapacitorPlugin(
    name = "Glacier",
    permissions = [
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
        )
    ]
)
class GlacierPlugin : Plugin() {

    @PluginMethod
    fun getPlatformInfo(call: PluginCall) {
        val result = JSObject()
        result.put("platform", "android")
        result.put("sdkVersion", Build.VERSION.SDK_INT)
        result.put("model", Build.MODEL)
        call.resolve(result)
    }

    @PluginMethod
    fun getNotificationAccess(call: PluginCall) {
        call.resolve(notificationAccessStatus())
    }

    @PluginMethod
    fun requestNotificationAccess(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            requestPermissionForAlias("notifications", call, "notificationAccessPermissionCallback")
            return
        }
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled() &&
            !launchNotificationSettings()
        ) {
            call.reject("Could not open notification settings on this device.")
            return
        }
        call.resolve(notificationAccessStatus())
    }

    @PermissionCallback
    private fun notificationAccessPermissionCallback(call: PluginCall) {
        call.resolve(notificationAccessStatus())
    }

    private fun notificationAccessStatus(): JSObject {
        val permissionGranted =
            Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                getPermissionState("notifications") == PermissionState.GRANTED
        val result = JSObject()
        result.put("available", true)
        result.put(
            "granted",
            permissionGranted && NotificationManagerCompat.from(context).areNotificationsEnabled()
        )
        return result
    }

    @PluginMethod
    fun openNotificationSettings(call: PluginCall) {
        val result = JSObject()
        result.put("opened", launchNotificationSettings())
        call.resolve(result)
    }

    private fun launchNotificationSettings(): Boolean {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        } else {
            Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:${context.packageName}")
            )
        }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (intent.resolveActivity(context.packageManager) == null) return false
        return runCatching {
            context.startActivity(intent)
            true
        }.getOrDefault(false)
    }

    @PluginMethod
    fun startFocusTimerNotification(call: PluginCall) {
        val minutes = focusTimerMinutes(call) ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            requestPermissionForAlias("notifications", call, "focusNotificationPermissionCallback")
            return
        }
        showFocusTimerProgress(call, minutes.first, minutes.second)
    }

    @PermissionCallback
    private fun focusNotificationPermissionCallback(call: PluginCall) {
        if (getPermissionState("notifications") != PermissionState.GRANTED) {
            call.reject("Notification permission is required for focus timer alerts.")
            return
        }
        val minutes = focusTimerMinutes(call) ?: return
        showFocusTimerProgress(call, minutes.first, minutes.second)
    }

    @PluginMethod
    fun updateFocusTimerNotification(call: PluginCall) {
        val minutes = focusTimerMinutes(call) ?: return
        if (!notificationsAllowed(call)) return
        showFocusTimerProgress(call, minutes.first, minutes.second)
    }

    @PluginMethod
    fun completeFocusTimerNotification(call: PluginCall) {
        if (!notificationsAllowed(call)) return
        ensureFocusNotificationChannels()
        NotificationManagerCompat.from(context).cancel(FOCUS_TIMER_NOTIFICATION_ID)
        val notification = NotificationCompat.Builder(context, FOCUS_COMPLETE_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Focus session complete")
            .setContentText("Your focus timer is done.")
            .setContentIntent(focusNotificationIntent())
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_SOUND or NotificationCompat.DEFAULT_VIBRATE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()
        NotificationManagerCompat.from(context).notify(FOCUS_COMPLETE_NOTIFICATION_ID, notification)
        call.resolve()
    }

    @PluginMethod
    fun cancelFocusTimerNotification(call: PluginCall) {
        NotificationManagerCompat.from(context).cancel(FOCUS_TIMER_NOTIFICATION_ID)
        call.resolve()
    }

    private fun focusTimerMinutes(call: PluginCall): Pair<Int, Int>? {
        val remainingMinutes = call.getInt("remainingMinutes")
        val totalMinutes = call.getInt("totalMinutes")
        if (remainingMinutes == null || totalMinutes == null ||
            totalMinutes !in 1..120 || remainingMinutes !in 0..totalMinutes
        ) {
            call.reject("Focus timer minutes must be between 0 and 120.")
            return null
        }
        return Pair(remainingMinutes, totalMinutes)
    }

    private fun notificationsAllowed(call: PluginCall): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            call.reject("Notification permission is required for focus timer alerts.")
            return false
        }
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) {
            call.reject("Enable notifications for Glacier to receive focus timer alerts.")
            return false
        }
        return true
    }

    private fun showFocusTimerProgress(call: PluginCall, remainingMinutes: Int, totalMinutes: Int) {
        if (!notificationsAllowed(call)) return
        ensureFocusNotificationChannels()
        val notification = NotificationCompat.Builder(context, FOCUS_TIMER_CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Glacier focus timer")
            .setContentText("$remainingMinutes / $totalMinutes minutes remaining")
            .setContentIntent(focusNotificationIntent())
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setProgress(totalMinutes, totalMinutes - remainingMinutes, false)
            .build()
        NotificationManagerCompat.from(context).notify(FOCUS_TIMER_NOTIFICATION_ID, notification)
        call.resolve()
    }

    private fun ensureFocusNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.createNotificationChannel(
            NotificationChannel(
                FOCUS_TIMER_CHANNEL_ID,
                "Focus timer",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows the time remaining in your focus session"
                setSound(null, null)
            }
        )
        manager.createNotificationChannel(
            NotificationChannel(
                FOCUS_COMPLETE_CHANNEL_ID,
                "Focus timer alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Sounds when a focus session is complete"
                enableVibration(true)
                setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                        .build()
                )
            }
        )
    }

    private fun focusNotificationIntent(): PendingIntent {
        val intent = Intent(context, MainActivity::class.java)
        return PendingIntent.getActivity(
            context,
            FOCUS_NOTIFICATION_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    @PluginMethod
    fun getWeeklyUsageStats(call: PluginCall) {
        val ctx = context
        val result = JSObject()
        val granted = WatcherPermissions.usageAccessGranted(ctx)
        result.put("granted", granted)
        if (!granted) {
            result.put("apps", JSArray())
            call.resolve(result)
            return
        }

        val usageStatsManager =
            ctx.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        if (usageStatsManager == null) {
            call.reject("Usage stats service is unavailable.")
            return
        }

        val now = System.currentTimeMillis()
        val today = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val weekStart = (today.clone() as Calendar).apply {
            add(Calendar.DAY_OF_YEAR, -6)
        }
        fun dayKey(calendar: Calendar): Int =
            calendar.get(Calendar.YEAR) * 1000 + calendar.get(Calendar.DAY_OF_YEAR)

        val dayIndexes = HashMap<Int, Int>()
        val day = weekStart.clone() as Calendar
        repeat(7) { index ->
            dayIndexes[dayKey(day)] = index
            day.add(Calendar.DAY_OF_YEAR, 1)
        }

        val stats = try {
            usageStatsManager.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY,
                weekStart.timeInMillis,
                now,
            )
        } catch (error: Exception) {
            call.reject("Could not read weekly app usage.", error)
            return
        }

        val usageByPackage = HashMap<String, LongArray>()
        for (usage in stats) {
            if (usage.packageName == ctx.packageName || usage.totalTimeInForeground <= 0) continue
            val usageDay = Calendar.getInstance().apply {
                timeInMillis = usage.firstTimeStamp
            }
            val dayIndex = dayIndexes[dayKey(usageDay)] ?: continue
            val dailyMillis = usageByPackage.getOrPut(usage.packageName) { LongArray(7) }
            dailyMillis[dayIndex] += usage.totalTimeInForeground
        }

        val pm = ctx.packageManager
        val apps = JSArray()
        for ((packageName, dailyMillis) in usageByPackage) {
            val label = try {
                pm.getApplicationInfo(packageName, 0).loadLabel(pm).toString()
            } catch (error: Exception) {
                packageName
            }
            val dailyMinutes = JSArray()
            for (millis in dailyMillis) {
                dailyMinutes.put(millis / 60000.0)
            }
            val entry = JSObject()
            entry.put("packageName", packageName)
            entry.put("appName", label)
            entry.put("dailyMinutes", dailyMinutes)
            apps.put(entry)
        }

        result.put("apps", apps)
        call.resolve(result)
    }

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

        val stats = runCatching {
            usageStatsManager.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY,
                DailyUsage.startOfTodayMillis(),
                System.currentTimeMillis(),
            )
        }.getOrNull() ?: emptyList()
        val pm = ctx.packageManager
        val appStats = stats
            .filter { it.packageName != ctx.packageName }
            .map { usage ->
                val time = usage.totalTimeInForeground
                val label = try {
                    pm.getApplicationInfo(usage.packageName, 0).loadLabel(pm).toString()
                } catch (e: Exception) {
                    usage.packageName
                }
                AppStat(usage.packageName, label, time)
            }

        val summary = UsageSummarizer.summarize(appStats, topN = 6)

        result.put("totalMinutes", summary.totalMinutes)
        result.put("totalAppCount", summary.totalAppCount)
        val arr = JSArray()
        for (app in summary.topApps) {
            val entry = JSObject()
            entry.put("packageName", app.packageName)
            entry.put("appName", app.appName)
            entry.put("minutes", app.minutes)
            arr.put(entry)
        }
        result.put("apps", arr)
        call.resolve(result)
    }

    /**
     * The launcher-visible app catalog (MAIN + LAUNCHER activities, deduped
     * by package): per-app packageName / label / whitelisted / todayMinutes.
     * This is the single source the limit editor renders on-device — no
     * hardcoded app list. Whitelisted mirrors the exact showOverlay gate
     * (UNBLOCKABLE_PACKAGES ∪ resolved launcher ∪ Glacier itself).
     */
    @PluginMethod
    fun getAppCatalog(call: PluginCall) {
        val ctx = context
        val pm = ctx.packageManager

        val launcherIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val resolveInfos = runCatching { pm.queryIntentActivities(launcherIntent, 0) }
            .getOrDefault(emptyList())
        val byPackage = LinkedHashMap<String, android.content.pm.ResolveInfo>()
        for (info in resolveInfos) {
            val pkg = info.activityInfo?.packageName ?: continue
            if (!byPackage.containsKey(pkg)) byPackage[pkg] = info
        }

        val whitelist = LinkedHashSet(AppWatcherService.UNBLOCKABLE_PACKAGES).apply {
            resolveLauncherPackage()?.let { add(it) }
            add(ctx.packageName)
        }

        val todayMinutes = DailyUsage.todayMinutes(ctx)

        val entries = byPackage.map { (pkg, info) ->
            val label = info.loadLabel(pm)?.toString()?.takeIf { it.isNotBlank() } ?: pkg
            Triple(pkg, label, info)
        }.sortedBy { it.second.lowercase() }

        val arr = JSArray()
        for ((pkg, label, _) in entries) {
            val entry = JSObject()
            entry.put("packageName", pkg)
            entry.put("label", label)
            entry.put("whitelisted", pkg in whitelist)
            entry.put("todayMinutes", todayMinutes[pkg] ?: 0)
            arr.put(entry)
        }
        val result = JSObject()
        result.put("apps", arr)
        call.resolve(result)
    }

    private fun resolveLauncherPackage(): String? {
        return Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_HOME)
            .resolveActivity(context.packageManager)
            ?.packageName
    }

    /**
     * The never-pause whitelist the watcher enforces: UNBLOCKABLE_PACKAGES
     * plus the resolved launcher (the exact gate checked before every
     * "display over other apps" overlay in showOverlay). The web app hydrates
     * from this on launch so the limit editor can mark protected apps.
     */
    @PluginMethod
    fun getWhitelist(call: PluginCall) {
        val packages = LinkedHashSet(AppWatcherService.UNBLOCKABLE_PACKAGES)
        resolveLauncherPackage()?.let { packages.add(it) }
        val arr = JSArray()
        packages.forEach { arr.put(it) }
        val result = JSObject()
        result.put("packages", arr)
        call.resolve(result)
    }

    /** Starts the app-watching foreground service (no-op if already running). */
    @PluginMethod
    fun startWatcher(call: PluginCall) {
        AppWatcherService.start(context)
        val result = JSObject()
        result.put("started", true)
        call.resolve(result)
    }

    /** Honest permission/runtime state so the UI can render grant prompts. */
    @PluginMethod
    fun getWatcherStatus(call: PluginCall) {
        val result = JSObject()
        result.put("running", AppWatcherService.isRunning)
        result.put("overlayPermission", WatcherPermissions.canDrawOverlays(context))
        result.put("usageAccess", WatcherPermissions.usageAccessGranted(context))
        result.put("batteryOptimizationExempt", WatcherPermissions.ignoringBatteryOptimizations(context))
        call.resolve(result)
    }

    /** Deep-links to the "Display over other apps" grant screen. */
    @PluginMethod
    fun openOverlaySettings(call: PluginCall) {
        val opened = WatcherPermissions.openOverlaySettings(context)
        val result = JSObject()
        result.put("opened", opened)
        call.resolve(result)
    }

    /** Deep-links to the "Usage access" grant screen. */
    @PluginMethod
    fun openUsageAccessSettings(call: PluginCall) {
        val opened = WatcherPermissions.openUsageAccessSettings(context)
        val result = JSObject()
        result.put("opened", opened)
        call.resolve(result)
    }

    /**
     * Asks the system to exempt Glacier from battery optimizations (one-tap
     * dialog, or the battery settings list when the dialog is unavailable).
     */
    @PluginMethod
    fun requestBatteryOptimizationExemption(call: PluginCall) {
        val opened = WatcherPermissions.requestBatteryOptimizationExemption(context)
        val result = JSObject()
        result.put("opened", opened)
        call.resolve(result)
    }

    companion object {
        private const val FOCUS_TIMER_NOTIFICATION_ID = 43
        private const val FOCUS_COMPLETE_NOTIFICATION_ID = 44
        private const val FOCUS_NOTIFICATION_REQUEST_CODE = 43
        private const val FOCUS_TIMER_CHANNEL_ID = "focus_timer"
        private const val FOCUS_COMPLETE_CHANNEL_ID = "focus_timer_complete"
    }
}