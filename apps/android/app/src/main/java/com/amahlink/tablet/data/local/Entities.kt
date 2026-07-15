package com.amahlink.tablet.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "media")
data class MediaEntity(
    @PrimaryKey val mediaVersionId: String,
    val mediaAssetId: String,
    val title: String,
    val type: String,
    val localPath: String?,
    val checksum: String,
    val fileSize: Long,
    val mimeType: String,
    val versionNumber: Int,
    val downloadState: String,
    val downloadedAt: Long?,
    val lastVerifiedAt: Long?,
    val failureReason: String?
)

@Entity(tableName = "schedules")
data class ScheduleEntity(
    @PrimaryKey val id: String,
    val title: String,
    val mediaAssetId: String?,
    val playlistId: String?,
    val scheduleType: String,
    val localTime: String?,
    val timezone: String,
    val daysOfWeekCsv: String,
    val startDate: String?,
    val endDate: String?,
    val oneTimeAt: String?,
    val enabled: Boolean,
    val volume: Double,
    val repeatCount: Int,
    val latePlaybackMinutes: Int,
    val priority: Int
)

@Entity(tableName = "playlists")
data class PlaylistEntity(
    @PrimaryKey val id: String,
    val title: String,
    val shuffle: Boolean,
    val repeatMode: String
)

@Entity(
    tableName = "playlist_items",
    indices = [androidx.room.Index(value = ["playlistId", "position"])]
)
data class PlaylistItemEntity(
    @PrimaryKey val id: String,
    val playlistId: String,
    val mediaAssetId: String,
    val position: Int
)

@Entity(tableName = "processed_commands")
data class ProcessedCommandEntity(
    @PrimaryKey val commandId: String,
    val processedAt: Long,
    val status: String
)

@Entity(tableName = "diagnostics")
data class DiagnosticLogEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestamp: Long,
    val event: String,
    val detail: String
)
