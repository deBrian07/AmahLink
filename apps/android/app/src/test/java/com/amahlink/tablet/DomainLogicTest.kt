package com.amahlink.tablet

import com.amahlink.tablet.admin.SystemControls

import com.amahlink.tablet.data.local.ScheduleEntity
import com.amahlink.tablet.domain.LocalMediaVersion
import com.amahlink.tablet.domain.ManifestPlanner
import com.amahlink.tablet.domain.NightModePolicy
import com.amahlink.tablet.domain.DailyWindowPolicy
import com.amahlink.tablet.domain.PlaybackKind
import com.amahlink.tablet.domain.PlaybackPriority
import com.amahlink.tablet.domain.PresencePolicy
import com.amahlink.tablet.domain.RemoteMediaVersion
import com.amahlink.tablet.domain.RetryPolicy
import com.amahlink.tablet.domain.ScheduleCalculator
import com.amahlink.tablet.playback.playlistOrder
import com.amahlink.tablet.playback.NowPlayingInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId
import java.util.TimeZone
import kotlin.random.Random

class DomainLogicTest {
    private val taipei = ZoneId.of("Asia/Taipei")

    @Test
    fun onlyVideoPlaybackUsesTheFullScreenSurface() {
        assertTrue(NowPlayingInfo("Goodnight", "VIDEO").isVideo)
        assertFalse(NowPlayingInfo("Song", "MUSIC").isVideo)
        assertFalse(NowPlayingInfo("Message", "AUDIO").isVideo)
    }

    @Test
    fun audioIsAllowedOnlyWhenGrandmaIsInBed() {
        assertTrue(PresencePolicy.allowsAudio("IN_BED"))
        assertFalse(PresencePolicy.allowsAudio("AWAY"))
        assertFalse(PresencePolicy.allowsAudio("UNKNOWN"))
    }

    @Test
    fun playlistOrderPreservesOrderUnlessShuffleIsRequested() {
        val tracks = (1..20).toList()
        assertEquals(tracks, playlistOrder(tracks, false))
        val shuffled = playlistOrder(tracks, true, Random(7))
        assertEquals(tracks.toSet(), shuffled.toSet())
        assertEquals(tracks.size, shuffled.size)
        assertTrue(shuffled != tracks)
    }

    @Test
    fun normalizedSystemControlValuesMapToAndroidIndexes() {
        assertEquals(0, SystemControls.normalizedIndex(0.0, 15))
        assertEquals(8, SystemControls.normalizedIndex(0.5, 15))
        assertEquals(15, SystemControls.normalizedIndex(1.0, 15))
        assertEquals(15, SystemControls.normalizedIndex(2.0, 15))
    }

    @Test
    fun dailyVolumeWindowSupportsDaytimeAndOvernightRanges() {
        assertTrue(DailyWindowPolicy.isActive(Instant.parse("2026-07-15T02:00:00Z"), 9 * 60, 17 * 60, taipei))
        assertFalse(DailyWindowPolicy.isActive(Instant.parse("2026-07-15T10:00:00Z"), 9 * 60, 17 * 60, taipei))
        assertTrue(DailyWindowPolicy.isActive(Instant.parse("2026-07-15T15:00:00Z"), 20 * 60, 8 * 60, taipei))
    }
    @Test
    fun nightModeUsesTaipeiBoundaries() {
        assertTrue(NightModePolicy.isQuietHours(Instant.parse("2026-07-13T12:00:00Z"), zone = taipei)) // 20:00
        assertTrue(NightModePolicy.isQuietHours(Instant.parse("2026-07-14T00:44:59Z"), zone = taipei)) // 08:44:59
        assertFalse(NightModePolicy.isQuietHours(Instant.parse("2026-07-14T00:45:00Z"), zone = taipei)) // 08:45
        assertFalse(NightModePolicy.isQuietHours(Instant.parse("2026-07-14T11:59:59Z"), zone = taipei)) // 19:59:59
    }

    @Test
    fun nightModeSchedulesNextBoundary() {
        assertEquals(
            Instant.parse("2026-07-14T00:45:00Z"),
            NightModePolicy.nextBoundary(Instant.parse("2026-07-13T22:00:00Z"), zone = taipei)
        )
    }

    @Test
    fun nightModeSupportsDashboardSchedule() {
        assertTrue(NightModePolicy.isQuietHours(Instant.parse("2026-07-14T02:30:00Z"), 10 * 60, 11 * 60, taipei))
        assertFalse(NightModePolicy.isQuietHours(Instant.parse("2026-07-14T03:30:00Z"), 10 * 60, 11 * 60, taipei))
        assertTrue(NightModePolicy.isQuietHours(Instant.parse("2026-07-13T15:00:00Z"), 22 * 60, 7 * 60, taipei))
    }

    @Test
    fun dailyPoliciesObserveSystemTimeZoneChanges() {
        val original = TimeZone.getDefault()
        val instant = Instant.parse("2026-07-13T12:00:00Z")
        try {
            TimeZone.setDefault(TimeZone.getTimeZone(taipei))
            assertTrue(NightModePolicy.isQuietHours(instant))
            assertFalse(DailyWindowPolicy.isActive(instant, 4 * 60, 8 * 60))

            TimeZone.setDefault(TimeZone.getTimeZone("America/Los_Angeles"))
            assertTrue(NightModePolicy.isQuietHours(instant))
            assertTrue(DailyWindowPolicy.isActive(instant, 4 * 60, 8 * 60))
            assertEquals(Instant.parse("2026-07-13T15:45:00Z"), NightModePolicy.nextBoundary(instant))
        } finally {
            TimeZone.setDefault(original)
        }
    }

    @Test
    fun nightModeChangesAtDaylightSavingClockJumps() {
        val pacific = ZoneId.of("America/Los_Angeles")
        assertEquals(
            Instant.parse("2026-03-08T10:00:00Z"),
            NightModePolicy.nextBoundary(Instant.parse("2026-03-08T09:55:00Z"), 150, 270, pacific)
        )
        assertEquals(
            Instant.parse("2026-11-01T09:00:00Z"),
            NightModePolicy.nextBoundary(Instant.parse("2026-11-01T08:45:00Z"), 90, 150, pacific)
        )
    }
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
