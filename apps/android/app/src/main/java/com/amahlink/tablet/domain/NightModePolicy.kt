package com.amahlink.tablet.domain

import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId

object NightModePolicy {
    const val defaultStartMinutes: Int = 20 * 60
    const val defaultEndMinutes: Int = 8 * 60 + 45

    fun isQuietHours(
        instant: Instant = Instant.now(),
        startMinutes: Int = defaultStartMinutes,
        endMinutes: Int = defaultEndMinutes,
        zone: ZoneId = ZoneId.systemDefault()
    ): Boolean {
        val time = instant.atZone(zone).toLocalTime()
        val startsAt = minutesToTime(startMinutes)
        val endsAt = minutesToTime(endMinutes)
        return if (startsAt < endsAt) {
            !time.isBefore(startsAt) && time.isBefore(endsAt)
        } else {
            !time.isBefore(startsAt) || time.isBefore(endsAt)
        }
    }

    fun nextBoundary(
        instant: Instant = Instant.now(),
        startMinutes: Int = defaultStartMinutes,
        endMinutes: Int = defaultEndMinutes,
        zone: ZoneId = ZoneId.systemDefault()
    ): Instant {
        val date = instant.atZone(zone).toLocalDate()
        val rules = zone.rules
        val boundaryTimes = listOf(minutesToTime(startMinutes), minutesToTime(endMinutes))
        val candidates = (0L..2L).flatMap { daysAhead ->
            boundaryTimes.flatMap { localTime ->
                val boundary = date.plusDays(daysAhead).atTime(localTime)
                rules.getValidOffsets(boundary).map(boundary::toInstant)
            }
        }
        // An offset change can jump over a boundary or move the clock back across it.
        val clockChange = rules.nextTransition(instant)?.instant?.takeIf { transition ->
            isQuietHours(transition.minusNanos(1), startMinutes, endMinutes, zone) !=
                isQuietHours(transition, startMinutes, endMinutes, zone)
        }
        return (candidates + listOfNotNull(clockChange))
            .filter { it.isAfter(instant) }
            .minOrNull()
            ?: error("No future night-mode boundary found")
    }

    private fun minutesToTime(minutes: Int): LocalTime {
        require(minutes in 0..1439)
        return LocalTime.of(minutes / 60, minutes % 60)
    }
}
