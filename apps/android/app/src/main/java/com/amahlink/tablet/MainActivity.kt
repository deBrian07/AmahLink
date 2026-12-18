package com.amahlink.tablet

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.ViewModel
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.viewModelScope
import androidx.media3.ui.PlayerView
import androidx.room.Room
import com.amahlink.tablet.data.AppSettings
import com.amahlink.tablet.admin.DedicatedDeviceManager
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.local.AmahLinkDatabase
import com.amahlink.tablet.data.remote.ApiFactory
import com.amahlink.tablet.playback.PlaybackController
import com.amahlink.tablet.playback.NowPlayingInfo
import com.amahlink.tablet.playback.ScheduleAlarmManager
import com.amahlink.tablet.playback.WebRtcCallController
import com.amahlink.tablet.domain.NightModePolicy
import com.amahlink.tablet.domain.PresencePolicy
import com.amahlink.tablet.sync.CommandRepository
import com.amahlink.tablet.sync.Diagnostics
import com.amahlink.tablet.sync.HeartbeatRepository
import com.amahlink.tablet.admin.VolumeScheduleController
import com.amahlink.tablet.sync.PairingRepository
import com.amahlink.tablet.sync.SyncRepository
import com.amahlink.tablet.sync.TabletPairingCode
import com.amahlink.tablet.ui.WellnessDialog
import com.amahlink.tablet.wellness.WellnessAction
import com.amahlink.tablet.wellness.WellnessController
import com.amahlink.tablet.wellness.WellnessViewState
import com.amahlink.tablet.worker.HeartbeatWorker
import com.amahlink.tablet.worker.SyncWorker
import com.amahlink.tablet.worker.ReliabilityAlarmManager
import dagger.hilt.android.AndroidEntryPoint
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.Job
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import retrofit2.HttpException
import java.time.ZoneId
import javax.inject.Inject

data class TabletUiState(
    val settings: AppSettings? = null,
    val pairingCode: TabletPairingCode? = null,
    val connected: Boolean = false,
    val message: String = "",
    val pairingOffline: Boolean = false,
    val rePairing: Boolean = false,
    val rePairError: String? = null,
    val incomingCallId: String? = null,
    val activeCallId: String? = null,
    val inCall: Boolean = false,
    val quietHours: Boolean = NightModePolicy.isQuietHours(),
    val timeZone: String = ZoneId.systemDefault().id,
    val nightModeOverride: Boolean = false,
    val nowPlaying: NowPlayingInfo? = null,
    val adminOpen: Boolean = false
)

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private val viewModel: TabletViewModel by viewModels()
    private lateinit var wellness: WellnessController
    private val permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {}
    private var wifiLock: WifiManager.WifiLock? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        wellness = WellnessController(this)
        DedicatedDeviceManager.exitHardKiosk(this)
        runCatching { DedicatedDeviceManager.configure(this) }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        keepWifiActive()
        hideSystemUi()
        val permissions = mutableListOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
            permissions += Manifest.permission.POST_NOTIFICATIONS
        }
        permissionLauncher.launch(permissions.toTypedArray())
        SyncWorker.schedule(this)
        wellness.start()
        HeartbeatWorker.schedule(this)
        handleIntent()
        setContent {
            AmahTheme {
                val wellnessState by wellness.state.collectAsState()
                TabletApp(viewModel, wellnessState, wellness::act, wellness::refresh)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        scheduleAlarms()
        viewModel.checkPairing()
    }

    @Suppress("DEPRECATION")
    private fun keepWifiActive() {
        val wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        wifiLock = runCatching {
            wifiManager.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "AmahLink:BedsideWifi").apply {
                setReferenceCounted(false)
                acquire()
            }
        }.getOrNull()
    }

    private fun hideSystemUi() {
        WindowCompat.setDecorFitsSystemWindows(window, true)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            show(WindowInsetsCompat.Type.statusBars())
            hide(WindowInsetsCompat.Type.navigationBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemUi()
    }

    override fun onDestroy() {
        wifiLock?.takeIf { it.isHeld }?.release()
        wifiLock = null
        super.onDestroy()
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent()
    }

    private fun handleIntent() {
        if (intent?.action == ScheduleAlarmManager.ACTION_PLAY_SCHEDULE) {
            intent.getStringExtra(ScheduleAlarmManager.EXTRA_MEDIA_ASSET_ID)?.let { viewModel.playMedia(it) }
            intent.getStringExtra(ScheduleAlarmManager.EXTRA_PLAYLIST_ID)?.let { viewModel.playPlaylist(it) }
        }
        scheduleAlarms()
    }

    private fun scheduleAlarms() {
        lifecycleScope.launch { ReliabilityAlarmManager.scheduleConfigured(this@MainActivity) }
    }
}

