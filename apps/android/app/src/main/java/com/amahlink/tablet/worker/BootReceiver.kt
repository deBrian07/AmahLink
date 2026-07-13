package com.amahlink.tablet.worker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.amahlink.tablet.admin.DedicatedDeviceManager
import com.amahlink.tablet.playback.ScheduleAlarmManager

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action in setOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED)) {
            runCatching { DedicatedDeviceManager.configure(context) }
            SyncWorker.schedule(context)
            HeartbeatWorker.schedule(context)
            SyncWorker.enqueue(context)
            ScheduleAlarmManager.restore(context)
            ReliabilityAlarmManager.schedule(context)
            val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            if (launchIntent != null) runCatching { context.startActivity(launchIntent) }
        }
    }
}
