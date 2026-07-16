package com.amahlink.tablet.playback

import android.content.Context
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.amahlink.tablet.data.local.AmahLinkDao
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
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
    private val _nowPlaying = MutableStateFlow<String?>(null)
    val nowPlaying: StateFlow<String?> = _nowPlaying.asStateFlow()

    suspend fun playMediaAsset(mediaAssetId: String, onEnded: () -> Unit = {}) {
        val media = dao.readyMediaForAsset(mediaAssetId) ?: return
        val file = File(media.localPath ?: return)
        val exo = player ?: ExoPlayer.Builder(context).build().also { player = it }
        playbackListener?.let(exo::removeListener)
        playbackListener = object : Player.Listener {
            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                _nowPlaying.value = mediaItem?.mediaMetadata?.title?.toString()
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) {
                    _nowPlaying.value = null
                    onEnded()
                }
            }
        }.also(exo::addListener)
        exo.repeatMode = Player.REPEAT_MODE_OFF
        exo.setMediaItem(mediaItem(file, media.title))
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
            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                _nowPlaying.value = mediaItem?.mediaMetadata?.title?.toString()
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) {
                    _nowPlaying.value = null
                    onEnded()
                }
            }
        }.also(exo::addListener)
        exo.repeatMode = when (playlist.repeatMode) {
            "ONE" -> Player.REPEAT_MODE_ONE
            "ALL" -> Player.REPEAT_MODE_ALL
            else -> Player.REPEAT_MODE_OFF
        }
        exo.setMediaItems(tracks.map { mediaItem(File(requireNotNull(it.localPath)), it.title) })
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
        _nowPlaying.value = null
    }

    private fun mediaItem(file: File, title: String) = MediaItem.Builder()
        .setUri(Uri.fromFile(file))
        .setMediaMetadata(MediaMetadata.Builder().setTitle(title).build())
        .build()
}

internal fun <T> playlistOrder(tracks: List<T>, shuffle: Boolean, random: Random = Random.Default): List<T> =
    if (shuffle) tracks.shuffled(random) else tracks
