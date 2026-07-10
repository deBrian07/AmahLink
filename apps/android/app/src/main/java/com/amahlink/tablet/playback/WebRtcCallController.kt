package com.amahlink.tablet.playback

import android.content.Context
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.data.remote.CallSignalRequest
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.Camera2Enumerator
import org.webrtc.DataChannel
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpReceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.SurfaceViewRenderer
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.coroutines.resume

@Singleton
class WebRtcCallController @Inject constructor(
    @ApplicationContext
    private val context: Context,
    private val preferences: Preferences
) {
    private val eglBase = EglBase.create()
    private var factory: PeerConnectionFactory? = null
    private var peer: PeerConnection? = null
    private var lastSequence = 0
    val remoteRenderer = SurfaceViewRenderer(context)
    val localRenderer = SurfaceViewRenderer(context)

    init {
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(context).createInitializationOptions())
        remoteRenderer.init(eglBase.eglBaseContext, null)
        localRenderer.init(eglBase.eglBaseContext, null)
    }

    suspend fun answer(callId: String) {
        val settings = preferences.current()
        val token = settings.deviceToken ?: return
        val api = ApiFactory.create(settings.serverUrl)
        val auth = "Bearer $token"
        api.answerCall(auth, callId)
        val pc = createPeerConnection(callId)
        while (true) {
            val signals = api.callSignals(auth, callId, "tablet", lastSequence).data?.signals.orEmpty()
            for (signal in signals) {
                lastSequence = maxOf(lastSequence, signal.sequence)
                when (signal.signalType) {
                    "offer" -> {
                        val sdp = signal.payloadJson["sdp"] as? String ?: continue
                        pc.setRemoteDescription(SimpleSdpObserver(), SessionDescription(SessionDescription.Type.OFFER, sdp))
                        val answer = suspendCreateAnswer(pc)
                        pc.setLocalDescription(SimpleSdpObserver(), answer)
                        api.postCallSignal(auth, callId, CallSignalRequest("tablet", "dashboard", "answer", mapOf("type" to "answer", "sdp" to answer.description)))
                    }
                    "ice" -> {
                        val mid = signal.payloadJson["sdpMid"] as? String
                        val index = (signal.payloadJson["sdpMLineIndex"] as? Double)?.toInt() ?: 0
                        val candidate = signal.payloadJson["candidate"] as? String
                        if (mid != null && candidate != null) pc.addIceCandidate(IceCandidate(mid, index, candidate))
                    }
                    "end" -> return end(callId)
                }
            }
            delay(1000)
        }
    }

    suspend fun end(callId: String) {
        val settings = preferences.current()
        val token = settings.deviceToken ?: return
        ApiFactory.create(settings.serverUrl).endCall("Bearer $token", callId, mapOf("endReason" to "tablet ended"))
        peer?.close()
        peer = null
    }

    private fun createPeerConnection(callId: String): PeerConnection {
        val factory = factory ?: PeerConnectionFactory.builder().createPeerConnectionFactory().also { factory = it }
        val iceServers = emptyList<PeerConnection.IceServer>()
        val pc = factory.createPeerConnection(PeerConnection.RTCConfiguration(iceServers), object : PeerConnection.Observer {
            override fun onIceCandidate(candidate: IceCandidate) {
                kotlinx.coroutines.GlobalScope.launch(kotlinx.coroutines.Dispatchers.IO) {
                    val settings = preferences.current()
                    val token = settings.deviceToken ?: return@launch
                    ApiFactory.create(settings.serverUrl).postCallSignal(
                        "Bearer $token",
                        callId,
                        CallSignalRequest("tablet", "dashboard", "ice", mapOf("sdpMid" to candidate.sdpMid, "sdpMLineIndex" to candidate.sdpMLineIndex, "candidate" to candidate.sdp))
                    )
                }
            }
            override fun onAddTrack(receiver: RtpReceiver, streams: Array<out org.webrtc.MediaStream>) {
                (receiver.track() as? VideoTrack)?.addSink(remoteRenderer)
            }
            override fun onSignalingChange(state: PeerConnection.SignalingState) {}
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState) {}
            override fun onIceConnectionReceivingChange(receiving: Boolean) {}
            override fun onIceGatheringChange(state: PeerConnection.IceGatheringState) {}
            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>) {}
            override fun onAddStream(stream: org.webrtc.MediaStream) {}
            override fun onRemoveStream(stream: org.webrtc.MediaStream) {}
            override fun onDataChannel(channel: DataChannel) {}
            override fun onRenegotiationNeeded() {}
        }) ?: error("Unable to create peer connection")
        peer = pc

        val enumerator = Camera2Enumerator(context)
        val cameraName = enumerator.deviceNames.firstOrNull { enumerator.isFrontFacing(it) } ?: enumerator.deviceNames.firstOrNull()
        if (cameraName != null) {
            val capturer = enumerator.createCapturer(cameraName, null)
            val videoSource: VideoSource = factory.createVideoSource(false)
            capturer.initialize(SurfaceTextureHelper.create("CameraThread", eglBase.eglBaseContext), context, videoSource.capturerObserver)
            capturer.startCapture(640, 480, 24)
            val videoTrack: VideoTrack = factory.createVideoTrack("tablet-video", videoSource)
            videoTrack.addSink(localRenderer)
            pc.addTrack(videoTrack, listOf("amahlink"))
        }
        val audioSource: AudioSource = factory.createAudioSource(MediaConstraints())
        val audioTrack: AudioTrack = factory.createAudioTrack("tablet-audio", audioSource)
        pc.addTrack(audioTrack, listOf("amahlink"))
        return pc
    }

    private suspend fun suspendCreateAnswer(pc: PeerConnection): SessionDescription =
        kotlinx.coroutines.suspendCancellableCoroutine { cont ->
            pc.createAnswer(object : SdpObserver {
                override fun onCreateSuccess(description: SessionDescription) { cont.resume(description) }
                override fun onSetSuccess() {}
                override fun onCreateFailure(error: String) { cont.cancel(RuntimeException(error)) }
                override fun onSetFailure(error: String) {}
            }, MediaConstraints())
        }
}

class SimpleSdpObserver : SdpObserver {
    override fun onCreateSuccess(description: SessionDescription) {}
    override fun onSetSuccess() {}
    override fun onCreateFailure(error: String) {}
    override fun onSetFailure(error: String) {}
}
