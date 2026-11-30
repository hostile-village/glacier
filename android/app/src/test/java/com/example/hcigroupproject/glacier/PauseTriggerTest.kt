package com.example.hcigroupproject.glacier

import org.junit.Assert.assertEquals
import org.junit.Test

class PauseTriggerTest {

    @Test
    fun `focus-only and limit-only trigger one pause decision`() {
        assertEquals(
            PauseTrigger.FOCUS,
            evaluatePauseTrigger(true, true, false, false, false)
        )
        assertEquals(
            PauseTrigger.LIMIT,
            evaluatePauseTrigger(false, false, false, true, false)
        )
    }

    @Test
    fun `both conditions still produce one combined pause decision`() {
        assertEquals(
            PauseTrigger.BOTH,
            evaluatePauseTrigger(true, true, false, true, false)
        )
    }

    @Test
    fun `block all preference pauses every non-whitelisted app only during focus`() {
        assertEquals(
            PauseTrigger.FOCUS,
            evaluatePauseTrigger(true, false, true, false, false)
        )
        assertEquals(
            PauseTrigger.NONE,
            evaluatePauseTrigger(false, false, true, false, false)
        )
        assertEquals(
            PauseTrigger.LIMIT,
            evaluatePauseTrigger(false, false, true, true, false)
        )
        assertEquals(
            PauseTrigger.NONE,
            evaluatePauseTrigger(true, false, true, false, true)
        )
    }

    @Test
    fun `neither condition or whitelist produces no pause decision`() {
        assertEquals(
            PauseTrigger.NONE,
            evaluatePauseTrigger(false, true, false, false, false)
        )
        assertEquals(
            PauseTrigger.NONE,
            evaluatePauseTrigger(true, true, true, true, true)
        )
    }
}
