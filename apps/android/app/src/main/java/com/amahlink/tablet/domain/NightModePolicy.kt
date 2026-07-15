package com.amahlink.tablet.domain

import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

object NightModePolicy {
    val zone: ZoneId = ZoneId.of("Asia/Taipei")
    const val defaultStartMinutes: Int = 20 * 60
    const val defaultEndMinutes: Int = 8 * 60 + 45

    fun isQuietHours(
        instant: Instant = Instant.now(),
        startMinutes: Int = defaultStartMinutes,
        endMinutes: Int = defaultEndMinutes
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
        endMinutes: Int = defaultEndMinutes
    ): Instant {
        val now = instant.atZone(zone)
        val date = now.toLocalDate()
        val startsAt = minutesToTime(startMinutes)
        val endsAt = minutesToTime(endMinutes)
        val candidates = listOf(
            ZonedDateTime.of(date, startsAt, zone),
            ZonedDateTime.of(date, endsAt, zone),
            ZonedDateTime.of(date.plusDays(1), startsAt, zone),
            ZonedDateTime.of(date.plusDays(1), endsAt, zone)
        )
        return candidates
            .map(ZonedDateTime::toInstant)
            .filter { it.isAfter(instant) }
            .minOrNull()
            ?: error("No future night-mode boundary found")
    }

    private fun minutesToTime(minutes: Int): LocalTime {
        require(minutes in 0..1439)
        return LocalTime.of(minutes / 60, minutes % 60)
    }
}
