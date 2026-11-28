package com.example.hcigroupproject.glacier

// Decoupled input: one stat per app, before filtering. Units are milliseconds.
data class AppStat(val appName: String, val foregroundMillis: Long)

data class UsageSummary(
    val totalMinutes: Int,   // summed over ALL apps (>= 0)
    val totalAppCount: Int,  // apps with > 0 foreground time
    val topApps: List<Pair<String, Int>>, // (appName, minutes), sorted desc, capped at topN
)

object UsageSummarizer {
    fun summarize(stats: List<AppStat>, topN: Int): UsageSummary {
        val positive = stats.filter { it.foregroundMillis > 0 }
        val byMinutes = positive.map {
            Pair(it.appName, (it.foregroundMillis / 60000L).toInt())
        }
        val total = byMinutes.sumOf { it.second }
        return UsageSummary(
            totalMinutes = total,
            totalAppCount = byMinutes.size,
            topApps = byMinutes.sortedByDescending { it.second }.take(topN),
        )
    }
}
