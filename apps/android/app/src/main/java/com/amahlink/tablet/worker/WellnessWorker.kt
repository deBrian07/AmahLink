package com.amahlink.tablet.worker

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.wellness.WellnessRepository
import java.io.IOException
import java.util.concurrent.TimeUnit
import retrofit2.HttpException

class WellnessWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val settings = Preferences(applicationContext).current()
        if (!settings.paired) return Result.success()
        val repository = WellnessRepository(applicationContext)
        return try {
            val access = repository.access()
            if (access?.hasReadAccess == true && access.backgroundGranted) {
                repository.upload(settings, repository.read(access))
            }
            Result.success()
        } catch (_: SecurityException) {
            // Health Connect grants can change while a read is in flight.
            Result.success()
        } catch (_: IOException) {
            Result.retry()
        } catch (error: HttpException) {
            if (error.code() >= 500 || error.code() == 429) Result.retry() else Result.success()
        } catch (_: IllegalStateException) {
            Result.retry()
        }
    }

    companion object {
        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<WellnessWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context)
                .enqueueUniquePeriodicWork("wellness", ExistingPeriodicWorkPolicy.KEEP, request)
        }
    }
}
