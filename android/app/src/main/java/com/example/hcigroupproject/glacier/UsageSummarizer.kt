package com.example.hcigroupproject.glacier

import android.content.Context
import android.app.usage.UsageStatsManager
import java.util.Calendar

// Decoupled input: one stat per app, before filtering. Units are milliseconds.
data class AppStat(val packageName: String, val appName: String, val foregroundMillis: Long)

data class AppUsage(val packageName: String, val appName: String, val minutes: Int)

data class UsageSummary(
    val totalMinutes: Int,   // summed over ALL apps (>= 0)
    val totalAppCount: Int,  // apps with > 0 foreground time
    val topApps: List<AppUsage>, // sorted desc, capped at topN, package-keyed
)

object UsageSummarizer {
    fun summarize(stats: List<AppStat>, topN: Int): UsageSummary {
        val positive = stats.filter { it.foregroundMillis > 0 }
        val byMinutes = positive.map {
            AppUsage(it.packageName, it.appName, (it.foregroundMillis / 60000L).toInt())
        }
        val total = byMinutes.sumOf { it.minutes }
        return UsageSummary(
            totalMinutes = total,
            totalAppCount = byMinutes.size,
            topApps = byMinutes.sortedByDescending { it.minutes }.take(topN),
        )
    }
}

/**
 * Shared "since midnight" usage queries for the plugin (homescreen report
 * and app catalog) and the watcher (per-tick limit enforcement), so both
 * sides measure today's usage identically.
 */
internal object DailyUsage {

    /** Milliseconds at local start of day (midnight). */
    fun startOfTodayMillis(): Long {
        val cal = Calendar.getInstance()
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        return cal.timeInMillis
    }

    /**
     * Foreground minutes since midnight per package, floor-truncated. A null
     * query result (no usage-access grant, device locked on Android R+)
     * yields an empty map, which callers must treat as "unknown", not zero.
     */
    fun todayMinutes(context: Context): Map<String, Int> {
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return emptyMap()
        val stats = runCatching {
            usm.queryUsageStats(
                UsageStatsManager.INTERVAL_DAILY,
                startOfTodayMillis(),
                System.currentTimeMillis(),
            )
        }.getOrNull() ?: return emptyMap()

        val millis = HashMap<String, Long>()
        for (usage in stats) {
            if (usage.totalTimeInForeground <= 0) continue
            millis.merge(usage.packageName, usage.totalTimeInForeground) { a, b -> a + b }
        }
        return millis.mapValues { (it.value / 60_000L).toInt() }
    }
}