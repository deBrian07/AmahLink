package com.amahlink.tablet.domain

import java.time.Instant
import java.time.ZoneId

object DailyWindowPolicy {
    fun isActive(
        instant: Instant = Instant.now(),
        startMinutes: Int,
        endMinutes: Int,
        zone: ZoneId = ZoneId.systemDefault()
    ): Boolean {
        require(startMinutes in 0..1439 && endMinutes in 0..1439 && startMinutes != endMinutes)
        val time = instant.atZone(zone).toLocalTime()
        val current = time.hour * 60 + time.minute
        return if (startMinutes < endMinutes) {
            current in startMinutes until endMinutes
        } else {
            current >= startMinutes || current < endMinutes
        }
    }
}
