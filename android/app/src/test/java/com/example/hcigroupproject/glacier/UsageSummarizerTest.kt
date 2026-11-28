package com.example.hcigroupproject.glacier

import org.junit.Assert.assertEquals
import org.junit.Test

class UsageSummarizerTest {
    private val stats = listOf(
        AppStat("Instagram", 102 * 60_000L),
        AppStat("YouTube", 58 * 60_000L),
        AppStat("Spotify", 24 * 60_000L),
        AppStat("Zero", 0L),
    )

    @Test
    fun `excludes non-positive foreground time from everything`() {
        val s = UsageSummarizer.summarize(stats, 6)
        assertEquals(3, s.totalAppCount)
        assertEquals(102 + 58 + 24, s.totalMinutes)
        assertEquals(0, s.topApps.count { it.second <= 0 })
    }

    @Test
    fun `total sums ALL apps, not just the returned top rows`() {
        val s = UsageSummarizer.summarize(stats, 2)
        assertEquals(2, s.topApps.size)
        assertEquals(102 + 58 + 24, s.totalMinutes) // total still covers all 3
    }

    @Test
    fun `sorts top apps by minutes descending`() {
        val s = UsageSummarizer.summarize(stats, 6)
        assertEquals("Instagram", s.topApps[0].first)
        assertEquals("YouTube", s.topApps[1].first)
        assertEquals(102, s.topApps[0].second)
    }

    @Test
    fun `caps the returned list at topN`() {
        val s = UsageSummarizer.summarize(stats, 1)
        assertEquals(1, s.topApps.size)
    }

    @Test
    fun `empty input yields empty summary`() {
        val s = UsageSummarizer.summarize(emptyList(), 6)
        assertEquals(0, s.totalMinutes)
        assertEquals(0, s.totalAppCount)
        assertEquals(0, s.topApps.size)
    }
}
