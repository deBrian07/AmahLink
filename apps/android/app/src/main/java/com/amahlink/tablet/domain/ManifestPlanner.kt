package com.amahlink.tablet.domain

data class LocalMediaVersion(val mediaVersionId: String, val checksum: String, val fileSize: Long, val ready: Boolean)
data class RemoteMediaVersion(val mediaVersionId: String, val checksum: String, val fileSize: Long)

object ManifestPlanner {
    fun downloadsNeeded(local: List<LocalMediaVersion>, remote: List<RemoteMediaVersion>): List<RemoteMediaVersion> {
        val byId = local.associateBy { it.mediaVersionId }
        return remote.filter { item ->
            val existing = byId[item.mediaVersionId]
            existing == null || !existing.ready || existing.checksum.lowercase() != item.checksum.lowercase() || existing.fileSize != item.fileSize
        }
    }
}
