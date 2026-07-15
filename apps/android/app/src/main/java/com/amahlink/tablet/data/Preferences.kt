package com.amahlink.tablet.data

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.doublePreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.amahlink.tablet.BuildConfig
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore("amahlink")

data class AppSettings(
    val serverUrl: String,
    val deviceId: String?,
    val deviceToken: String?,
    val manifestRevision: Int,
    val keepScreenAwake: Boolean,
    val adminPin: String,
    val pairingId: String?,
    val pairingCode: String?,
    val pendingDeviceToken: String?,
    val presenceState: String,
    val nightModeOverride: Boolean,
    val nightModeStartMinutes: Int,
    val nightModeEndMinutes: Int,
    val volumeScheduleEnabled: Boolean,
    val volumeScheduleStartMinutes: Int,
    val volumeScheduleEndMinutes: Int,
    val volumeScheduleLevel: Double,
    val volumeScheduleActive: Boolean,
    val volumeSchedulePreviousLevel: Double
) {
    val paired: Boolean get() = !deviceId.isNullOrBlank() && !deviceToken.isNullOrBlank()
}

class Preferences(private val context: Context) {
    private object Keys {
        val serverUrl = stringPreferencesKey("server_url")
        val deviceId = stringPreferencesKey("device_id")
        val deviceToken = stringPreferencesKey("device_token")
        val manifestRevision = intPreferencesKey("manifest_revision")
        val keepScreenAwake = booleanPreferencesKey("keep_screen_awake")
        val adminPin = stringPreferencesKey("admin_pin")
        val pairingId = stringPreferencesKey("pairing_id")
        val pairingCode = stringPreferencesKey("pairing_code")
        val pendingDeviceToken = stringPreferencesKey("pending_device_token")
        val presenceState = stringPreferencesKey("presence_state")
        val nightModeOverride = booleanPreferencesKey("night_mode_override")
        val nightModeStartMinutes = intPreferencesKey("night_mode_start_minutes")
        val nightModeEndMinutes = intPreferencesKey("night_mode_end_minutes")
        val volumeScheduleEnabled = booleanPreferencesKey("volume_schedule_enabled")
        val volumeScheduleStartMinutes = intPreferencesKey("volume_schedule_start_minutes")
        val volumeScheduleEndMinutes = intPreferencesKey("volume_schedule_end_minutes")
        val volumeScheduleLevel = doublePreferencesKey("volume_schedule_level")
        val volumeScheduleActive = booleanPreferencesKey("volume_schedule_active")
        val volumeSchedulePreviousLevel = doublePreferencesKey("volume_schedule_previous_level")
    }

    val settings: Flow<AppSettings> = context.dataStore.data.map { prefs ->
        AppSettings(
            serverUrl = prefs[Keys.serverUrl] ?: BuildConfig.DEFAULT_SERVER_URL,
            deviceId = prefs[Keys.deviceId],
            deviceToken = prefs[Keys.deviceToken],
            manifestRevision = prefs[Keys.manifestRevision] ?: 0,
            keepScreenAwake = prefs[Keys.keepScreenAwake] ?: true,
            adminPin = prefs[Keys.adminPin] ?: "2468",
            pairingId = prefs[Keys.pairingId],
            pairingCode = prefs[Keys.pairingCode],
            pendingDeviceToken = prefs[Keys.pendingDeviceToken],
            presenceState = prefs[Keys.presenceState] ?: "UNKNOWN",
            nightModeOverride = prefs[Keys.nightModeOverride] ?: false,
            nightModeStartMinutes = prefs[Keys.nightModeStartMinutes] ?: 20 * 60,
            nightModeEndMinutes = prefs[Keys.nightModeEndMinutes] ?: 8 * 60 + 45,
            volumeScheduleEnabled = prefs[Keys.volumeScheduleEnabled] ?: false,
            volumeScheduleStartMinutes = prefs[Keys.volumeScheduleStartMinutes] ?: 8 * 60 + 45,
            volumeScheduleEndMinutes = prefs[Keys.volumeScheduleEndMinutes] ?: 20 * 60,
            volumeScheduleLevel = prefs[Keys.volumeScheduleLevel] ?: 0.8,
            volumeScheduleActive = prefs[Keys.volumeScheduleActive] ?: false,
            volumeSchedulePreviousLevel = prefs[Keys.volumeSchedulePreviousLevel] ?: 0.8
        )
    }

    suspend fun current(): AppSettings = settings.first()

    suspend fun savePairingSession(pairingId: String, pairingCode: String, deviceToken: String) {
        context.dataStore.edit {
            it[Keys.pairingId] = pairingId
            it[Keys.pairingCode] = pairingCode
            it[Keys.pendingDeviceToken] = deviceToken
        }
    }

    suspend fun savePairedDevice(deviceId: String, manifestRevision: Int) {
        context.dataStore.edit {
            val pendingToken = it[Keys.pendingDeviceToken]
            if (!pendingToken.isNullOrBlank()) it[Keys.deviceToken] = pendingToken
            it[Keys.deviceId] = deviceId
            it[Keys.manifestRevision] = manifestRevision
            it.remove(Keys.pairingId)
            it.remove(Keys.pairingCode)
            it.remove(Keys.pendingDeviceToken)
        }
    }

    suspend fun saveManifestRevision(revision: Int) {
        context.dataStore.edit { it[Keys.manifestRevision] = revision }
    }

    suspend fun setServerUrl(url: String) {
        context.dataStore.edit { it[Keys.serverUrl] = url.trimEnd('/') }
    }

    suspend fun setPresenceState(state: String) {
        require(state in setOf("IN_BED", "AWAY"))
        context.dataStore.edit { it[Keys.presenceState] = state }
    }

    suspend fun setNightModeOverride(enabled: Boolean) {
        context.dataStore.edit { it[Keys.nightModeOverride] = enabled }
    }

    suspend fun setNightModeSchedule(startMinutes: Int, endMinutes: Int) {
        require(startMinutes in 0..1439 && endMinutes in 0..1439 && startMinutes != endMinutes)
        context.dataStore.edit {
            it[Keys.nightModeStartMinutes] = startMinutes
            it[Keys.nightModeEndMinutes] = endMinutes
        }
    }

    suspend fun setVolumeSchedule(enabled: Boolean, startMinutes: Int, endMinutes: Int, level: Double) {
        require(startMinutes in 0..1439 && endMinutes in 0..1439 && startMinutes != endMinutes)
        require(level in 0.0..1.0)
        context.dataStore.edit {
            it[Keys.volumeScheduleEnabled] = enabled
            it[Keys.volumeScheduleStartMinutes] = startMinutes
            it[Keys.volumeScheduleEndMinutes] = endMinutes
            it[Keys.volumeScheduleLevel] = level
        }
    }

    suspend fun setVolumeScheduleRuntime(active: Boolean, previousLevel: Double? = null) {
        context.dataStore.edit {
            it[Keys.volumeScheduleActive] = active
            if (previousLevel != null) it[Keys.volumeSchedulePreviousLevel] = previousLevel.coerceIn(0.0, 1.0)
        }
    }

    suspend fun unpair() {
        context.dataStore.edit {
            it.remove(Keys.deviceId)
            it.remove(Keys.deviceToken)
            it.remove(Keys.manifestRevision)
            it.remove(Keys.pairingId)
            it.remove(Keys.pairingCode)
            it.remove(Keys.pendingDeviceToken)
            it.remove(Keys.nightModeOverride)
            it.remove(Keys.volumeScheduleEnabled)
            it.remove(Keys.volumeScheduleActive)
            it.remove(Keys.volumeSchedulePreviousLevel)
        }
    }
}