@HiltViewModel
class TabletViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val preferences: Preferences,
    private val pairingRepository: PairingRepository,
    private val syncRepository: SyncRepository,
    private val heartbeatRepository: HeartbeatRepository,
    private val commandRepository: CommandRepository,
    private val playback: PlaybackController,
    val webRtcCallController: WebRtcCallController,
    private val database: AmahLinkDatabase,
    private val diagnostics: Diagnostics,
    private val volumeScheduleController: VolumeScheduleController
) : ViewModel() {
    private val _ui = MutableStateFlow(TabletUiState())
    val ui: StateFlow<TabletUiState> = _ui.asStateFlow()
    private val connectivityManager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val pairingChecks = Channel<Unit>(Channel.CONFLATED)
    private var pairingRefreshRequested = false
    private var reconnectJob: Job? = null
    private var callJob: Job? = null
    private var captivePortalNetwork: Network? = null
    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            checkPairing()
            if (hasInternetNetwork()) handleNetworkAvailable()
        }

        override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) {
            if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL)) {
                _ui.update { it.copy(connected = false, pairingCode = null, pairingOffline = true, message = "請先登入 Wi-Fi") }
                if (captivePortalNetwork != network) {
                    captivePortalNetwork = network
                    openHospitalLogin()
                }
                viewModelScope.launch {
                    diagnostics.logRateLimited("wifi_captive_portal", "Hospital Wi-Fi requires portal authentication")
                }
                return
            }
            checkPairing()
            if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            ) {
                captivePortalNetwork = null
                handleNetworkAvailable()
            }
        }

        override fun onLost(network: Network) {
            if (captivePortalNetwork == network) captivePortalNetwork = null
            checkPairing()
        }
    }

    init {
        connectivityManager.registerDefaultNetworkCallback(networkCallback)
        viewModelScope.launch {
            playback.nowPlaying.collect { nowPlaying ->
                _ui.update { it.copy(nowPlaying = nowPlaying) }
            }
        }
        viewModelScope.launch {
            preferences.settings.collect { settings ->
                _ui.update {
                    it.copy(
                        settings = settings,
                        connected = it.connected && settings.paired && it.settings?.serverUrl == settings.serverUrl,
                        nightModeOverride = settings.nightModeOverride
                    )
                }
            }
        }
        viewModelScope.launch {
            preferences.settings.map { it.nightModeStartMinutes to it.nightModeEndMinutes }
                .distinctUntilChanged().collect { (start, end) ->
                    ReliabilityAlarmManager.scheduleNightBoundary(context, start, end)
                }
        }
        viewModelScope.launch {
            preferences.settings
                .map { it.serverUrl to it.paired }
                .distinctUntilChanged()
                .collectLatest { (_, paired) ->
                    _ui.update { it.copy(pairingCode = null, pairingOffline = false, message = "") }
                    if (paired) return@collectLatest
                    while (true) {
                        val activeCode = syncPairing()
                        withTimeoutOrNull(if (activeCode) 5_000L else 10_000L) { pairingChecks.receive() }
                    }
                }
        }
        viewModelScope.launch {
            while (true) {
                val settings = preferences.current()
                val quietHours = NightModePolicy.isQuietHours(
                    startMinutes = settings.nightModeStartMinutes,
                    endMinutes = settings.nightModeEndMinutes
                )
                val resetNightMode = !quietHours && settings.nightModeOverride
                if (resetNightMode) {
                    preferences.setNightModeOverride(false)
                }
                val volumeChanged = runCatching { volumeScheduleController.reconcile() }.getOrDefault(false)
                _ui.update { it.copy(quietHours = quietHours, timeZone = ZoneId.systemDefault().id) }
                if (resetNightMode || volumeChanged) {
                    runDeviceRequest { heartbeatRepository.send(playbackState = if (_ui.value.inCall) "CALLING" else "IDLE") }
                }
                delay(15_000)
            }
        }
        viewModelScope.launch {
            while (true) {
                val paired = preferences.current().paired
                if (paired) {
                    runDeviceRequest { syncRepository.syncNow() }
                    ScheduleAlarmManager.scheduleAll(context, database)
                }
                delay(60_000)
            }
        }
        viewModelScope.launch {
            while (true) {
                val settings = preferences.current()
                if (settings.paired && hasPairingNetwork()) {
                    val reachable = runDeviceRequest {
                        commandRepository.poll(
                            onIncomingCall = { callId -> _ui.update { it.copy(incomingCallId = callId) } },
                            onEndCall = { endCallLocally() }
                        )
                    }
                    _ui.update {
                        it.copy(connected = reachable && hasPairingNetwork() &&
                            it.settings?.deviceId == settings.deviceId && it.settings?.serverUrl == settings.serverUrl)
                    }
                }
                delay(2_000)
            }
        }
        viewModelScope.launch {
            while (true) {
                runDeviceRequest { heartbeatRepository.send(playbackState = if (_ui.value.inCall) "CALLING" else "IDLE") }
                delay(60_000)
            }
        }
    }

    private fun hasInternetNetwork(): Boolean {
        val network = connectivityManager.activeNetwork ?: return false
        return connectivityManager.getNetworkCapabilities(network)
            ?.let {
                it.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    it.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            } == true
    }

    private fun handleNetworkAvailable() {
        reconnectJob?.cancel()
        reconnectJob = viewModelScope.launch {
            delay(1_000)
            runDeviceRequest { syncRepository.syncNow() }
            runDeviceRequest { heartbeatRepository.send(playbackState = if (_ui.value.inCall) "CALLING" else "IDLE") }
        }
    }

    fun checkPairing() {
        if (!hasPairingNetwork()) {
            val message = if (captivePortalNetwork != null) "請先登入 Wi-Fi" else "請檢查 Wi-Fi，平板會自動重試"
            _ui.update { it.copy(connected = false, pairingCode = null, pairingOffline = true, message = message) }
        }
        pairingChecks.trySend(Unit)
    }

    fun retryPairing() {
        pairingRefreshRequested = true
        checkPairing()
    }

    private fun hasPairingNetwork(): Boolean {
        val network = connectivityManager.activeNetwork ?: return false
        val capabilities = connectivityManager.getNetworkCapabilities(network) ?: return false
        return !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL)
    }

    private suspend fun syncPairing(): Boolean {
        if (!hasPairingNetwork()) {
            val message = if (captivePortalNetwork != null) "請先登入 Wi-Fi" else "請檢查 Wi-Fi，平板會自動重試"
            _ui.update { it.copy(pairingCode = null, pairingOffline = true, message = message) }
            return false
        }
        return try {
            val refreshRequested = pairingRefreshRequested
            pairingRefreshRequested = false
            val code = withTimeout(15_000L) {
                pairingRepository.syncPairing(refreshRequested) {
                    _ui.update { it.copy(pairingCode = null, pairingOffline = false, message = "") }
                }
            }
            val online = hasPairingNetwork()
            val visibleCode = code?.takeIf { online && it.validUntilElapsedMs > SystemClock.elapsedRealtime() }
            _ui.update { it.copy(pairingCode = visibleCode, pairingOffline = !online, message = "") }
            visibleCode != null
        } catch (_: TimeoutCancellationException) {
            _ui.update { it.copy(pairingCode = null, pairingOffline = true, message = "連線逾時，平板會自動重試") }
            false
        } catch (error: CancellationException) {
            throw error
        } catch (error: Exception) {
            _ui.update { it.copy(pairingCode = null, pairingOffline = true, message = "無法連線到 AmahLink，平板會自動重試") }
            diagnostics.logRateLimited("pairing_sync_failed", error::class.java.simpleName)
            false
        }
    }

    private suspend fun runDeviceRequest(block: suspend () -> Unit): Boolean {
        return runCatching { block() }.onFailure { error ->
            if (error is CancellationException) throw error
            if (error is HttpException && error.code() == 401) {
                diagnostics.log("device_unpaired", "Credential revoked by dashboard")
                preferences.unpair()
                _ui.update { it.copy(incomingCallId = null, inCall = false, message = "") }
            } else {
                diagnostics.logRateLimited("device_request_failed", error.message ?: error::class.java.simpleName)
            }
        }.isSuccess
    }

    fun answerCall(callId: String) {
        if (callJob?.isActive == true && _ui.value.activeCallId == callId) return
        callJob?.cancel()
        callJob = viewModelScope.launch {
            if (!PresencePolicy.allowsAudio(preferences.current().presenceState)) {
                diagnostics.log("call_skipped", "Grandma is away from bed")
                _ui.update { it.copy(incomingCallId = null) }
                return@launch
            }
            _ui.update { it.copy(inCall = true, incomingCallId = null, activeCallId = callId) }
            diagnostics.log("call_answering", callId)
            var attempts = 0
            while (_ui.value.activeCallId == callId) {
                try {
                    webRtcCallController.answer(callId)
                    if (_ui.value.activeCallId != callId) break
                    diagnostics.log("call_reconnecting", "Call controller stopped; retrying")
                } catch (error: CancellationException) {
                    throw error
                } catch (error: Throwable) {
                    diagnostics.log("call_reconnecting", error.message ?: "Unknown call error")
                }
                attempts += 1
                delay((attempts.coerceAtMost(10) * 1_000L).coerceAtMost(10_000L))
            }
        }
    }

    fun endCall() {
        val callId = _ui.value.incomingCallId ?: _ui.value.activeCallId
        viewModelScope.launch {
            if (callId != null) runCatching { webRtcCallController.end(callId) }
            endCallLocally()
        }
    }

    private fun endCallLocally() {
        callJob?.cancel()
        callJob = null
        webRtcCallController.disconnect()
        _ui.update { it.copy(inCall = false, incomingCallId = null, activeCallId = null) }
    }

    fun playMedia(mediaAssetId: String) {
        viewModelScope.launch {
            if (PresencePolicy.allowsAudio(preferences.current().presenceState)) playback.playMediaAsset(mediaAssetId)
            else diagnostics.log("playback_skipped", "Grandma is away from bed")
        }
    }

    fun playPlaylist(playlistId: String) {
        viewModelScope.launch {
            if (PresencePolicy.allowsAudio(preferences.current().presenceState)) playback.playPlaylist(playlistId)
            else diagnostics.log("playback_skipped", "Grandma is away from bed")
        }
    }

    fun activePlayer() = playback.activePlayer()

    fun syncNow() {
        viewModelScope.launch { runCatching { syncRepository.syncNow() } }
    }

    fun openWifiSettings() {
        val action = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            Settings.Panel.ACTION_WIFI
        } else {
            Settings.ACTION_WIFI_SETTINGS
        }
        runCatching {
            context.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }.onFailure {
            viewModelScope.launch {
                diagnostics.log("wifi_settings_failed", it.message ?: "Unable to open Wi-Fi settings")
            }
        }
    }

    fun openHospitalLogin() {
        val chromeIntent = Intent(Intent.ACTION_MAIN).apply {
            component = ComponentName(
                "com.android.chrome",
                "org.chromium.chrome.browser.ChromeTabbedActivity"
            )
            addCategory(Intent.CATEGORY_LAUNCHER)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching {
            context.startActivity(chromeIntent)
        }.onFailure {
            viewModelScope.launch {
                diagnostics.log("hospital_login_failed", it.message ?: "Unable to open Chrome")
            }
        }
    }

    fun setServerUrl(url: String) {
        viewModelScope.launch { preferences.setServerUrl(url) }
    }

    fun setPresence(state: String) {
        viewModelScope.launch {
            preferences.setPresenceState(state)
            if (state == "AWAY") {
                playback.stop()
                endCallLocally()
            }
            diagnostics.log("presence_changed", state)
            runDeviceRequest {
                heartbeatRepository.sendPresence(state)
                diagnostics.log("presence_sent", state)
            }
        }
    }

    fun unpair() {
        if (_ui.value.rePairing) return
        _ui.update { it.copy(rePairing = true, rePairError = null) }
        viewModelScope.launch {
            try {
                val settings = preferences.current()
                settings.deviceToken?.let { token ->
                    try {
                        withTimeout(15_000L) { ApiFactory.create(settings.serverUrl).unpair("Bearer $token") }
                    } catch (error: HttpException) {
                        if (error.code() != 401) throw error
                    }
                }
                preferences.unpair()
                _ui.update { it.copy(adminOpen = false) }
                diagnostics.log("device_unpaired", "Unpaired from tablet settings")
            } catch (_: TimeoutCancellationException) {
                _ui.update { it.copy(rePairError = "Connection timed out. Reconnect and try again.") }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                _ui.update { it.copy(rePairError = "Couldn't re-pair. Check the connection and try again.") }
                diagnostics.log("unpair_failed", error::class.java.simpleName)
            } finally {
                _ui.update { it.copy(rePairing = false) }
            }
        }
    }

    fun toggleAdmin(open: Boolean) {
        _ui.update { it.copy(adminOpen = open) }
    }

    override fun onCleared() {
        callJob?.cancel()
        runCatching { connectivityManager.unregisterNetworkCallback(networkCallback) }
        webRtcCallController.disconnect()
        super.onCleared()
    }
}

