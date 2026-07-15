package com.amahlink.tablet.sync

import android.content.Context
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.local.MediaEntity
import com.amahlink.tablet.data.local.PlaylistEntity
import com.amahlink.tablet.data.local.PlaylistItemEntity
import com.amahlink.tablet.data.local.ScheduleEntity
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.data.remote.DownloadItem
import com.amahlink.tablet.data.remote.MediaStatusRequest
import com.amahlink.tablet.domain.Checksum
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SyncRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val preferences: Preferences,
    private val dao: AmahLinkDao,
    private val diagnostics: Diagnostics
) {
    private val localMediaImporter = LocalMediaImporter(context, dao, diagnostics)

    suspend fun syncNow() = syncMutex.withLock { withContext(Dispatchers.IO) {
        val settings = preferences.current()
        val token = settings.deviceToken ?: return@withContext
        val api = ApiFactory.create(settings.serverUrl)
        val auth = "Bearer $token"
        localMediaImporter.importPending(api, auth)
        val response = api.sync(auth, settings.manifestRevision)
        val data = response.data ?: error(response.error?.message ?: "Sync failed")
        if (!data.upToDate) {
            data.schedules?.let { schedules ->
                dao.clearSchedules()
                dao.upsertSchedules(schedules.map {
                    ScheduleEntity(
                        id = it.id,
                        title = it.title,
                        mediaAssetId = it.mediaAssetId,
                        playlistId = it.playlistId,
                        scheduleType = it.scheduleType,
                        localTime = it.localTime,
                        timezone = it.timezone,
                        daysOfWeekCsv = it.daysOfWeek.joinToString(","),
                        startDate = it.startDate,
                        endDate = it.endDate,
                        oneTimeAt = it.oneTimeAt,
                        enabled = it.enabled,
                        volume = it.volume,
                        repeatCount = it.repeatCount,
                        latePlaybackMinutes = it.latePlaybackMinutes,
                        priority = it.priority
                    )
                })
            }
            data.playlists?.let { playlists ->
                dao.replacePlaylists(
                    playlists.map { PlaylistEntity(it.id, it.title, it.shuffle, it.repeatMode) },
                    playlists.flatMap { playlist ->
                        playlist.items.map { PlaylistItemEntity(it.id, playlist.id, it.mediaAssetId, it.position) }
                    }
                )
            }
            data.downloads.orEmpty().forEach { download ->
                downloadOne(api = api, auth = auth, item = download)
            }
            preferences.saveManifestRevision(data.revision)
            api.syncReport(auth, mapOf("revision" to data.revision, "completedAt" to java.time.Instant.now().toString()))
            diagnostics.log("sync_complete", "revision=${data.revision}")
        }
    } }

    private suspend fun downloadOne(api: com.amahlink.tablet.data.remote.AmahLinkApi, auth: String, item: DownloadItem) {
        val mediaDir = File(context.filesDir, "media").apply { mkdirs() }
        val temp = File(mediaDir, "${item.mediaVersionId}.part")
        val finalFile = File(mediaDir, item.mediaVersionId)
        dao.upsertMedia(item.toEntity("DOWNLOADING", null, null))
        api.mediaStatus(auth, MediaStatusRequest(item.mediaVersionId, "DOWNLOADING", 0.0, false, null))
        try {
            val response = api.download(item.downloadUrl)
            if (!response.isSuccessful) error("Download failed: ${response.code()}")
            response.body()?.byteStream().use { input ->
                requireNotNull(input) { "Empty download body" }
                temp.outputStream().use { output -> input.copyTo(output) }
            }
            if (temp.length() != item.sizeBytes) error("Size mismatch")
            val checksum = Checksum.sha256(temp)
            if (!checksum.equals(item.sha256, ignoreCase = true)) error("Checksum mismatch")
            try {
                Files.move(temp.toPath(), finalFile.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
            } catch (_: AtomicMoveNotSupportedException) {
                Files.move(temp.toPath(), finalFile.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
            require(finalFile.isFile && finalFile.length() == item.sizeBytes) { "Unable to activate downloaded file" }
            dao.updateMediaState(item.mediaVersionId, "READY", finalFile.absolutePath, System.currentTimeMillis(), System.currentTimeMillis(), null)
            api.mediaStatus(auth, MediaStatusRequest(item.mediaVersionId, "READY", 1.0, true, null))
            diagnostics.log("download_ready", item.title)
        } catch (error: Throwable) {
            temp.delete()
            dao.updateMediaState(item.mediaVersionId, "FAILED", null, null, null, error.message)
            api.mediaStatus(auth, MediaStatusRequest(item.mediaVersionId, "FAILED", 0.0, false, error.message))
            diagnostics.log("download_failed", "${item.title}: ${error.message}")
        }
    }

    private fun DownloadItem.toEntity(state: String, path: String?, failure: String?) = MediaEntity(
        mediaVersionId = mediaVersionId,
        mediaAssetId = mediaAssetId,
        title = title,
        type = type,
        localPath = path,
        checksum = sha256,
        fileSize = sizeBytes,
        mimeType = mimeType,
        versionNumber = versionNumber,
        downloadState = state,
        downloadedAt = null,
        lastVerifiedAt = null,
        failureReason = failure
    )

    companion object {
        private val syncMutex = Mutex()
    }
}
