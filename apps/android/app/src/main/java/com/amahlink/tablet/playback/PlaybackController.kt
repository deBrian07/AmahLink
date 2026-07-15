package com.amahlink.tablet.playback

import android.content.Context
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.amahlink.tablet.data.local.AmahLinkDao
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import kotlin.random.Random
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PlaybackController @Inject constructor(
    @ApplicationContext private val context: Context,
    private val dao: AmahLinkDao
) {
    private var player: ExoPlayer? = null
    private var playbackListener: Player.Listener? = null

    suspend fun playMediaAsset(mediaAssetId: String, onEnded: () -> Unit = {}) {
        val media = dao.readyMediaForAsset(mediaAssetId) ?: return
        val file = File(media.localPath ?: return)
        val exo = player ?: ExoPlayer.Builder(context).build().also { player = it }
        playbackListener?.let(exo::removeListener)
        playbackListener = object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) onEnded()
            }
        }.also(exo::addListener)
        exo.setMediaItem(MediaItem.fromUri(Uri.fromFile(file)))
        exo.prepare()
        exo.playWhenReady = true
    }

    suspend fun playPlaylist(playlistId: String, shuffleOverride: Boolean? = null, onEnded: () -> Unit = {}) {
        val playlist = dao.playlist(playlistId) ?: error("Playlist is not synchronized")
        val ready = dao.readyPlaylistMedia(playlistId)
        require(ready.isNotEmpty()) { "Playlist has no ready tracks" }
        val tracks = playlistOrder(ready, shuffleOverride ?: playlist.shuffle)
        val exo = player ?: ExoPlayer.Builder(context).build().also { player = it }
        playbackListener?.let(exo::removeListener)
        playbackListener = object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) onEnded()
            }
        }.also(exo::addListener)
        exo.repeatMode = when (playlist.repeatMode) {
            "ONE" -> Player.REPEAT_MODE_ONE
            "ALL" -> Player.REPEAT_MODE_ALL
            else -> Player.REPEAT_MODE_OFF
        }
        exo.setMediaItems(tracks.map { MediaItem.fromUri(Uri.fromFile(File(requireNotNull(it.localPath)))) })
        exo.prepare()
        exo.playWhenReady = true
    }

    fun pause() {
        player?.pause()
    }

    fun resume() {
        player?.play()
    }

    fun stop() {
        player?.stop()
    }
}

internal fun <T> playlistOrder(tracks: List<T>, shuffle: Boolean, random: Random = Random.Default): List<T> =
    if (shuffle) tracks.shuffled(random) else tracks
