package com.example.hcigroupproject.glacier

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.Calendar

@CapacitorPlugin(name = "Glacier")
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
                val time = usage.totalTimeInForeground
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

    /**
     * The never-pause whitelist the watcher enforces: UNBLOCKABLE_PACKAGES
     * plus the resolved launcher (the exact gate checked before every
     * "display over other apps" overlay in showOverlay). The web app hydrates
     * from this on launch so the limit editor can mark protected apps.
     */
    @PluginMethod
    fun getWhitelist(call: PluginCall) {
        val packages = LinkedHashSet(AppWatcherService.UNBLOCKABLE_PACKAGES)
        val launcher = Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_HOME)
            .resolveActivity(context.packageManager)
            ?.packageName
        if (launcher != null) packages.add(launcher)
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
}