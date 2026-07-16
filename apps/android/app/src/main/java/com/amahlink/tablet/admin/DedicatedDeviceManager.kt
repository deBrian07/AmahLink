package com.amahlink.tablet.admin

import android.Manifest
import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.provider.Settings
import com.amahlink.tablet.MainActivity

object DedicatedDeviceManager {
    fun admin(context: Context) = ComponentName(context, AmahDeviceAdminReceiver::class.java)

    fun isDeviceOwner(context: Context): Boolean {
        val manager = context.getSystemService(DevicePolicyManager::class.java)
        return manager.isDeviceOwnerApp(context.packageName)
    }

    fun configure(context: Context): Boolean {
        val manager = context.getSystemService(DevicePolicyManager::class.java)
        if (!manager.isDeviceOwnerApp(context.packageName)) return false

        val admin = admin(context)
        // A hard lock task disables Android Quick Settings. AmahLink is instead
        // the persistent Home app so Wi-Fi and captive-portal login remain usable.
        manager.setLockTaskPackages(admin, emptyArray())
        manager.setKeyguardDisabled(admin, true)
        manager.setStatusBarDisabled(admin, false)
        manager.setUninstallBlocked(admin, context.packageName, true)
        var pluggedInSources = BatteryManager.BATTERY_PLUGGED_AC or
            BatteryManager.BATTERY_PLUGGED_USB or
            BatteryManager.BATTERY_PLUGGED_WIRELESS
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pluggedInSources = pluggedInSources or BatteryManager.BATTERY_PLUGGED_DOCK
        }
        manager.setGlobalSetting(
            admin,
            Settings.Global.STAY_ON_WHILE_PLUGGED_IN,
            pluggedInSources.toString()
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            manager.setSystemSetting(
                admin,
                Settings.System.SCREEN_OFF_TIMEOUT,
                Int.MAX_VALUE.toString()
            )
        }
        manager.addPersistentPreferredActivity(
            admin,
            IntentFilter(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_DEFAULT)
                addCategory(Intent.CATEGORY_HOME)
            },
            ComponentName(context, MainActivity::class.java)
        )

        grantPermission(manager, admin, context, Manifest.permission.CAMERA)
        grantPermission(manager, admin, context, Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            grantPermission(manager, admin, context, Manifest.permission.POST_NOTIFICATIONS)
        }
        return true
    }

    fun exitHardKiosk(activity: Activity) {
        runCatching { activity.stopLockTask() }
    }

    private fun grantPermission(
        manager: DevicePolicyManager,
        admin: ComponentName,
        context: Context,
        permission: String
    ) {
        if (context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) return
        runCatching {
            manager.setPermissionGrantState(
                admin,
                context.packageName,
                permission,
                DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED
            )
        }
    }
}
