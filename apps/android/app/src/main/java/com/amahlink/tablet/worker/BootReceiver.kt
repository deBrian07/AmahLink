package com.amahlink.tablet.worker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.amahlink.tablet.playback.ScheduleAlarmManager

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            SyncWorker.schedule(context)
            HeartbeatWorker.schedule(context)
            SyncWorker.enqueue(context)
            ScheduleAlarmManager.restore(context)
        }
    }
}
