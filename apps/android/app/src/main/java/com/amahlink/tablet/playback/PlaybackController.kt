package com.amahlink.tablet.playback

import android.content.Context
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import com.amahlink.tablet.data.local.AmahLinkDao
import dagger.hilt.android.qualifiers.ApplicationContext
import java.io.File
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
