package com.amahlink.tablet.domain

import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

object NightModePolicy {
    val zone: ZoneId = ZoneId.of("Asia/Taipei")
    val startsAt: LocalTime = LocalTime.of(20, 0)
    val endsAt: LocalTime = LocalTime.of(8, 45)

    fun isQuietHours(instant: Instant = Instant.now()): Boolean {
        val time = instant.atZone(zone).toLocalTime()
        return !time.isBefore(startsAt) || time.isBefore(endsAt)
    }

    fun nextBoundary(instant: Instant = Instant.now()): Instant {
        val now = instant.atZone(zone)
        val date = now.toLocalDate()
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
}
