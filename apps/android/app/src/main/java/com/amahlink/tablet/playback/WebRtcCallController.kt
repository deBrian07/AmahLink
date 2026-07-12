package com.amahlink.tablet.playback

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.FrameLayout
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.remote.ApiFactory
import dagger.hilt.android.qualifiers.ApplicationContext
import io.livekit.android.LiveKit
import io.livekit.android.RoomOptions
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.renderer.TextureViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoTrack
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class WebRtcCallController @Inject constructor(
    @ApplicationContext private val context: Context,
    private val preferences: Preferences
) {
    val remoteRenderer = FrameLayout(context)
    val localRenderer = FrameLayout(context)

    @Volatile private var room: Room? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var remoteVideoTrack: VideoTrack? = null
    private var localVideoTrack: VideoTrack? = null
    private var remoteVideoView: TextureViewRenderer? = null
    private var localVideoView: TextureViewRenderer? = null

    suspend fun answer(callId: String) = coroutineScope {
        val settings = preferences.current()
        val deviceToken = settings.deviceToken ?: error("Tablet is not paired")
        val api = ApiFactory.create(settings.serverUrl)
        val auth = "Bearer $deviceToken"
        val join = api.answerCall(auth, callId).data ?: error("LiveKit credentials were not returned")

        disconnect()
        val liveKitRoom = LiveKit.create(
            appContext = context,
            options = RoomOptions(adaptiveStream = true, dynacast = true)
        )
        room = liveKitRoom
        prepareRenderers(liveKitRoom)
        val disconnected = CompletableDeferred<Unit>()

        val eventJob = launch {
            liveKitRoom.events.collect { event ->
                when (event) {
                    is RoomEvent.TrackSubscribed -> {
                        val track = event.track as? VideoTrack
                        if (track != null && event.publication.source == Track.Source.CAMERA) attachRemoteTrack(track)
                    }
                    is RoomEvent.TrackUnsubscribed -> {
                        if (event.track == remoteVideoTrack) detachRemoteTrack()
                    }
                    is RoomEvent.Reconnecting -> Log.i("AmahLinkCall", "LiveKit reconnecting")
                    is RoomEvent.Reconnected -> Log.i("AmahLinkCall", "LiveKit reconnected")
                    is RoomEvent.Disconnected -> {
                        Log.i("AmahLinkCall", "LiveKit disconnected: ${event.reason}")
                        disconnected.complete(Unit)
                    }
                    is RoomEvent.FailedToConnect -> disconnected.completeExceptionally(event.error)
                    else -> Unit
                }
            }
        }

        try {
            liveKitRoom.connect(join.url, join.token)
            liveKitRoom.localParticipant.setMicrophoneEnabled(true)
            liveKitRoom.localParticipant.setCameraEnabled(true)
            val localTrack = liveKitRoom.localParticipant
                .getTrackPublication(Track.Source.CAMERA)
                ?.track as? VideoTrack
            if (localTrack != null) attachLocalTrack(localTrack)
            Log.i("AmahLinkCall", "Connected to LiveKit room")
            disconnected.await()
        } finally {
            eventJob.cancel()
            disconnect()
        }
    }

    suspend fun end(callId: String) {
        val settings = preferences.current()
        val token = settings.deviceToken
        try {
            if (token != null) {
                ApiFactory.create(settings.serverUrl).endCall("Bearer $token", callId, mapOf("endReason" to "tablet ended"))
            }
        } finally {
            disconnect()
        }
    }

    fun disconnect() {
        room?.disconnect()
        room = null
        val oldRemoteTrack = remoteVideoTrack
        val oldLocalTrack = localVideoTrack
        val oldRemoteView = remoteVideoView
        val oldLocalView = localVideoView
        remoteVideoTrack = null
        localVideoTrack = null
        remoteVideoView = null
        localVideoView = null
        mainHandler.post {
            oldRemoteView?.let { view -> oldRemoteTrack?.removeRenderer(view) }
            oldLocalView?.let { view -> oldLocalTrack?.removeRenderer(view) }
            oldRemoteView?.release()
            oldLocalView?.release()
            oldRemoteView?.let(remoteRenderer::removeView)
            oldLocalView?.let(localRenderer::removeView)
        }
    }

    private suspend fun prepareRenderers(liveKitRoom: Room) = withContext(Dispatchers.Main) {
        val remote = TextureViewRenderer(context).also(liveKitRoom::initVideoRenderer)
        val local = TextureViewRenderer(context).also(liveKitRoom::initVideoRenderer).apply { setMirror(true) }
        remoteVideoView = remote
        localVideoView = local
        remoteRenderer.addView(remote, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        localRenderer.addView(local, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
    }

    private suspend fun attachRemoteTrack(track: VideoTrack) = withContext(Dispatchers.Main) {
        detachRemoteTrack()
        remoteVideoTrack = track
        remoteVideoView?.let(track::addRenderer)
    }

    private suspend fun detachRemoteTrack() = withContext(Dispatchers.Main) {
        remoteVideoTrack?.let { track -> remoteVideoView?.let(track::removeRenderer) }
        remoteVideoTrack = null
    }

    private suspend fun attachLocalTrack(track: VideoTrack) = withContext(Dispatchers.Main) {
        localVideoTrack?.let { previous -> localVideoView?.let(previous::removeRenderer) }
        localVideoTrack = track
        localVideoView?.let(track::addRenderer)
    }
}
