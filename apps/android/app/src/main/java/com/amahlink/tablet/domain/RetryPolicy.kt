package com.amahlink.tablet.domain

import kotlin.math.min
import kotlin.math.pow

object RetryPolicy {
    fun delayMillis(attempt: Int, baseMillis: Long = 1_000, maxMillis: Long = 15 * 60 * 1_000): Long {
        val exponent = 2.0.pow(attempt.coerceAtLeast(0).toDouble()).toLong()
        return min(baseMillis * exponent, maxMillis)
    }
}
