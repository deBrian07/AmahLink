package com.amahlink.tablet.admin

import android.content.Context
import com.amahlink.tablet.data.Preferences
import com.amahlink.tablet.domain.DailyWindowPolicy
import dagger.hilt.android.qualifiers.ApplicationContext
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class VolumeScheduleController @Inject constructor(
    @ApplicationContext private val context: Context,
    private val preferences: Preferences
) {
    suspend fun configure(enabled: Boolean, startMinutes: Int, endMinutes: Int, level: Double) {
        val wasActive = preferences.current().volumeScheduleActive
        preferences.setVolumeSchedule(enabled, startMinutes, endMinutes, level)
        val isInsideWindow = enabled && DailyWindowPolicy.isActive(
            startMinutes = startMinutes,
            endMinutes = endMinutes
        )
        if (wasActive && isInsideWindow) {
            SystemControls.setVolume(context, level)
            return
        }
        reconcile()
    }

    suspend fun reconcile(): Boolean {
        val settings = preferences.current()
        val shouldBeActive = settings.volumeScheduleEnabled && DailyWindowPolicy.isActive(
            startMinutes = settings.volumeScheduleStartMinutes,
            endMinutes = settings.volumeScheduleEndMinutes
        )
        if (shouldBeActive && !settings.volumeScheduleActive) {
            val previous = SystemControls.currentVolume(context)
            preferences.setVolumeScheduleRuntime(active = true, previousLevel = previous)
            try {
                SystemControls.setVolume(context, settings.volumeScheduleLevel)
            } catch (error: Throwable) {
                preferences.setVolumeScheduleRuntime(active = false)
                throw error
            }
            return true
        }
        if (!shouldBeActive && settings.volumeScheduleActive) {
            SystemControls.setVolume(context, settings.volumeSchedulePreviousLevel)
            preferences.setVolumeScheduleRuntime(active = false)
            return true
        }
        return false
    }
}