@Composable
fun AmahTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = androidx.compose.material3.lightColorScheme(
            primary = Color(0xFF256A5B),
            background = Color(0xFFF8FAF7),
            surface = Color.White
        ),
        content = content
    )
}

@Composable
fun TabletApp(
    viewModel: TabletViewModel,
    wellness: WellnessViewState,
    onWellnessAction: (WellnessAction) -> Unit,
    refreshWellness: () -> Unit
) {
    val ui by viewModel.ui.collectAsState()
    val incomingCallId = ui.incomingCallId
    val blackout = ui.quietHours && !ui.nightModeOverride && ui.settings?.paired == true && !ui.inCall && incomingCallId == null
    val view = androidx.compose.ui.platform.LocalView.current
    LaunchedEffect(blackout) {
        val activity = view.context as? Activity
        activity?.window?.attributes = activity?.window?.attributes?.apply {
            screenBrightness = if (blackout) 0f else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
    }
    when {
        ui.inCall -> CallScreen(viewModel)
        incomingCallId != null -> IncomingCallScreen(incomingCallId, viewModel)
        ui.nowPlaying?.isVideo == true -> VideoPlaybackScreen(viewModel)
        blackout -> NightScreen()
        ui.settings?.paired == true -> HomeScreen(ui, viewModel, wellness, onWellnessAction, refreshWellness)
        else -> PairingScreen(ui, viewModel)
    }
}

@Composable
fun NightScreen() {
    Surface(modifier = Modifier.fillMaxSize(), color = Color.Black) {}
}

@Composable
private fun PairingScreen(ui: TabletUiState, viewModel: TabletViewModel) {
    val pairingCode = ui.pairingCode
    var expired by remember(pairingCode) { mutableStateOf(false) }
    LaunchedEffect(pairingCode) {
        if (pairingCode != null) {
            delay((pairingCode.validUntilElapsedMs - SystemClock.elapsedRealtime()).coerceAtLeast(0))
            expired = true
        }
    }
    val visibleCode = pairingCode?.takeIf { !expired && it.validUntilElapsedMs > SystemClock.elapsedRealtime() }
    Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFFF8FAF7)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center, modifier = Modifier.padding(32.dp)) {
            Text("AmahLink", fontSize = 42.sp, fontWeight = FontWeight.Bold, color = Color(0xFF256A5B))
            Spacer(Modifier.height(32.dp))
            if (ui.pairingOffline) {
                Text("Not connected to the internet", fontSize = 38.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            } else if (visibleCode != null) {
                Text(visibleCode.value, fontSize = 72.sp, fontWeight = FontWeight.Bold, letterSpacing = 10.sp)
            }
            Spacer(Modifier.height(20.dp))
            Text(
                when {
                    ui.pairingOffline -> ui.message.ifBlank { "平板會自動重試" }
                    visibleCode != null -> "請阿家在網頁輸入這個號碼"
                    else -> "正在取得配對碼…"
                },
                fontSize = 28.sp,
                textAlign = TextAlign.Center
            )
            Spacer(Modifier.height(20.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedButton(onClick = viewModel::retryPairing) { Text("Retry pairing · 重新配對") }
                if (ui.pairingOffline) {
                    OutlinedButton(onClick = viewModel::openWifiSettings) { Text("Wi-Fi") }
                }
            }
        }
    }
}

