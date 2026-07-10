package com.amahlink.tablet.sync

import com.amahlink.tablet.BuildConfig
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.data.remote.StartPairingRequest
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PairingRepository @Inject constructor(
    private val preferences: Preferences,
    private val diagnostics: Diagnostics
) {
    suspend fun ensurePairingSession(): String {
        val settings = preferences.current()
        if (!settings.pairingCode.isNullOrBlank() && !settings.pairingId.isNullOrBlank()) return settings.pairingCode
        val api = ApiFactory.create(settings.serverUrl)
        val response = api.startPairing(StartPairingRequest("Grandma's Bedside Tablet", "Hospital bedside", appVersion = BuildConfig.VERSION_NAME))
        val data = response.data ?: error(response.error?.message ?: "Pairing failed")
        preferences.savePairingSession(data.pairingId, data.pairingCode, data.deviceToken)
        diagnostics.log("pairing_started", "code=${data.pairingCode}")
        return data.pairingCode
    }

    suspend fun pollPairing(): Boolean {
        val settings = preferences.current()
        val pairingId = settings.pairingId ?: return false
        val pairingCode = settings.pairingCode ?: return false
        val response = ApiFactory.create(settings.serverUrl).pairingStatus(pairingId, pairingCode)
        val data = response.data ?: return false
        if (data.paired && !data.deviceId.isNullOrBlank()) {
            preferences.savePairedDevice(data.deviceId, data.manifestRevision ?: 1)
            diagnostics.log("paired", data.deviceId)
            return true
        }
        return false
    }
}
