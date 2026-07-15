package com.amahlink.tablet.domain

import java.time.Instant
import java.time.ZoneId

object DailyWindowPolicy {
    private val zone = ZoneId.of("Asia/Taipei")

    fun isActive(instant: Instant = Instant.now(), startMinutes: Int, endMinutes: Int): Boolean {
        require(startMinutes in 0..1439 && endMinutes in 0..1439 && startMinutes != endMinutes)
        val current = instant.atZone(zone).hour * 60 + instant.atZone(zone).minute
        return if (startMinutes < endMinutes) {
            current in startMinutes until endMinutes
        } else {
            current >= startMinutes || current < endMinutes
        }
    }
}