@Composable
fun HomeScreen(
    ui: TabletUiState,
    viewModel: TabletViewModel,
    wellness: WellnessViewState,
    onWellnessAction: (WellnessAction) -> Unit,
    refreshWellness: () -> Unit
) {
    var showWellness by remember { mutableStateOf(false) }
    var taps by remember { mutableIntStateOf(0) }
    var showPin by remember { mutableStateOf(false) }
    Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFFF4F6F2)) {
        Box(modifier = Modifier.fillMaxSize().padding(24.dp)) {
            Row(
                modifier = Modifier.fillMaxSize(),
                horizontalArrangement = Arrangement.spacedBy(24.dp)
            ) {
                PresenceButton(
                    modifier = Modifier.weight(1f).fillMaxSize(),
                    stateLabel = "ON",
                    symbol = "🛏",
                    label = "在床上",
                    translations = listOf("Ở trên giường", "Nasa kama", "Di tempat tidur"),
                    selected = ui.settings?.presenceState == "IN_BED",
                    color = Color(0xFF237A57),
                    onClick = { viewModel.setPresence("IN_BED") }
                )
                PresenceButton(
                    modifier = Modifier.weight(1f).fillMaxSize(),
                    stateLabel = "OFF",
                    symbol = "🚪",
                    label = "不在床上",
                    translations = listOf("Không ở trên giường", "Wala sa kama", "Tidak di tempat tidur"),
                    selected = ui.settings?.presenceState == "AWAY",
                    color = Color(0xFF9A5B20),
                    onClick = { viewModel.setPresence("AWAY") }
                )
            }
            Text(
                "♥",
                fontSize = 24.sp,
                color = if (ui.connected) Color(0xFF237A57) else Color(0xFF9B2C2C),
                modifier = Modifier.align(Alignment.TopCenter).clickable {
                    taps += 1
                    if (taps >= 5) showPin = true
                }
            )
            ui.nowPlaying?.takeUnless { it.isVideo }?.let { nowPlaying ->
                NowPlayingBanner(nowPlaying.title, Modifier.align(Alignment.TopCenter))
            }
            if (!ui.connected) {
                Text(
                    "Not connected to the internet",
                    color = Color(0xFF9B2C2C),
                    modifier = Modifier.align(Alignment.TopStart).background(Color(0xFFF4F6F2), RoundedCornerShape(8.dp)).padding(8.dp)
                )
            }
            Row(
                modifier = Modifier.align(Alignment.TopEnd),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(onClick = {
                    showWellness = true
                    refreshWellness()
                }) { Text("健康 · Health") }
                OutlinedButton(onClick = viewModel::openWifiSettings) { Text("Wi-Fi") }
                OutlinedButton(onClick = viewModel::openHospitalLogin) { Text("Chrome") }
            }
        }
    }
    if (showWellness) {
        WellnessDialog(
            snapshot = wellness.snapshot,
            onDismiss = { showWellness = false },
            status = wellness.status.ifBlank { null },
            actionLabel = wellness.action?.label,
            onAction = wellness.action?.let { action -> { onWellnessAction(action) } }
        )
    }
    if (showPin || ui.adminOpen) AdminDialog(ui, viewModel) { showPin = false }
}

