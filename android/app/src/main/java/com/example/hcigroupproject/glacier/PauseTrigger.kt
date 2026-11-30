package com.example.hcigroupproject.glacier

internal enum class PauseTrigger {
    NONE,
    FOCUS,
    LIMIT,
    BOTH
}

internal fun evaluatePauseTrigger(
    focusActive: Boolean,
    focusPauseEnabled: Boolean,
    limitExceeded: Boolean,
    whitelisted: Boolean
): PauseTrigger {
    if (whitelisted) return PauseTrigger.NONE
    val focus = focusActive && focusPauseEnabled
    if (focus && limitExceeded) return PauseTrigger.BOTH
    if (focus) return PauseTrigger.FOCUS
    if (limitExceeded) return PauseTrigger.LIMIT
    return PauseTrigger.NONE
}
