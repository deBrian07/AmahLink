package com.amahlink.tablet.domain

import com.amahlink.tablet.data.local.ScheduleEntity
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

object ScheduleCalculator {
    fun nextOccurrence(schedule: ScheduleEntity, now: Instant = Instant.now()): Instant? {
        if (!schedule.enabled) return null
        if (schedule.scheduleType == "ONE_TIME") return schedule.oneTimeAt?.let { Instant.parse(it) }?.takeIf { it >= now }
        val zone = ZoneId.of(schedule.timezone)
        val localTime = LocalTime.parse(schedule.localTime ?: return null)
        val days = schedule.daysOfWeekCsv.split(",").filter { it.isNotBlank() }.map { it.toInt() }.toSet()
        val start = now.atZone(zone)
        for (offset in 0..14) {
            val date = start.toLocalDate().plusDays(offset.toLong())
            if (!inDateRange(schedule, date)) continue
            val weekday = date.dayOfWeek.toSundayZero()
            if (schedule.scheduleType == "WEEKLY" && days.isNotEmpty() && weekday !in days) continue
            val candidate = ZonedDateTime.of(date, localTime, zone)
            if (candidate.toInstant() >= now) return candidate.toInstant()
        }
        return null
    }

    fun isTooLate(scheduledAt: Instant, now: Instant, lateMinutes: Int): Boolean {
        return now.isAfter(scheduledAt.plusSeconds(lateMinutes * 60L))
    }

    private fun inDateRange(schedule: ScheduleEntity, date: LocalDate): Boolean {
        val start = schedule.startDate?.let(LocalDate::parse)
        val end = schedule.endDate?.let(LocalDate::parse)
        if (start != null && date < start) return false
        if (end != null && date > end) return false
        return true
    }

    private fun DayOfWeek.toSundayZero(): Int = when (this) {
        DayOfWeek.SUNDAY -> 0
        DayOfWeek.MONDAY -> 1
        DayOfWeek.TUESDAY -> 2
        DayOfWeek.WEDNESDAY -> 3
        DayOfWeek.THURSDAY -> 4
        DayOfWeek.FRIDAY -> 5
        DayOfWeek.SATURDAY -> 6
    }
}
