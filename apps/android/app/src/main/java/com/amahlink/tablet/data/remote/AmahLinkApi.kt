package com.amahlink.tablet.data.remote

import com.amahlink.tablet.wellness.WellnessUpload
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.Streaming
import retrofit2.http.Url

interface AmahLinkApi {
    @POST("/api/tablet/pairing/start")
    suspend fun startPairing(@Body body: StartPairingRequest): ApiEnvelope<StartPairingResponse>

    @POST("/api/tablet/pairing/refresh")
    suspend fun refreshPairing(@Body body: RefreshPairingRequest): ApiEnvelope<PairingStatusResponse>

    @GET("/api/tablet/pairing/status")
    suspend fun pairingStatus(@Query("pairingId") pairingId: String, @Query("pairingCode") pairingCode: String): ApiEnvelope<PairingStatusResponse>

    @POST("/api/tablet/heartbeat")
    suspend fun heartbeat(@Header("Authorization") auth: String, @Body body: HeartbeatRequest): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/presence")
    suspend fun presence(@Header("Authorization") auth: String, @Body body: PresenceRequest): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/wellness")
    suspend fun uploadWellness(@Header("Authorization") auth: String, @Body body: WellnessUpload): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/unpair")
    suspend fun unpair(@Header("Authorization") auth: String): ApiEnvelope<Map<String, Any?>>

    @GET("/api/tablet/sync")
    suspend fun sync(@Header("Authorization") auth: String, @Query("revision") revision: Int): ApiEnvelope<SyncResponse>

    @POST("/api/tablet/local-import")
    suspend fun importLocalPlaylist(@Header("Authorization") auth: String, @Body body: LocalPlaylistImport): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/media-status")
    suspend fun mediaStatus(@Header("Authorization") auth: String, @Body body: MediaStatusRequest): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/sync/report")
    suspend fun syncReport(@Header("Authorization") auth: String, @Body body: Map<String, Any?>): ApiEnvelope<Map<String, Any?>>

    @GET("/api/tablet/commands")
    suspend fun commands(@Header("Authorization") auth: String): ApiEnvelope<CommandsResponse>

    @POST("/api/tablet/commands/{id}/ack")
    suspend fun ackCommand(@Header("Authorization") auth: String, @Path("id") id: String): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/commands/{id}/start")
    suspend fun startCommand(@Header("Authorization") auth: String, @Path("id") id: String): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/commands/{id}/complete")
    suspend fun completeCommand(@Header("Authorization") auth: String, @Path("id") id: String): ApiEnvelope<Map<String, Any?>>

    @POST("/api/tablet/commands/{id}/fail")
    suspend fun failCommand(@Header("Authorization") auth: String, @Path("id") id: String, @Body body: Map<String, String>): ApiEnvelope<Map<String, Any?>>

    @POST("/api/calls/{id}/answer")
    suspend fun answerCall(@Header("Authorization") auth: String, @Path("id") id: String): ApiEnvelope<CallJoinResponse>

    @POST("/api/calls/{id}/end")
    suspend fun endCall(@Header("Authorization") auth: String, @Path("id") id: String, @Body body: Map<String, String>): ApiEnvelope<Map<String, Any?>>

    @Streaming
    @GET
    suspend fun download(@Url url: String): Response<ResponseBody>
}
