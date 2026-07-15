package com.amahlink.tablet.sync

import android.content.Context
import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.local.MediaEntity
import com.amahlink.tablet.data.remote.AmahLinkApi
import com.amahlink.tablet.data.remote.LocalPlaylistImport
import com.amahlink.tablet.domain.Checksum
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

class LocalMediaImporter(
    private val context: Context,
    private val dao: AmahLinkDao,
    private val diagnostics: Diagnostics
) {
    private val adapter = Moshi.Builder()
        .add(KotlinJsonAdapterFactory())
        .build()
        .adapter(LocalPlaylistImport::class.java)

    suspend fun importPending(api: AmahLinkApi, auth: String) = withContext(Dispatchers.IO) {
        val externalRoot = context.externalMediaDirs.firstOrNull() ?: return@withContext
        val playlistsRoot = File(externalRoot, "playlists")
        val markers = File(context.filesDir, "local_import_markers").apply { mkdirs() }
        playlistsRoot.listFiles { file -> file.isDirectory }?.sortedBy(File::getName).orEmpty().forEach { folder ->
            val manifestFile = File(folder, "manifest.json")
            if (!manifestFile.isFile) return@forEach
            val manifestHash = Checksum.sha256(manifestFile)
            val marker = File(markers, manifestHash)
            val manifest = adapter.fromJson(manifestFile.readText()) ?: error("Invalid local playlist manifest")
            require(manifest.playlistId == folder.name) { "Playlist folder does not match its manifest" }
            require(manifest.tracks.isNotEmpty()) { "Local playlist is empty" }
            if (marker.isFile && dao.readyMediaCount(manifest.tracks.map { it.mediaVersionId }) == manifest.tracks.size) return@forEach

            val folderPath = folder.canonicalFile.toPath()
            val verified = manifest.tracks.sortedBy { it.position }.map { track ->
                require(!track.fileName.contains('/') && !track.fileName.contains('\\')) { "Invalid track path" }
                val file = File(folder, track.fileName).canonicalFile
                require(file.toPath().parent == folderPath) { "Track is outside playlist folder" }
                require(file.isFile) { "Missing track: ${track.fileName}" }
                require(file.length() == track.sizeBytes) { "Size mismatch: ${track.fileName}" }
                require(Checksum.sha256(file).equals(track.sha256, ignoreCase = true)) { "Checksum mismatch: ${track.fileName}" }
                MediaEntity(
                    mediaVersionId = track.mediaVersionId,
                    mediaAssetId = track.mediaAssetId,
                    title = track.title,
                    type = "MUSIC",
                    localPath = file.absolutePath,
                    checksum = track.sha256.lowercase(),
                    fileSize = track.sizeBytes,
                    mimeType = "audio/mpeg",
                    versionNumber = 1,
                    downloadState = "READY",
                    downloadedAt = System.currentTimeMillis(),
                    lastVerifiedAt = System.currentTimeMillis(),
                    failureReason = null
                )
            }
            dao.upsertMedia(verified)
            val result = api.importLocalPlaylist(auth, manifest)
            require(result.ok) { result.error?.message ?: "Local playlist registration failed" }
            marker.writeText(manifest.playlistId)
            diagnostics.log("local_playlist_ready", "${manifest.title}: ${manifest.tracks.size} tracks")
        }
    }
}
