package com.amahlink.tablet.sync

import android.os.SystemClock
import com.amahlink.tablet.BuildConfig
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.remote.AmahLinkApi
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.data.remote.PairingStatusResponse
import com.amahlink.tablet.data.remote.RefreshPairingRequest
import com.amahlink.tablet.data.remote.StartPairingRequest
import retrofit2.HttpException
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton

data class TabletPairingCode(val value: String, val validUntilElapsedMs: Long)

@Singleton
class PairingRepository @Inject constructor(
    private val preferences: Preferences,
    private val diagnostics: Diagnostics
) {
    suspend fun syncPairing(refreshRequested: Boolean, onRefreshing: () -> Unit): TabletPairingCode? {
        val settings = preferences.current()
        if (settings.paired) return null
        val api = ApiFactory.create(settings.serverUrl)
        val pairingId = settings.pairingId
        val pairingCode = settings.pairingCode
        val deviceToken = settings.pendingDeviceToken
        if (pairingId.isNullOrBlank() || pairingCode.isNullOrBlank() || deviceToken.isNullOrBlank()) {
            return startPairing(api)
        }

        val requestedAt = SystemClock.elapsedRealtime()
        val status = try {
            val response = api.pairingStatus(pairingId, pairingCode)
            response.data ?: error(response.error?.message ?: "Pairing status unavailable")
        } catch (error: HttpException) {
            if (error.code() != 404) throw error
            // The server may have rotated the code before the previous response reached us.
            null
        }
        if (status?.paired == true) {
            completePairing(status)
            return null
        }
        if (status != null && !status.expired && !refreshRequested) {
            val deadline = pairingDeadline(requestedAt, status.expiresInMs, status.expiresAt)
            val hasExpiry = status.expiresInMs != null || status.expiresAt != null
            if (!hasExpiry || deadline - SystemClock.elapsedRealtime() > 30_000) {
                return TabletPairingCode(pairingCode, deadline)
            }
        }
        onRefreshing()
        return refreshPairing(api, RefreshPairingRequest(pairingId, pairingCode, deviceToken))
    }

    private suspend fun startPairing(api: AmahLinkApi): TabletPairingCode {
        val requestedAt = SystemClock.elapsedRealtime()
        val response = api.startPairing(StartPairingRequest("Grandma's Bedside Tablet", "Hospital bedside", appVersion = BuildConfig.VERSION_NAME))
        val data = response.data ?: error(response.error?.message ?: "Pairing failed")
        preferences.savePairingSession(data.pairingId, data.pairingCode, data.deviceToken)
        return TabletPairingCode(data.pairingCode, pairingDeadline(requestedAt, data.expiresInMs, data.expiresAt))
    }

    private suspend fun refreshPairing(api: AmahLinkApi, session: RefreshPairingRequest): TabletPairingCode? {
        val requestedAt = SystemClock.elapsedRealtime()
        val response = try {
            api.refreshPairing(session)
        } catch (error: HttpException) {
            if (error.code() != 404) throw error
            return startPairing(api)
        }
        val data = response.data ?: error(response.error?.message ?: "Pairing refresh failed")
        if (data.paired) {
            completePairing(data)
            return null
        }
        val pairingCode = requireNotNull(data.pairingCode)
        preferences.savePairingSession(requireNotNull(data.pairingId), pairingCode, requireNotNull(data.deviceToken))
        return TabletPairingCode(pairingCode, pairingDeadline(requestedAt, data.expiresInMs, data.expiresAt))
    }

    private suspend fun completePairing(status: PairingStatusResponse) {
        val deviceId = requireNotNull(status.deviceId)
        preferences.savePairedDevice(deviceId, status.manifestRevision ?: 1)
        diagnostics.log("paired", deviceId)
    }

    private fun pairingDeadline(requestedAt: Long, expiresInMs: Long?, expiresAt: String?): Long {
        if (expiresInMs != null) return requestedAt + expiresInMs
        if (expiresAt != null) {
            return SystemClock.elapsedRealtime() + (Instant.parse(expiresAt).toEpochMilli() - System.currentTimeMillis())
        }
        // Older servers only report whether the code is still valid.
        return requestedAt + 10_000
    }
}
