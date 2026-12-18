package com.amahlink.tablet.wellness

import android.content.Intent
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.worker.WellnessWorker
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

class WellnessController(private val activity: ComponentActivity) {
    private val repository = WellnessRepository(activity.applicationContext)
    private val preferences = Preferences(activity.applicationContext)
    private val refreshes = Channel<Unit>(Channel.CONFLATED)
    private val _state = MutableStateFlow(WellnessViewState())
    val state = _state.asStateFlow()

    private val permissionLauncher = activity.registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { refresh() }

    fun start() {
        WellnessWorker.schedule(activity)
        activity.lifecycleScope.launch {
            activity.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                while (true) {
                    refreshReadings()
                    withTimeoutOrNull(5 * 60_000L) { refreshes.receive() }
                }
            }
        }
    }

    fun refresh() {
        refreshes.trySend(Unit)
    }

    fun act(action: WellnessAction) {
        when (action) {
            WellnessAction.HEALTH_CONNECT -> openPlayStore(WellnessRepository.HEALTH_CONNECT_PACKAGE)
            WellnessAction.GOOGLE_HEALTH -> {
                val launch = activity.packageManager.getLaunchIntentForPackage(WellnessRepository.FITBIT_PACKAGE)
                if (launch != null) activity.startActivity(launch) else openPlayStore(WellnessRepository.FITBIT_PACKAGE)
            }
            WellnessAction.PERMISSIONS -> activity.lifecycleScope.launch {
                try {
                    val access = repository.access()
                    val missing = access?.let { it.requested - it.granted }.orEmpty()
                    if (missing.isNotEmpty()) permissionLauncher.launch(missing) else refresh()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    _state.value = _state.value.copy(status = "Open Health Connect in Android Settings to allow AmahLink access.")
                }
            }
            WellnessAction.REFRESH -> refresh()
        }
    }

    private fun openPlayStore(packageName: String) {
        val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$packageName"))
        val web = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$packageName"))
        if (runCatching { activity.startActivity(market) }.isFailure) {
            runCatching { activity.startActivity(web) }
        }
    }

    private suspend fun refreshReadings() {
        try {
            val settings = preferences.current()
            if (!settings.paired) {
                _state.value = WellnessViewState(status = "Pair this tablet with the family dashboard first.")
                return
            }
            val access = repository.access()
            if (access == null) {
                val canUpdate = repository.sdkStatus == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED
                _state.value = WellnessViewState(
                    status = if (canUpdate) "Install or update Health Connect to share Fitbit readings."
                        else "Health Connect is unavailable on this tablet.",
                    action = if (canUpdate) WellnessAction.HEALTH_CONNECT else null
                )
                return
            }
            if (!access.hasReadAccess) {
                _state.value = WellnessViewState(
                    status = "Allow AmahLink to read sleep, heart rate, and steps and share them with your paired family dashboard.",
                    action = WellnessAction.PERMISSIONS
                )
                return
            }
            val data = repository.read(access)
            val missing = access.requested - access.granted
            if (!data.hasReadings) {
                _state.value = WellnessViewState(
                    status = "Pair your Fitbit in Google Health. In Partner apps, set up Health Connect and allow Google Health to write heart rate, sleep, and steps.",
                    action = WellnessAction.GOOGLE_HEALTH
                )
                return
            }
            val snapshot = data.toViewSnapshot()
            val accessStatus = when {
                missing.isNotEmpty() -> "Some health permissions are off. Allow them to share more readings or sync in the background."
                !access.backgroundSupported -> "This tablet checks for readings while AmahLink is on screen."
                else -> null
            }
            val nextAction = if (missing.isEmpty()) WellnessAction.REFRESH else WellnessAction.PERMISSIONS
            _state.value = WellnessViewState(snapshot, accessStatus.orEmpty(), nextAction)
            try {
                repository.upload(settings, data)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                _state.value = WellnessViewState(snapshot, "Readings are on this tablet. Dashboard sync will retry.", nextAction)
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: SecurityException) {
            _state.value = WellnessViewState(status = "Check AmahLink's permissions in Health Connect.", action = WellnessAction.PERMISSIONS)
        } catch (_: Exception) {
            _state.value = _state.value.copy(status = "Couldn’t check for new readings. AmahLink will retry.")
        }
    }
}
