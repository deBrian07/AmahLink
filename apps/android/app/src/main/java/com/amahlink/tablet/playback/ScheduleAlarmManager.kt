package com.amahlink.tablet.playback

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.room.Room
import com.amahlink.tablet.MainActivity
import com.amahlink.tablet.data.local.AmahLinkDatabase
import com.amahlink.tablet.domain.ScheduleCalculator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

object ScheduleAlarmManager {
    const val ACTION_PLAY_SCHEDULE = "com.amahlink.tablet.PLAY_SCHEDULE"
    const val EXTRA_MEDIA_ASSET_ID = "mediaAssetId"
    const val EXTRA_PLAYLIST_ID = "playlistId"

    fun restore(context: Context) {
        CoroutineScope(Dispatchers.IO).launch {
            val db = Room.databaseBuilder(context, AmahLinkDatabase::class.java, "amahlink.db")
                .addMigrations(AmahLinkDatabase.MIGRATION_1_2)
                .build()
            try {
                scheduleAll(context, db)
            } finally {
                db.close()
            }
        }
    }

    suspend fun scheduleAll(context: Context, database: AmahLinkDatabase) {
        val alarmManager = context.getSystemService(AlarmManager::class.java)
        database.dao().enabledSchedules().forEach { schedule ->
            if (schedule.mediaAssetId == null && schedule.playlistId == null) return@forEach
            val next = ScheduleCalculator.nextOccurrence(schedule) ?: return@forEach
            val intent = Intent(context, MainActivity::class.java).apply {
                action = ACTION_PLAY_SCHEDULE
                putExtra(EXTRA_MEDIA_ASSET_ID, schedule.mediaAssetId)
                putExtra(EXTRA_PLAYLIST_ID, schedule.playlistId)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                schedule.id.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.toEpochMilli(), pendingIntent)
        }
    }
}