@Composable
fun VideoPlaybackScreen(viewModel: TabletViewModel) {
    val player = viewModel.activePlayer()
    Surface(modifier = Modifier.fillMaxSize(), color = Color.Black) {
        if (player != null) {
            AndroidView(
                factory = { context ->
                    PlayerView(context).apply {
                        useController = false
                        setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING)
                        this.player = player
                    }
                },
                update = { it.player = player },
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}

@Composable
private fun NowPlayingBanner(title: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.fillMaxWidth(0.50f).padding(top = 8.dp),
        shape = RoundedCornerShape(8.dp),
        color = Color(0xEE1C241F),
        shadowElevation = 6.dp
    ) {
        Text(
            text = "♫  $title",
            color = Color.White,
            fontSize = 20.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp)
        )
    }
}

@Composable
@OptIn(ExperimentalFoundationApi::class)
private fun PresenceButton(
    modifier: Modifier,
    stateLabel: String,
    symbol: String,
    label: String,
    translations: List<String>,
    selected: Boolean,
    color: Color,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier.combinedClickable(
            role = Role.Button,
            onClick = {},
            onDoubleClick = onClick
        ),
        shape = RoundedCornerShape(16.dp),
        color = if (selected) color else Color.White
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
            modifier = Modifier.fillMaxSize().padding(16.dp)
        ) {
            val contentColor = if (selected) Color.White else Color(0xFF202621)
            Text(stateLabel, fontSize = 24.sp, fontWeight = FontWeight.Bold, color = contentColor)
            Text(symbol, fontSize = 88.sp)
            Spacer(Modifier.height(8.dp))
            Text(label, fontSize = 34.sp, fontWeight = FontWeight.Bold, color = contentColor)
            translations.forEach { translation ->
                Text(translation, fontSize = 19.sp, fontWeight = FontWeight.Medium, color = contentColor, textAlign = TextAlign.Center)
            }
            Text(if (selected) "✓" else "", fontSize = 30.sp, fontWeight = FontWeight.Bold, color = Color.White)
        }
    }
}

