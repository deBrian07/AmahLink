package com.amahlink.tablet.worker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.amahlink.tablet.admin.DedicatedDeviceManager
import com.amahlink.tablet.playback.ScheduleAlarmManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_TIMEZONE_CHANGED) {
            HeartbeatWorker.enqueue(context)
            scheduleAlarms(context)
            return
        }
        if (intent.action in setOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED)) {
            runCatching { DedicatedDeviceManager.configure(context) }
            SyncWorker.schedule(context)
            HeartbeatWorker.schedule(context)
            WellnessWorker.schedule(context)
            SyncWorker.enqueue(context)
            ScheduleAlarmManager.restore(context)
            scheduleAlarms(context)
            val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            if (launchIntent != null) runCatching { context.startActivity(launchIntent) }
        }
    }

    private fun scheduleAlarms(context: Context) {
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                ReliabilityAlarmManager.scheduleConfigured(context)
            } finally {
                pending.finish()
            }
        }
    }
}
