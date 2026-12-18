package com.amahlink.tablet.worker

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.amahlink.tablet.MainActivity
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.domain.NightModePolicy

object ReliabilityAlarmManager {
    const val ACTION_WATCHDOG = "com.amahlink.tablet.WATCHDOG"
    const val ACTION_NIGHT_BOUNDARY = "com.amahlink.tablet.NIGHT_BOUNDARY"
    private const val WATCHDOG_INTERVAL_MS = 15 * 60 * 1_000L

    fun schedule(
        context: Context,
        startMinutes: Int = NightModePolicy.defaultStartMinutes,
        endMinutes: Int = NightModePolicy.defaultEndMinutes
    ) {
        scheduleActivity(context, ACTION_WATCHDOG, System.currentTimeMillis() + WATCHDOG_INTERVAL_MS, 9101)
        scheduleNightBoundary(context, startMinutes, endMinutes)
    }

    suspend fun scheduleConfigured(context: Context) {
        val settings = Preferences(context.applicationContext).current()
        schedule(context, settings.nightModeStartMinutes, settings.nightModeEndMinutes)
    }

    fun scheduleNightBoundary(context: Context, startMinutes: Int, endMinutes: Int) {
        val next = NightModePolicy.nextBoundary(startMinutes = startMinutes, endMinutes = endMinutes)
        scheduleActivity(context, ACTION_NIGHT_BOUNDARY, next.toEpochMilli(), 9102)
    }

    private fun scheduleActivity(context: Context, action: String, atMillis: Long, requestCode: Int) {
        val alarmManager = context.getSystemService(AlarmManager::class.java)
        val intent = Intent(context, MainActivity::class.java).apply {
            this.action = action
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()) {
            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis, pendingIntent)
        } else {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis, pendingIntent)
        }
    }
}
