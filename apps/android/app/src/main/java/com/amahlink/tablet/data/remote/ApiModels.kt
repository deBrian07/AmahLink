package com.amahlink.tablet.data.remote

data class ApiEnvelope<T>(val ok: Boolean, val data: T?, val error: ApiError?)
data class ApiError(val message: String)

data class StartPairingRequest(val deviceName: String, val location: String, val deviceType: String = "BEDSIDE_TABLET", val appVersion: String)
data class StartPairingResponse(
    val pairingId: String,
    val pairingCode: String,
    val deviceToken: String,
    val expiresAt: String,
    val expiresInMs: Long? = null
)

data class RefreshPairingRequest(val pairingId: String, val pairingCode: String, val deviceToken: String)

data class PairingStatusResponse(
    val paired: Boolean,
    val expired: Boolean,
    val deviceId: String? = null,
    val manifestRevision: Int? = null,
    val pairingId: String? = null,
    val pairingCode: String? = null,
    val deviceToken: String? = null,
    val expiresAt: String? = null,
    val expiresInMs: Long? = null
)

data class HeartbeatRequest(
    val deviceId: String,
    val timestamp: String,
    val batteryPercent: Int?,
    val isCharging: Boolean,
    val availableStorageBytes: Long?,
    val totalStorageBytes: Long?,
    val appVersion: String,
    val currentMediaId: String?,
    val playbackState: String,
    val currentVolume: Double,
    val screenBrightness: Double,
    val cameraAvailable: Boolean,
    val microphoneAvailable: Boolean,
    val lastSuccessfulSync: String?,
    val pendingDownloadCount: Int,
    val failedDownloadCount: Int,
    val presenceState: String,
    val nightModeActive: Boolean,
    val nightModeOverride: Boolean,
    val nightModeStartMinutes: Int,
    val nightModeEndMinutes: Int,
    val volumeScheduleEnabled: Boolean,
    val volumeScheduleStartMinutes: Int,
    val volumeScheduleEndMinutes: Int,
    val volumeScheduleLevel: Double,
    val volumeScheduleActive: Boolean,
    val timezone: String? = null
)

data class PresenceRequest(val presenceState: String)

data class SyncResponse(
    val upToDate: Boolean,
    val revision: Int,
    val downloads: List<DownloadItem>?,
    val deletedMediaVersionIds: List<String>?,
    val schedules: List<RemoteSchedule>?,
    val playlists: List<RemotePlaylist>?
)

data class RemotePlaylist(
    val id: String,
    val title: String,
    val shuffle: Boolean,
    val repeatMode: String,
    val items: List<RemotePlaylistItem>
)

data class RemotePlaylistItem(
    val id: String,
    val mediaAssetId: String,
    val position: Int
)

data class LocalPlaylistImport(
    val playlistId: String,
    val title: String,
    val shuffle: Boolean,
    val tracks: List<LocalImportTrack>
)

data class LocalImportTrack(
    val mediaAssetId: String,
    val mediaVersionId: String,
    val title: String,
    val fileName: String,
    val sizeBytes: Long,
    val sha256: String,
    val durationSeconds: Double?,
    val position: Int
)

data class DownloadItem(
    val mediaVersionId: String,
    val mediaAssetId: String,
    val title: String,
    val type: String,
    val downloadUrl: String,
    val sha256: String,
    val sizeBytes: Long,
    val mimeType: String,
    val versionNumber: Int
)

data class RemoteSchedule(
    val id: String,
    val title: String,
    val mediaAssetId: String?,
    val playlistId: String?,
    val scheduleType: String,
    val localTime: String?,
    val timezone: String,
    val daysOfWeek: List<Int>,
    val startDate: String?,
    val endDate: String?,
    val oneTimeAt: String?,
    val enabled: Boolean,
    val volume: Double,
    val repeatCount: Int,
    val latePlaybackMinutes: Int,
    val priority: Int
)

data class MediaStatusRequest(
    val mediaVersionId: String,
    val status: String,
    val downloadProgress: Double,
    val localReady: Boolean,
    val failureReason: String?
)

data class CommandDto(val id: String, val type: String, val payloadJson: Map<String, Any?>, val status: String)
data class CommandsResponse(val commands: List<CommandDto>)

data class CallJoinResponse(val url: String, val token: String, val provider: String)
