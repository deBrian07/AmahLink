package com.amahlink.tablet.sync

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.StatFs
import com.amahlink.tablet.BuildConfig
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.data.remote.HeartbeatRequest
import com.amahlink.tablet.data.remote.PresenceRequest
import com.amahlink.tablet.domain.NightModePolicy
import com.amahlink.tablet.admin.SystemControls
import dagger.hilt.android.qualifiers.ApplicationContext
import java.time.Instant
import java.time.ZoneId
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class HeartbeatRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val preferences: Preferences,
    private val dao: AmahLinkDao
) {
    suspend fun sendPresence(state: String) {
        require(state == "IN_BED" || state == "AWAY") { "Invalid presence state" }
        val settings = preferences.current()
        val token = settings.deviceToken ?: return
        ApiFactory.create(settings.serverUrl).presence("Bearer $token", PresenceRequest(state))
    }

    suspend fun send(playbackState: String = "IDLE", currentMediaId: String? = null) {
        val settings = preferences.current()
        val token = settings.deviceToken ?: return
        val deviceId = settings.deviceId ?: return
        val battery = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)?.takeIf { it >= 0 }
        val chargingStatus = battery?.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val isCharging = chargingStatus == BatteryManager.BATTERY_STATUS_CHARGING || chargingStatus == BatteryManager.BATTERY_STATUS_FULL
        val stat = StatFs(context.filesDir.absolutePath)
        val media = dao.allMedia()
        val now = Instant.now()
        val zone = ZoneId.systemDefault()
        val request = HeartbeatRequest(
            deviceId = deviceId,
            timestamp = now.toString(),
            batteryPercent = level,
            isCharging = isCharging,
            availableStorageBytes = stat.availableBytes,
            totalStorageBytes = stat.totalBytes,
            appVersion = BuildConfig.VERSION_NAME,
            currentMediaId = currentMediaId,
            playbackState = playbackState,
            currentVolume = SystemControls.currentVolume(context),
            screenBrightness = SystemControls.currentBrightness(context),
            cameraAvailable = context.packageManager.hasSystemFeature("android.hardware.camera.any"),
            microphoneAvailable = context.packageManager.hasSystemFeature("android.hardware.microphone"),
            lastSuccessfulSync = null,
            pendingDownloadCount = media.count { it.downloadState in listOf("PENDING", "DOWNLOADING", "VERIFYING") },
            failedDownloadCount = media.count { it.downloadState == "FAILED" },
            presenceState = settings.presenceState,
            nightModeActive = NightModePolicy.isQuietHours(
                instant = now,
                startMinutes = settings.nightModeStartMinutes,
                endMinutes = settings.nightModeEndMinutes,
                zone = zone
            ) && !settings.nightModeOverride,
            nightModeOverride = settings.nightModeOverride,
            nightModeStartMinutes = settings.nightModeStartMinutes,
            nightModeEndMinutes = settings.nightModeEndMinutes,
            volumeScheduleEnabled = settings.volumeScheduleEnabled,
            volumeScheduleStartMinutes = settings.volumeScheduleStartMinutes,
            volumeScheduleEndMinutes = settings.volumeScheduleEndMinutes,
            volumeScheduleLevel = settings.volumeScheduleLevel,
            volumeScheduleActive = settings.volumeScheduleActive,
            timezone = zone.id
        )
        ApiFactory.create(settings.serverUrl).heartbeat("Bearer $token", request)
    }
}
