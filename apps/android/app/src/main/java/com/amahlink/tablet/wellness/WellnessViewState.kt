package com.amahlink.tablet.wellness

import com.amahlink.tablet.ui.WellnessReading
import com.amahlink.tablet.ui.WellnessSleep
import com.amahlink.tablet.ui.WellnessSnapshot
import com.amahlink.tablet.ui.WellnessStage
import java.time.Instant

enum class WellnessAction(val label: String) {
    HEALTH_CONNECT("Get Health Connect"),
    PERMISSIONS("Allow health sharing"),
    GOOGLE_HEALTH("Open Google Health"),
    REFRESH("Refresh")
}

data class WellnessViewState(
    val snapshot: WellnessSnapshot? = null,
    val status: String = "Checking health sharing…",
    val action: WellnessAction? = null
)

internal fun WellnessUpload.toViewSnapshot() = WellnessSnapshot(
    heartRate = heartRate.map { WellnessReading(Instant.parse(it.at).toEpochMilli(), it.bpm) },
    sleep = sleep.map { period ->
        WellnessSleep(
            Instant.parse(period.start).toEpochMilli(),
            Instant.parse(period.end).toEpochMilli(),
            period.stages.map { WellnessStage(Instant.parse(it.start).toEpochMilli(), Instant.parse(it.end).toEpochMilli(), it.stage) }
        )
    },
    steps = steps,
    syncedAt = Instant.parse(collectedAt).toEpochMilli()
)
