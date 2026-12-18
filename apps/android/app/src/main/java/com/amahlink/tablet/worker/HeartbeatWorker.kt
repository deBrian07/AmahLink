package com.amahlink.tablet.worker

import android.content.Context
import androidx.room.Room
import androidx.work.CoroutineWorker
import androidx.work.BackoffPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.data.local.AmahLinkDatabase
import com.amahlink.tablet.sync.HeartbeatRepository
import java.util.concurrent.TimeUnit

class HeartbeatWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val db = Room.databaseBuilder(applicationContext, AmahLinkDatabase::class.java, "amahlink.db")
            .addMigrations(AmahLinkDatabase.MIGRATION_1_2)
            .build()
        return try {
            HeartbeatRepository(applicationContext, Preferences(applicationContext), db.dao()).send()
            Result.success()
        } catch (_: Throwable) {
            Result.retry()
        } finally {
            db.close()
        }
    }

    companion object {
        fun enqueue(context: Context) {
            val request = OneTimeWorkRequestBuilder<HeartbeatWorker>()
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork("heartbeat-immediate", ExistingWorkPolicy.REPLACE, request)
        }

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<HeartbeatWorker>(15, TimeUnit.MINUTES)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork("heartbeat", ExistingPeriodicWorkPolicy.UPDATE, request)
        }
    }
}
