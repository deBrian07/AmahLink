package com.amahlink.tablet

import com.amahlink.tablet.data.local.ScheduleEntity
import com.amahlink.tablet.domain.LocalMediaVersion
import com.amahlink.tablet.domain.ManifestPlanner
import com.amahlink.tablet.domain.PlaybackKind
import com.amahlink.tablet.domain.PlaybackPriority
import com.amahlink.tablet.domain.RemoteMediaVersion
import com.amahlink.tablet.domain.RetryPolicy
import com.amahlink.tablet.domain.ScheduleCalculator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class DomainLogicTest {
    @Test
    fun manifestPlannerSkipsReadyMatchingFiles() {
        val remote = listOf(RemoteMediaVersion("v1", "abc", 10))
        val local = listOf(LocalMediaVersion("v1", "abc", 10, true))
        assertTrue(ManifestPlanner.downloadsNeeded(local, remote).isEmpty())
    }

    @Test
    fun manifestPlannerDownloadsMissingFiles() {
        val remote = listOf(RemoteMediaVersion("v1", "abc", 10))
        assertEquals(1, ManifestPlanner.downloadsNeeded(emptyList(), remote).size)
    }

    @Test
    fun playbackPriorityCallInterruptsVideo() {
        assertTrue(PlaybackPriority.shouldInterrupt(PlaybackKind.SCHEDULED_VIDEO, PlaybackKind.CALL))
    }

    @Test
    fun playbackPriorityMusicDoesNotInterruptCall() {
        assertFalse(PlaybackPriority.shouldInterrupt(PlaybackKind.CALL, PlaybackKind.MUSIC))
    }

    @Test
    fun retryBackoffCaps() {
        assertEquals(1_000, RetryPolicy.delayMillis(0))
        assertEquals(15 * 60 * 1_000, RetryPolicy.delayMillis(30))
    }

    @Test
    fun scheduleCalculatesTaipeiDailyTime() {
        val schedule = ScheduleEntity(
            id = "s1",
            title = "Goodnight",
            mediaAssetId = "m1",
            playlistId = null,
            scheduleType = "DAILY",
            localTime = "20:30",
            timezone = "Asia/Taipei",
            daysOfWeekCsv = "",
            startDate = null,
            endDate = null,
            oneTimeAt = null,
            enabled = true,
            volume = 0.8,
            repeatCount = 1,
            latePlaybackMinutes = 30,
            priority = 50
        )
        val next = ScheduleCalculator.nextOccurrence(schedule, Instant.parse("2026-07-09T00:00:00Z"))
        assertEquals("2026-07-09T12:30:00Z", next.toString())
    }
}
