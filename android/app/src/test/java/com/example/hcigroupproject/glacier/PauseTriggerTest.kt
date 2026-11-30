package com.example.hcigroupproject.glacier

import org.junit.Assert.assertEquals
import org.junit.Test

class PauseTriggerTest {

    @Test
    fun `focus-only and limit-only trigger one pause decision`() {
        assertEquals(
            PauseTrigger.FOCUS,
            evaluatePauseTrigger(true, true, false, false)
        )
        assertEquals(
            PauseTrigger.LIMIT,
            evaluatePauseTrigger(false, false, true, false)
        )
    }

    @Test
    fun `both conditions still produce one combined pause decision`() {
        assertEquals(
            PauseTrigger.BOTH,
            evaluatePauseTrigger(true, true, true, false)
        )
    }

    @Test
    fun `neither condition or whitelist produces no pause decision`() {
        assertEquals(
            PauseTrigger.NONE,
            evaluatePauseTrigger(false, true, false, false)
        )
        assertEquals(
            PauseTrigger.NONE,
            evaluatePauseTrigger(true, true, true, true)
        )
    }
}
