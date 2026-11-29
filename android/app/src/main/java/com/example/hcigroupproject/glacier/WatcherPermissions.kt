package com.example.hcigroupproject.glacier

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings

/**
 * Shared checks and deep links for the two special-access permissions the
 * app watcher needs:
 *
 *  - SYSTEM_ALERT_WINDOW ("Display over other apps") — lets the pause
 *    overlay float above whatever app is in the foreground.
 *  - PACKAGE_USAGE_STATS ("Usage access") — lets the watcher read
 *    UsageStatsManager events to know which app is in the foreground.
 *
 * Both are granted in system Settings, not via the runtime permission
 * dialog, so every call site must handle the not-granted state honestly
 * instead of assuming the grant.
 */
object WatcherPermissions {

    /** True when the app may read foreground-activity events. */
    fun usageAccessGranted(context: Context): Boolean {
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                ) == AppOpsManager.MODE_ALLOWED
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                ) == AppOpsManager.MODE_ALLOWED
            }
        } catch (_: SecurityException) {
            false
        }
    }

    /** True when the "Display over other apps" permission is granted. */
    fun canDrawOverlays(context: Context): Boolean = Settings.canDrawOverlays(context)

    /**
     * Deep-links to the "Display over other apps" grant screen.
     * Returns false (and opens nothing) when no Activity can handle the
     * intent, so the caller can surface a clear error instead of silently
     * doing nothing.
     */
    fun openOverlaySettings(context: Context): Boolean {
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:${context.packageName}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return if (intent.resolveActivity(context.packageManager) != null) {
            context.startActivity(intent)
            true
        } else {
            false
        }
    }

    /**
     * Deep-links to the "Usage access" grant screen (where PACKAGE_USAGE_STATS
     * is flipped). Returns false when no Activity can handle the intent.
     */
    fun openUsageAccessSettings(context: Context): Boolean {
        val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return if (intent.resolveActivity(context.packageManager) != null) {
            context.startActivity(intent)
            true
        } else {
            false
        }
    }

    /**
     * True when the app sits on the "Don't optimize" whitelist. Without the
     * exemption, Doze / App Standby and aggressive OEM battery managers can
     * kill the watcher service process even though it runs in the foreground.
     */
    fun ignoringBatteryOptimizations(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    /**
     * Asks the system to exempt Glacier from battery optimizations: fires the
     * one-tap system dialog (ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS),
     * falling back to the full battery-optimization settings list when the
     * dialog intent has no handler on this device/ROM. Returns false when
     * nothing could be launched. (The direct dialog is Play-policy-sensitive,
     * but this app is a single-user prototype, not Play-distributed.)
     */
    fun requestBatteryOptimizationExemption(context: Context): Boolean {
        val direct = Intent(
            Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
            Uri.parse("package:${context.packageName}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (direct.resolveActivity(context.packageManager) != null) {
            return runCatching { context.startActivity(direct) }.isSuccess
        }
        val settings = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return if (settings.resolveActivity(context.packageManager) != null) {
            runCatching { context.startActivity(settings) }.isSuccess
        } else {
            false
        }
    }
}