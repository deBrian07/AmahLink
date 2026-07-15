package com.amahlink.tablet.sync

import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.local.ProcessedCommandEntity
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.playback.PlaybackController
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CommandRepository @Inject constructor(
    private val preferences: Preferences,
    private val dao: AmahLinkDao,
    private val syncRepository: SyncRepository,
    private val heartbeatRepository: HeartbeatRepository,
    private val playback: PlaybackController,
    private val diagnostics: Diagnostics
) {
    suspend fun poll(
        onIncomingCall: suspend (String) -> Unit = {},
        onEndCall: suspend (String?) -> Unit = {}
    ) {
        val settings = preferences.current()
        val token = settings.deviceToken ?: return
        val api = ApiFactory.create(settings.serverUrl)
        val auth = "Bearer $token"
        val commands = api.commands(auth).data?.commands.orEmpty()
        for (command in commands) {
            if (dao.processedCommand(command.id) != null) continue
            api.ackCommand(auth, command.id)
            try {
                api.startCommand(auth, command.id)
                when (command.type) {
                    "SYNC_NOW", "REFRESH_STATUS" -> syncRepository.syncNow()
                    "PLAY_MEDIA_NOW" -> (command.payloadJson["mediaAssetId"] as? String)?.let { playback.playMediaAsset(it) }
                    "PAUSE" -> playback.pause()
                    "RESUME" -> playback.resume()
                    "STOP" -> playback.stop()
                    "START_CALL" -> (command.payloadJson["callId"] as? String)?.let { onIncomingCall(it) }
                    "END_CALL" -> onEndCall(command.payloadJson["callId"] as? String)
                    "SET_NIGHT_MODE_OVERRIDE" -> {
                        val enabled = command.payloadJson["enabled"] as? Boolean
                            ?: error("Night-mode override command requires enabled")
                        preferences.setNightModeOverride(enabled)
                        heartbeatRepository.send()
                    }
                    "SET_NIGHT_MODE_SCHEDULE" -> {
                        val startMinutes = (command.payloadJson["startMinutes"] as? Number)?.toInt()
                            ?: error("Night-mode schedule requires startMinutes")
                        val endMinutes = (command.payloadJson["endMinutes"] as? Number)?.toInt()
                            ?: error("Night-mode schedule requires endMinutes")
                        preferences.setNightModeSchedule(startMinutes, endMinutes)
                        heartbeatRepository.send()
                    }
                }
                api.completeCommand(auth, command.id)
                dao.markCommand(ProcessedCommandEntity(command.id, System.currentTimeMillis(), "COMPLETED"))
                diagnostics.log("command_completed", command.type)
            } catch (error: Throwable) {
                api.failCommand(auth, command.id, mapOf("failureReason" to (error.message ?: "Command failed")))
                dao.markCommand(ProcessedCommandEntity(command.id, System.currentTimeMillis(), "FAILED"))
                diagnostics.log("command_failed", "${command.type}: ${error.message}")
            }
        }
    }
}
