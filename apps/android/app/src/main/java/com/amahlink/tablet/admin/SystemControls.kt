package com.amahlink.tablet.admin

import android.app.admin.DevicePolicyManager
import android.content.Context
import android.media.AudioManager
import android.os.Build
import android.provider.Settings
import kotlin.math.roundToInt

object SystemControls {
    private const val MIN_BRIGHTNESS = 0.05
    private val volumeStreams = intArrayOf(
        AudioManager.STREAM_MUSIC,
        AudioManager.STREAM_VOICE_CALL,
        AudioManager.STREAM_SYSTEM
    )

    fun setVolume(context: Context, normalized: Double) {
        require(normalized in 0.0..1.0) { "Volume must be between 0 and 1" }
        val audio = context.getSystemService(AudioManager::class.java)
        volumeStreams.forEach { stream ->
            val maximum = audio.getStreamMaxVolume(stream)
            if (maximum > 0) {
                audio.setStreamVolume(stream, normalizedIndex(normalized, maximum), 0)
            }
        }
    }

    fun currentVolume(context: Context): Double {
        val audio = context.getSystemService(AudioManager::class.java)
        val maximum = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        return if (maximum <= 0) 0.0 else audio.getStreamVolume(AudioManager.STREAM_MUSIC).toDouble() / maximum
    }

    fun setBrightness(context: Context, normalized: Double) {
        require(normalized in MIN_BRIGHTNESS..1.0) { "Brightness must be between 0.05 and 1" }
        val value = normalizedIndex(normalized, 255).coerceAtLeast(1).toString()
        val devicePolicy = context.getSystemService(DevicePolicyManager::class.java)
        when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && devicePolicy.isDeviceOwnerApp(context.packageName) -> {
                val admin = DedicatedDeviceManager.admin(context)
                devicePolicy.setSystemSetting(admin, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL.toString())
                devicePolicy.setSystemSetting(admin, Settings.System.SCREEN_BRIGHTNESS, value)
            }
            Settings.System.canWrite(context) -> {
                Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
                check(Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, value.toInt())) {
                    "Android rejected the brightness change"
                }
            }
            else -> error("System brightness permission is not enabled")
        }
    }

    fun currentBrightness(context: Context): Double {
        val value = Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 178)
        return value.coerceIn(0, 255).toDouble() / 255
    }

    internal fun normalizedIndex(normalized: Double, maximum: Int): Int =
        (normalized.coerceIn(0.0, 1.0) * maximum).roundToInt().coerceIn(0, maximum)
}