@Composable
fun AdminDialog(ui: TabletUiState, viewModel: TabletViewModel, onDismiss: () -> Unit) {
    var pin by remember { mutableStateOf("") }
    var unlocked by remember { mutableStateOf(false) }
    var confirmRePair by remember { mutableStateOf(false) }
    var serverUrl by remember(ui.settings?.serverUrl) { mutableStateOf(ui.settings?.serverUrl ?: "") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("AmahLink Settings") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (!unlocked) {
                    OutlinedTextField(value = pin, onValueChange = { pin = it }, label = { Text("PIN") })
                    Button(onClick = { unlocked = pin == (ui.settings?.adminPin ?: "2468") }) { Text("Unlock") }
                } else {
                    OutlinedTextField(value = serverUrl, onValueChange = { serverUrl = it }, label = { Text("Server URL") })
                    Button(onClick = { viewModel.setServerUrl(serverUrl) }) { Text("Save server") }
                    Button(onClick = { viewModel.syncNow() }) { Text("Manual sync") }
                    OutlinedButton(onClick = { confirmRePair = true }, enabled = ui.settings?.paired == true && !ui.rePairing) {
                        Text(if (ui.rePairing) "Re-pairing…" else "Re-pair device")
                    }
                    ui.rePairError?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                    Text("Device: ${ui.settings?.deviceId ?: "Not paired"}")
                    Text("App: ${BuildConfig.VERSION_NAME}")
                    Text("Kiosk: ${if (DedicatedDeviceManager.isDeviceOwner(androidx.compose.ui.platform.LocalContext.current)) "Device owner" else "Not provisioned"}")
                    Text("Night screen: ${formatMinutes(ui.settings?.nightModeStartMinutes ?: 1200)}-${formatMinutes(ui.settings?.nightModeEndMinutes ?: 525)} ${ui.timeZone}")
                }
            }
        },
        confirmButton = { Button(onClick = onDismiss) { Text("Close") } }
    )
    if (confirmRePair) {
        AlertDialog(
            onDismissRequest = { confirmRePair = false },
            title = { Text("Re-pair this tablet?") },
            text = { Text("This disconnects the current pairing. Enter the new code in the dashboard to reconnect.") },
            confirmButton = {
                Button(onClick = {
                    confirmRePair = false
                    viewModel.unpair()
                }) { Text("Re-pair") }
            },
            dismissButton = { OutlinedButton(onClick = { confirmRePair = false }) { Text("Cancel") } }
        )
    }
}

