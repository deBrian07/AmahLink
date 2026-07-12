package com.amahlink.tablet.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

@Dao
interface AmahLinkDao {
    @Query("SELECT * FROM media")
    suspend fun allMedia(): List<MediaEntity>

    @Query("SELECT * FROM media WHERE mediaAssetId = :assetId AND downloadState = 'READY' ORDER BY versionNumber DESC LIMIT 1")
    suspend fun readyMediaForAsset(assetId: String): MediaEntity?

    @Query("SELECT * FROM media WHERE downloadState = 'READY'")
    suspend fun readyMedia(): List<MediaEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMedia(media: MediaEntity)

    @Query("UPDATE media SET downloadState = :state, localPath = :path, downloadedAt = :downloadedAt, lastVerifiedAt = :verifiedAt, failureReason = :failureReason WHERE mediaVersionId = :id")
    suspend fun updateMediaState(id: String, state: String, path: String?, downloadedAt: Long?, verifiedAt: Long?, failureReason: String?)

    @Query("DELETE FROM schedules")
    suspend fun clearSchedules()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSchedules(schedules: List<ScheduleEntity>)

    @Query("SELECT * FROM schedules WHERE enabled = 1")
    suspend fun enabledSchedules(): List<ScheduleEntity>

    @Query("SELECT * FROM processed_commands WHERE commandId = :id")
    suspend fun processedCommand(id: String): ProcessedCommandEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun markCommand(entity: ProcessedCommandEntity)

    @Insert
    suspend fun log(entity: DiagnosticLogEntity)

    @Query("SELECT * FROM diagnostics ORDER BY timestamp DESC LIMIT 200")
    suspend fun diagnostics(): List<DiagnosticLogEntity>

    @Query("DELETE FROM diagnostics WHERE id NOT IN (SELECT id FROM diagnostics ORDER BY timestamp DESC LIMIT 1000)")
    suspend fun pruneDiagnostics()
}
