package com.amahlink.tablet

import android.Manifest
import android.content.Context
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.room.Room
import com.amahlink.tablet.data.AppSettings
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.local.AmahLinkDatabase
import com.amahlink.tablet.playback.PlaybackController
import com.amahlink.tablet.playback.ScheduleAlarmManager
import com.amahlink.tablet.playback.WebRtcCallController
import com.amahlink.tablet.sync.CommandRepository
import com.amahlink.tablet.sync.Diagnostics
import com.amahlink.tablet.sync.HeartbeatRepository
import com.amahlink.tablet.sync.PairingRepository
import com.amahlink.tablet.sync.SyncRepository
import com.amahlink.tablet.worker.HeartbeatWorker
import com.amahlink.tablet.worker.SyncWorker
import dagger.hilt.android.AndroidEntryPoint
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class TabletUiState(
    val settings: AppSettings? = null,
    val pairingCode: String? = null,
    val connected: Boolean = false,
    val message: String = "",
    val incomingCallId: String? = null,
    val inCall: Boolean = false,
    val adminOpen: Boolean = false
)

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private val viewModel: TabletViewModel by viewModels()
    private val permissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        permissionLauncher.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS))
        SyncWorker.schedule(this)
        HeartbeatWorker.schedule(this)
        handleIntent()
        setContent {
            AmahTheme {
                TabletApp(viewModel)
            }
        }
    }

    override fun onNewIntent(intent: android.content.Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent()
    }

    private fun handleIntent() {
        if (intent?.action == ScheduleAlarmManager.ACTION_PLAY_SCHEDULE) {
            intent.getStringExtra(ScheduleAlarmManager.EXTRA_MEDIA_ASSET_ID)?.let { viewModel.playMedia(it) }
        }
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
    private val diagnostics: Diagnostics
) : ViewModel() {
    private val _ui = MutableStateFlow(TabletUiState())
    val ui: StateFlow<TabletUiState> = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            preferences.settings.collect { settings ->
                _ui.update { it.copy(settings = settings, connected = settings.paired) }
                if (!settings.paired) startPairing()
            }
        }
        viewModelScope.launch {
            while (true) {
                val paired = preferences.current().paired
                if (paired) {
                    runCatching { syncRepository.syncNow() }
                    ScheduleAlarmManager.scheduleAll(context, database)
                } else {
                    runCatching { pairingRepository.pollPairing() }
                }
                delay(60_000)
            }
        }
        viewModelScope.launch {
            while (true) {
                runCatching { commandRepository.poll { callId -> _ui.update { it.copy(incomingCallId = callId) } } }
                delay(2_000)
            }
        }
        viewModelScope.launch {
            while (true) {
                runCatching { heartbeatRepository.send(playbackState = if (_ui.value.inCall) "CALLING" else "IDLE") }
                delay(60_000)
            }
        }
    }

    private suspend fun startPairing() {
        runCatching { pairingRepository.ensurePairingSession() }
            .onSuccess { code -> _ui.update { it.copy(pairingCode = code, message = "等待爸爸配對") } }
            .onFailure { error -> _ui.update { it.copy(message = error.message ?: "Pairing unavailable") } }
    }

    fun answerCall(callId: String) {
        viewModelScope.launch {
            _ui.update { it.copy(inCall = true, incomingCallId = null) }
            diagnostics.log("call_answering", callId)
            runCatching { webRtcCallController.answer(callId) }
            _ui.update { it.copy(inCall = false) }
        }
    }

    fun endCall() {
        val callId = _ui.value.incomingCallId
        viewModelScope.launch {
            if (callId != null) runCatching { webRtcCallController.end(callId) }
            _ui.update { it.copy(inCall = false, incomingCallId = null) }
        }
    }

    fun playMedia(mediaAssetId: String) {
        viewModelScope.launch { playback.playMediaAsset(mediaAssetId) }
    }

    fun syncNow() {
        viewModelScope.launch { runCatching { syncRepository.syncNow() } }
    }

    fun setServerUrl(url: String) {
        viewModelScope.launch { preferences.setServerUrl(url) }
    }

    fun setPresence(state: String) {
        viewModelScope.launch {
            preferences.setPresenceState(state)
            diagnostics.log("presence_changed", state)
            runCatching { heartbeatRepository.send(playbackState = if (_ui.value.inCall) "CALLING" else "IDLE") }
        }
    }

    fun unpair() {
        viewModelScope.launch { preferences.unpair() }
    }

    fun toggleAdmin(open: Boolean) {
        _ui.update { it.copy(adminOpen = open) }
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
fun TabletApp(viewModel: TabletViewModel) {
    val ui by viewModel.ui.collectAsState()
    val incomingCallId = ui.incomingCallId
    when {
        ui.inCall -> CallScreen(viewModel)
        incomingCallId != null -> IncomingCallScreen(incomingCallId, viewModel)
        ui.settings?.paired == true -> HomeScreen(ui, viewModel)
        else -> PairingScreen(ui)
    }
}

@Composable
fun PairingScreen(ui: TabletUiState) {
    Surface(modifier = Modifier.fillMaxSize(), color = Color(0xFFF8FAF7)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center, modifier = Modifier.padding(32.dp)) {
            Text("AmahLink", fontSize = 42.sp, fontWeight = FontWeight.Bold, color = Color(0xFF256A5B))
            Spacer(Modifier.height(32.dp))
            Text(ui.pairingCode ?: "------", fontSize = 72.sp, fontWeight = FontWeight.Bold, letterSpacing = 10.sp)
            Spacer(Modifier.height(20.dp))
            Text("請爸爸在網頁輸入這個號碼", fontSize = 28.sp, textAlign = TextAlign.Center)
            if (ui.message.isNotBlank()) Text(ui.message, modifier = Modifier.padding(top = 20.dp), color = Color(0xFF66736B))
        }
    }
}

