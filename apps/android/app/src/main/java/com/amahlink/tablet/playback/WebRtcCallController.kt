package com.amahlink.tablet.playback

import android.content.Context
import android.util.Log
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.data.remote.CallSignalRequest
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.SupervisorJob
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.Camera2Enumerator
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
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
import org.webrtc.VideoCapturer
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
    private var videoCapturer: VideoCapturer? = null
    private var videoSource: VideoSource? = null
    private var audioSource: AudioSource? = null
    private var localVideoTrack: VideoTrack? = null
    private var localAudioTrack: AudioTrack? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    @Volatile private var callRunning = false
    private val signalingScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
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
        val answerResponse = api.answerCall(auth, callId)
        val iceServers = parseIceServers(answerResponse.data)
        disconnect()
        lastSequence = 0
        try {
            val pc = createPeerConnection(callId, iceServers)
            callRunning = true
            var remoteDescriptionReady = false
            val pendingIce = mutableListOf<IceCandidate>()
            var pollFailures = 0
            while (callRunning) {
                val signals = try {
                    api.callSignals(auth, callId, "tablet", lastSequence).data?.signals.orEmpty().also {
                        pollFailures = 0
                    }
                } catch (error: CancellationException) {
                    throw error
                } catch (error: Throwable) {
                    if (!callRunning) break
                    pollFailures += 1
                    Log.w("AmahLinkCall", "Signal poll failed ($pollFailures); keeping call active", error)
                    delay((pollFailures.coerceAtMost(10) * 1_000L).coerceAtMost(10_000L))
                    continue
                }
                for (signal in signals) {
                    lastSequence = maxOf(lastSequence, signal.sequence)
                    when (signal.signalType) {
                        "offer" -> {
                            val sdp = signal.payloadJson["sdp"] as? String ?: continue
                            suspendSetRemoteDescription(pc, SessionDescription(SessionDescription.Type.OFFER, sdp))
                            remoteDescriptionReady = true
                            pendingIce.forEach(pc::addIceCandidate)
                            pendingIce.clear()
                            val answer = suspendCreateAnswer(pc)
                            suspendSetLocalDescription(pc, answer)
                            api.postCallSignal(auth, callId, CallSignalRequest("tablet", "dashboard", "answer", mapOf("type" to "answer", "sdp" to answer.description)))
                        }
                        "ice" -> {
                            val mid = signal.payloadJson["sdpMid"] as? String
                            val index = (signal.payloadJson["sdpMLineIndex"] as? Number)?.toInt() ?: 0
                            val candidate = signal.payloadJson["candidate"] as? String
                            if (mid != null && candidate != null) {
                                val ice = IceCandidate(mid, index, candidate)
                                if (remoteDescriptionReady) pc.addIceCandidate(ice) else pendingIce.add(ice)
                            }
                        }
                        "end" -> {
                            Log.i("AmahLinkCall", "Remote end signal received")
                            return
                        }
                    }
                }
                delay(1000)
            }
        } finally {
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
        callRunning = false
        runCatching { videoCapturer?.stopCapture() }
        runCatching { videoCapturer?.dispose() }
        runCatching { surfaceTextureHelper?.dispose() }
        runCatching { localVideoTrack?.dispose() }
        runCatching { localAudioTrack?.dispose() }
        runCatching { videoSource?.dispose() }
        runCatching { audioSource?.dispose() }
        runCatching { peer?.close() }
        runCatching { peer?.dispose() }
        remoteRenderer.clearImage()
        localRenderer.clearImage()
        videoCapturer = null
        videoSource = null
        audioSource = null
        localVideoTrack = null
        localAudioTrack = null
        surfaceTextureHelper = null
        peer = null
    }

    private fun createPeerConnection(callId: String, iceServers: List<PeerConnection.IceServer>): PeerConnection {
        val factory = factory ?: PeerConnectionFactory.builder()
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(eglBase.eglBaseContext, true, true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(eglBase.eglBaseContext))
            .createPeerConnectionFactory()
            .also { factory = it }
        val pc = factory.createPeerConnection(PeerConnection.RTCConfiguration(iceServers), object : PeerConnection.Observer {
            override fun onIceCandidate(candidate: IceCandidate) {
                signalingScope.launch {
                    val settings = preferences.current()
                    val token = settings.deviceToken ?: return@launch
                    runCatching {
                        ApiFactory.create(settings.serverUrl).postCallSignal(
                            "Bearer $token",
                            callId,
                            CallSignalRequest("tablet", "dashboard", "ice", mapOf("sdpMid" to candidate.sdpMid, "sdpMLineIndex" to candidate.sdpMLineIndex, "candidate" to candidate.sdp))
                        )
                    }
                }
            }
            override fun onAddTrack(receiver: RtpReceiver, streams: Array<out org.webrtc.MediaStream>) {
                (receiver.track() as? VideoTrack)?.addSink(remoteRenderer)
            }
            override fun onSignalingChange(state: PeerConnection.SignalingState) {}
            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState) {
                Log.i("AmahLinkCall", "ICE connection state: $state")
            }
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
            val capturer = enumerator.createCapturer(cameraName, null).also { videoCapturer = it }
            val videoSource: VideoSource = factory.createVideoSource(false).also { this.videoSource = it }
            val textureHelper = SurfaceTextureHelper.create("CameraThread", eglBase.eglBaseContext).also { surfaceTextureHelper = it }
            capturer.initialize(textureHelper, context, videoSource.capturerObserver)
            capturer.startCapture(640, 480, 24)
            val videoTrack: VideoTrack = factory.createVideoTrack("tablet-video", videoSource).also { localVideoTrack = it }
            videoTrack.addSink(localRenderer)
            pc.addTrack(videoTrack, listOf("amahlink"))
        }
        val audioSource: AudioSource = factory.createAudioSource(MediaConstraints()).also { this.audioSource = it }
        val audioTrack: AudioTrack = factory.createAudioTrack("tablet-audio", audioSource).also { localAudioTrack = it }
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

    private suspend fun suspendSetRemoteDescription(pc: PeerConnection, description: SessionDescription) =
        kotlinx.coroutines.suspendCancellableCoroutine { cont ->
            pc.setRemoteDescription(object : SimpleSdpObserver() {
                override fun onSetSuccess() { if (cont.isActive) cont.resume(Unit) }
                override fun onSetFailure(error: String) { if (cont.isActive) cont.cancel(RuntimeException(error)) }
            }, description)
        }

    private suspend fun suspendSetLocalDescription(pc: PeerConnection, description: SessionDescription) =
        kotlinx.coroutines.suspendCancellableCoroutine { cont ->
            pc.setLocalDescription(object : SimpleSdpObserver() {
                override fun onSetSuccess() { if (cont.isActive) cont.resume(Unit) }
                override fun onSetFailure(error: String) { if (cont.isActive) cont.cancel(RuntimeException(error)) }
            }, description)
        }

    private fun parseIceServers(data: Map<String, Any?>?): List<PeerConnection.IceServer> {
        val rtcConfig = data?.get("rtcConfig") as? Map<*, *> ?: return emptyList()
        val rawServers = rtcConfig["iceServers"] as? List<*> ?: return emptyList()
        return rawServers.mapNotNull { raw ->
            val server = raw as? Map<*, *> ?: return@mapNotNull null
            val urls = when (val value = server["urls"]) {
                is String -> listOf(value)
                is List<*> -> value.filterIsInstance<String>()
                else -> emptyList()
            }
            if (urls.isEmpty()) return@mapNotNull null
            PeerConnection.IceServer.builder(urls)
                .setUsername(server["username"] as? String ?: "")
                .setPassword(server["credential"] as? String ?: "")
                .createIceServer()
        }
    }
}

open class SimpleSdpObserver : SdpObserver {
    override fun onCreateSuccess(description: SessionDescription) {}
    override fun onSetSuccess() {}
    override fun onCreateFailure(error: String) {}
    override fun onSetFailure(error: String) {}
}
