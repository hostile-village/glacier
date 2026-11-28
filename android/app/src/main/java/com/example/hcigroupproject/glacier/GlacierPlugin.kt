package com.example.hcigroupproject.glacier

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.provider.Settings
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

    @PluginMethod
    fun openUsageAccessSettings(call: PluginCall) {
        val ctx = context
        try {
            val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
            // In some cases, a matching Activity may not exist — safeguard against that.
            if (intent.resolveActivity(ctx.packageManager) == null) {
                call.reject("Usage access settings are not available on this device")
                return
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(intent)
            call.resolve()
        } catch (e: Exception) {
            call.reject("Unable to open usage access settings", e)
        }
    }
}