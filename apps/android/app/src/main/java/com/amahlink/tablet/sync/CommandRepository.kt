package com.amahlink.tablet.sync

import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.local.ProcessedCommandEntity
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.playback.PlaybackController
import com.amahlink.tablet.admin.SystemControls
import com.amahlink.tablet.admin.VolumeScheduleController
import com.amahlink.tablet.domain.PresencePolicy
import android.content.Context
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CommandRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val preferences: Preferences,
    private val dao: AmahLinkDao,
    private val syncRepository: SyncRepository,
    private val heartbeatRepository: HeartbeatRepository,
    private val playback: PlaybackController,
    private val diagnostics: Diagnostics,
    private val volumeScheduleController: VolumeScheduleController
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
                    "PLAY_MEDIA_NOW" -> {
                        requireInBed()
                        (command.payloadJson["mediaAssetId"] as? String)?.let { playback.playMediaAsset(it) }
                    }
                    "PLAY_PLAYLIST_NOW" -> {
                        requireInBed()
                        val playlistId = command.payloadJson["playlistId"] as? String
                            ?: error("Playlist command requires playlistId")
                        playback.playPlaylist(playlistId, command.payloadJson["shuffle"] as? Boolean)
                    }
                    "PAUSE" -> playback.pause()
                    "RESUME" -> playback.resume()
                    "STOP" -> playback.stop()
                    "SET_VOLUME" -> {
                        val volume = (command.payloadJson["volume"] as? Number)?.toDouble()
                            ?: error("Volume command requires volume")
                        SystemControls.setVolume(context, volume)
                        heartbeatRepository.send()
                    }
                    "SET_BRIGHTNESS" -> {
                        val brightness = (command.payloadJson["brightness"] as? Number)?.toDouble()
                            ?: error("Brightness command requires brightness")
                        SystemControls.setBrightness(context, brightness)
                        heartbeatRepository.send()
                    }
                    "SET_VOLUME_SCHEDULE" -> {
                        val enabled = command.payloadJson["enabled"] as? Boolean
                            ?: error("Volume schedule requires enabled")
                        val startMinutes = (command.payloadJson["startMinutes"] as? Number)?.toInt()
                            ?: error("Volume schedule requires startMinutes")
                        val endMinutes = (command.payloadJson["endMinutes"] as? Number)?.toInt()
                            ?: error("Volume schedule requires endMinutes")
                        val volume = (command.payloadJson["volume"] as? Number)?.toDouble()
                            ?: error("Volume schedule requires volume")
                        volumeScheduleController.configure(enabled, startMinutes, endMinutes, volume)
                        heartbeatRepository.send()
                    }
                    "SET_PRESENCE" -> {
                        val state = command.payloadJson["presenceState"] as? String
                            ?: error("Presence command requires presenceState")
                        require(state == "IN_BED" || state == "AWAY") { "Invalid presence state" }
                        preferences.setPresenceState(state)
                        if (state == "AWAY") {
                            playback.stop()
                            onEndCall(null)
                        }
                        heartbeatRepository.sendPresence(state)
                        heartbeatRepository.send()
                    }
                    "START_CALL" -> {
                        requireInBed()
                        (command.payloadJson["callId"] as? String)?.let { onIncomingCall(it) }
                    }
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

    private suspend fun requireInBed() {
        check(PresencePolicy.allowsAudio(preferences.current().presenceState)) { "Grandma is away from bed" }
    }
}