@Composable
fun HomeScreen(ui: TabletUiState, viewModel: TabletViewModel) {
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
                    symbol = "🛏",
                    label = "在床上",
                    selected = ui.settings?.presenceState == "IN_BED",
                    color = Color(0xFF237A57),
                    onClick = { viewModel.setPresence("IN_BED") }
                )
                PresenceButton(
                    modifier = Modifier.weight(1f).fillMaxSize(),
                    symbol = "🚪",
                    label = "不在床上",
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
        }
    }
    if (showPin || ui.adminOpen) AdminDialog(ui, viewModel) { showPin = false }
}

@Composable
private fun PresenceButton(
    modifier: Modifier,
    symbol: String,
    label: String,
    selected: Boolean,
    color: Color,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(containerColor = if (selected) color else Color.White)
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Text(symbol, fontSize = 104.sp)
            Spacer(Modifier.height(16.dp))
            Text(label, fontSize = 40.sp, fontWeight = FontWeight.Bold, color = if (selected) Color.White else Color(0xFF202621))
            Text(if (selected) "✓" else "", fontSize = 44.sp, fontWeight = FontWeight.Bold, color = Color.White)
        }
    }
}

@Composable
fun AdminDialog(ui: TabletUiState, viewModel: TabletViewModel, onDismiss: () -> Unit) {
    var pin by remember { mutableStateOf("") }
    var unlocked by remember { mutableStateOf(false) }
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
                    OutlinedButton(onClick = { viewModel.unpair() }) { Text("Unpair device") }
                    Text("Device: ${ui.settings?.deviceId ?: "Not paired"}")
                    Text("App: ${BuildConfig.VERSION_NAME}")
                }
            }
        },
        confirmButton = { Button(onClick = onDismiss) { Text("Close") } }
    )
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
            Text("爸爸正在打電話", fontSize = 46.sp, fontWeight = FontWeight.Bold)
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
