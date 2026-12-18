package com.amahlink.tablet.wellness

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.amahlink.tablet.data.AppSettings
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.remote.ApiFactory
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlin.reflect.KClass

data class HeartRatePoint(val at: String, val bpm: Int)
data class SleepStage(val start: String, val end: String, val stage: String)
data class SleepPeriod(val start: String, val end: String, val stages: List<SleepStage>)
data class WellnessUpload(
    val collectedAt: String,
    val heartRate: List<HeartRatePoint>,
    val sleep: List<SleepPeriod>,
    val steps: Int?
) {
    val hasReadings: Boolean get() = heartRate.isNotEmpty() || sleep.isNotEmpty() || steps != null
}

class WellnessRepository(private val context: Context) {
    private val preferences = Preferences(context)
    val sdkStatus: Int get() = HealthConnectClient.getSdkStatus(context)

    data class Access(
        val requested: Set<String>,
        val granted: Set<String>,
        val backgroundSupported: Boolean
    ) {
        val hasReadAccess: Boolean get() = BASE_PERMISSIONS.any { it in granted }
        val backgroundGranted: Boolean get() = backgroundSupported && BACKGROUND_PERMISSION in granted
    }

    suspend fun access(): Access? {
        if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) return null
        val client = HealthConnectClient.getOrCreate(context)
        val backgroundSupported = client.features.getFeatureStatus(
            HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND
        ) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
        return Access(
            if (backgroundSupported) BASE_PERMISSIONS + BACKGROUND_PERMISSION else BASE_PERMISSIONS,
            client.permissionController.getGrantedPermissions(),
            backgroundSupported
        )
    }

    suspend fun read(access: Access): WellnessUpload {
        val client = HealthConnectClient.getOrCreate(context)
        val now = Instant.now().truncatedTo(ChronoUnit.MILLIS)
        val heartRate = if (HEART_RATE_PERMISSION in access.granted) {
            val start = now.minus(1, ChronoUnit.DAYS)
            // Preserve exact low, high and latest values in each minute without sending every sample.
            val samples = readRecords(client, HeartRateRecord::class, start, now)
                .asSequence()
                .flatMap { it.samples.asSequence() }
                .filter { it.time >= start && it.time <= now && it.beatsPerMinute in 1..300 }
                .groupBy { it.time.truncatedTo(ChronoUnit.MINUTES) }
            samples.values.flatMap { minute ->
                listOf(minute.minBy { it.beatsPerMinute }, minute.maxBy { it.beatsPerMinute }, minute.maxBy { it.time })
            }.distinctBy { it.time }.sortedBy { it.time }.takeLast(4_320).map {
                HeartRatePoint(it.time.toString(), it.beatsPerMinute.toInt())
            }
        } else emptyList()
        val sleep = if (SLEEP_PERMISSION in access.granted) {
            readRecords(client, SleepSessionRecord::class, now.minus(7, ChronoUnit.DAYS), now)
                .filter { it.endTime <= now }
                .distinctBy { it.startTime to it.endTime }.sortedByDescending { it.endTime }
                .take(32).map { sleep ->
                    SleepPeriod(sleep.startTime.toString(), sleep.endTime.toString(), sleep.stages
                        .filter { it.startTime >= sleep.startTime && it.endTime <= sleep.endTime }
                        .sortedBy { it.startTime }.take(1_000).map {
                            SleepStage(it.startTime.toString(), it.endTime.toString(), stageName(it.stage))
                        })
                }
        } else emptyList()
        val midnight = now.atZone(ZoneId.systemDefault()).toLocalDate().atStartOfDay(ZoneId.systemDefault()).toInstant()
        val steps = if (STEPS_PERMISSION in access.granted && midnight < now) {
            client.aggregate(AggregateRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(midnight, now),
                dataOriginFilter = FITBIT_ORIGIN
            ))[StepsRecord.COUNT_TOTAL]?.toInt()
        } else null
        return WellnessUpload(now.toString(), heartRate, sleep, steps)
    }

    suspend fun upload(settings: AppSettings, snapshot: WellnessUpload): Boolean {
        val current = preferences.current()
        if (current.deviceToken != settings.deviceToken || current.serverUrl != settings.serverUrl || !current.paired) {
            return false
        }
        if (!snapshot.hasReadings) return false
        val result = ApiFactory.create(current.serverUrl).uploadWellness("Bearer ${current.deviceToken}", snapshot)
        check(result.ok) { "The dashboard could not accept the health update." }
        return true
    }

    private suspend fun <T : Record> readRecords(
        client: HealthConnectClient,
        type: KClass<T>,
        start: Instant,
        end: Instant
    ): List<T> = buildList {
        var token: String? = null
        do {
            val page = client.readRecords(ReadRecordsRequest(
                recordType = type,
                timeRangeFilter = TimeRangeFilter.between(start, end),
                dataOriginFilter = FITBIT_ORIGIN,
                pageToken = token
            ))
            addAll(page.records)
            token = page.pageToken
        } while (token != null)
    }

    private fun stageName(stage: Int): String = when (stage) {
        SleepSessionRecord.STAGE_TYPE_AWAKE,
        SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED,
        SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "awake"
        SleepSessionRecord.STAGE_TYPE_REM -> "rem"
        SleepSessionRecord.STAGE_TYPE_LIGHT -> "light"
        SleepSessionRecord.STAGE_TYPE_DEEP -> "deep"
        SleepSessionRecord.STAGE_TYPE_SLEEPING -> "asleep"
        else -> "unknown"
    }

    companion object {
        const val FITBIT_PACKAGE = "com.fitbit.FitbitMobile"
        const val HEALTH_CONNECT_PACKAGE = "com.google.android.apps.healthdata"
        private val FITBIT_ORIGIN = setOf(DataOrigin(FITBIT_PACKAGE))
        private val HEART_RATE_PERMISSION = HealthPermission.getReadPermission(HeartRateRecord::class)
        private val SLEEP_PERMISSION = HealthPermission.getReadPermission(SleepSessionRecord::class)
        private val STEPS_PERMISSION = HealthPermission.getReadPermission(StepsRecord::class)
        private val BACKGROUND_PERMISSION = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
        private val BASE_PERMISSIONS = setOf(HEART_RATE_PERMISSION, SLEEP_PERMISSION, STEPS_PERMISSION)
    }
}
