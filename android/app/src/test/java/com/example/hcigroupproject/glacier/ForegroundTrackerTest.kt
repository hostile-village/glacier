package com.example.hcigroupproject.glacier

import com.example.hcigroupproject.glacier.ForegroundTracker.Event
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ForegroundTrackerTest {

    private val instagram = "com.instagram.android"
    private val youtube = "com.google.android.youtube"
    private val launcher = "com.google.android.apps.nexuslauncher"

    private fun events(vararg pairs: Pair<Int, String?>) =
        pairs.map { Event(it.first, it.second) }

    private fun resumed(pkg: String) = ForegroundTracker.EVENT_ACTIVITY_RESUMED to pkg
    private fun paused(pkg: String) = ForegroundTracker.EVENT_ACTIVITY_PAUSED to pkg
    private fun stopped(pkg: String) = ForegroundTracker.EVENT_ACTIVITY_STOPPED to pkg
    private fun screenOff() = ForegroundTracker.EVENT_SCREEN_NON_INTERACTIVE to null
    private fun keyguardShown() = ForegroundTracker.EVENT_KEYGUARD_SHOWN to null
    private fun deviceShutdown() = ForegroundTracker.EVENT_DEVICE_SHUTDOWN to null

    // --- Carry-forward ---

    @Test
    fun `carries the last known foreground when the window has no events`() {
        assertEquals(instagram, ForegroundTracker.foregroundAfter(emptyList(), instagram))
    }

    @Test
    fun `starts null when nothing was ever foreground`() {
        assertNull(ForegroundTracker.foregroundAfter(emptyList(), null))
    }

    // --- Open events ---

    @Test
    fun `a resume event makes its package foreground`() {
        assertEquals(
            instagram,
            ForegroundTracker.foregroundAfter(events(resumed(instagram)), null)
        )
    }

    // --- Close events ---

    @Test
    fun `activity stopped clears the current foreground`() {
        assertNull(ForegroundTracker.foregroundAfter(events(stopped(instagram)), instagram))
    }

    @Test
    fun `activity paused clears the current foreground`() {
        assertNull(ForegroundTracker.foregroundAfter(events(paused(instagram)), instagram))
    }

    @Test
    fun `a close event for an unrelated package leaves the foreground alone`() {
        assertEquals(
            instagram,
            ForegroundTracker.foregroundAfter(events(stopped(youtube)), instagram)
        )
    }

    @Test
    fun `screen off clears the foreground regardless of package`() {
        assertNull(ForegroundTracker.foregroundAfter(events(screenOff()), instagram))
    }

    @Test
    fun `keyguard shown clears the foreground regardless of package`() {
        assertNull(ForegroundTracker.foregroundAfter(events(keyguardShown()), instagram))
    }

    @Test
    fun `device shutdown clears the foreground regardless of package`() {
        assertNull(ForegroundTracker.foregroundAfter(events(deviceShutdown()), instagram))
    }

    @Test
    fun `a close event that arrives when no foreground is set stays null`() {
        assertNull(ForegroundTracker.foregroundAfter(events(stopped(instagram)), null))
    }

    // --- Sequences (realistic windows) ---

    @Test
    fun `transient pause then resume ends foreground again (rotation)`() {
        val sequence = events(paused(instagram), resumed(instagram))
        assertEquals(instagram, ForegroundTracker.foregroundAfter(sequence, instagram))
    }

    @Test
    fun `leaving an app then opening the launcher ends at the launcher`() {
        val sequence = events(stopped(instagram), resumed(launcher))
        assertEquals(launcher, ForegroundTracker.foregroundAfter(sequence, instagram))
    }

    @Test
    fun `a crashed app emits no close event and the next opener wins`() {
        val sequence = events(resumed(youtube))
        assertEquals(youtube, ForegroundTracker.foregroundAfter(sequence, instagram))
    }

    @Test
    fun `unrelated event types say nothing about the foreground`() {
        val weird = listOf(Event(999, null), Event(5, "com.foo")) // unknown + CONFIGURATION_CHANGE
        assertEquals(instagram, ForegroundTracker.foregroundAfter(weird, instagram))
    }
}