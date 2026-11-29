package com.example.hcigroupproject.glacier

import org.junit.Assert.assertEquals
import org.junit.Test

class UsageSummarizerTest {
    private val stats = listOf(
        AppStat("com.instagram.android", "Instagram", 102 * 60_000L),
        AppStat("com.google.android.youtube", "YouTube", 58 * 60_000L),
        AppStat("com.spotify.music", "Spotify", 24 * 60_000L),
        AppStat("com.example.zero", "Zero", 0L),
    )

    @Test
    fun `excludes non-positive foreground time from everything`() {
        val s = UsageSummarizer.summarize(stats, 6)
        assertEquals(3, s.totalAppCount)
        assertEquals(102 + 58 + 24, s.totalMinutes)
        assertEquals(0, s.topApps.count { it.minutes <= 0 })
    }

    @Test
    fun `total sums ALL apps, not just the returned top rows`() {
        val s = UsageSummarizer.summarize(stats, 2)
        assertEquals(2, s.topApps.size)
        assertEquals(102 + 58 + 24, s.totalMinutes) // total still covers all 3
    }

    @Test
    fun `sorts top apps by minutes descending and keeps package identity`() {
        val s = UsageSummarizer.summarize(stats, 6)
        assertEquals("com.instagram.android", s.topApps[0].packageName)
        assertEquals("Instagram", s.topApps[0].appName)
        assertEquals(102, s.topApps[0].minutes)
        assertEquals("com.google.android.youtube", s.topApps[1].packageName)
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