private fun formatMinutes(minutes: Int): String {
    val normalized = minutes.coerceIn(0, 1439)
    return "%02d:%02d".format(normalized / 60, normalized % 60)
}

@Composable
fun IncomingCallScreen(callId: String, viewModel: TabletViewModel) {
    var countdown by remember(callId) { mutableIntStateOf(5) }
    LaunchedEffect(callId) {
        while (countdown > 0) {
            delay(1000)
            countdown -= 1
        }
        viewModel.answerCall(callId)
    }
    Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFFF8FAF7)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center, modifier = Modifier.padding(32.dp)) {
            Text("阿家正在打電話", fontSize = 46.sp, fontWeight = FontWeight.Bold)
            Text(countdown.toString(), fontSize = 92.sp, fontWeight = FontWeight.Bold, color = Color(0xFF256A5B))
            Button(onClick = { viewModel.endCall() }, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB42318)), modifier = Modifier.size(width = 220.dp, height = 76.dp)) {
                Text("結束", fontSize = 32.sp)
            }
        }
    }
}

@Composable
fun CallScreen(viewModel: TabletViewModel) {
    Surface(modifier = Modifier.fillMaxSize(), color = Color.Black) {
        Box(Modifier.fillMaxSize()) {
            AndroidView(factory = { viewModel.webRtcCallController.remoteRenderer }, modifier = Modifier.fillMaxSize())
            AndroidView(factory = { viewModel.webRtcCallController.localRenderer }, modifier = Modifier.align(Alignment.TopEnd).padding(20.dp).size(220.dp, 140.dp))
            Button(
                onClick = { viewModel.endCall() },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB42318)),
                modifier = Modifier.align(Alignment.BottomCenter).padding(24.dp).size(width = 240.dp, height = 80.dp)
            ) { Text("結束", fontSize = 34.sp) }
        }
    }
}
