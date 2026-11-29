package com.example.hcigroupproject.glacier

/**
 * Pure event-replay kernel for foreground-app detection.
 *
 * No Android dependencies — plain JVM code so it runs under JUnit (same
 * pattern as [UsageSummarizer]). AppWatcherService queries
 * UsageStatsManager and feeds the raw events here; the kernel derives the
 * package that is foreground at the end of the event window.
 *
 * The event-type constants mirror `android.app.usage.UsageEvents.Event`
 * values (verified against the SDK reference docs); the ints are spelled out
 * so this object stays testable without the Android stub jar.
 */
internal object ForegroundTracker {

    // Values of android.app.usage.UsageEvents.Event (API level of the constant):
    const val EVENT_ACTIVITY_RESUMED = 1 // API 29; == deprecated MOVE_TO_FOREGROUND
    const val EVENT_ACTIVITY_PAUSED = 2 // API 29; == deprecated MOVE_TO_BACKGROUND
    const val EVENT_SCREEN_NON_INTERACTIVE = 16 // API 28
    const val EVENT_KEYGUARD_SHOWN = 17 // API 28
    const val EVENT_ACTIVITY_STOPPED = 23 // API 29
    const val EVENT_DEVICE_SHUTDOWN = 26 // API 29

    /** One usage event, decoded to (type, packageName) — no Android types. */
    data class Event(val eventType: Int, val packageName: String?)

    /**
     * Replays a chronological window of usage events and returns the package
     * foreground at the window's end, or null when nothing is (backgrounded,
     * screen off, keyguard shown, device shutdown).
     *
     * [carrying] is the last known foreground (or null at watcher start); a
     * quiet app emits no per-second events, so it carries forward when the
     * window holds no relevant events.
     *
     * Close-event rules (the safety half of the replay):
     *  - Device-level closes — screen off, keyguard shown, device shutdown —
     *    clear the foreground unconditionally (no package context; per the
     *    docs, DEVICE_SHUTDOWN means every open activity is stopped and no
     *    matching ACTIVITY_STOPPED will ever arrive for it).
     *  - Activity-level closes — ACTIVITY_PAUSED (== MOVE_TO_BACKGROUND) and
     *    ACTIVITY_STOPPED — clear the foreground only when they refer to the
     *    current foreground package. A stale or split-screen close from a
     *    different task must not knock out the app actually still on screen.
     */
    fun foregroundAfter(events: List<Event>, carrying: String?): String? {
        var current = carrying
        for (event in events) {
            when (event.eventType) {
                EVENT_ACTIVITY_RESUMED -> current = event.packageName
                EVENT_ACTIVITY_PAUSED, EVENT_ACTIVITY_STOPPED ->
                    if (event.packageName == null || event.packageName == current) current = null
                EVENT_SCREEN_NON_INTERACTIVE, EVENT_KEYGUARD_SHOWN, EVENT_DEVICE_SHUTDOWN ->
                    current = null
                // Every other type (CONFIGURATION_CHANGE, USER_INTERACTION,
                // FOREGROUND_SERVICE_*, DEVICE_STARTUP, ...) says nothing
                // about which package is foreground — ignore it.
            }
        }
        return current
    }
}