package com.amahlink.tablet.admin

import android.Manifest
import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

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
        manager.setLockTaskPackages(admin, arrayOf(context.packageName))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            manager.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
        }
        manager.setKeyguardDisabled(admin, true)
        manager.setStatusBarDisabled(admin, true)
        manager.setUninstallBlocked(admin, context.packageName, true)

        grantPermission(manager, admin, context, Manifest.permission.CAMERA)
        grantPermission(manager, admin, context, Manifest.permission.RECORD_AUDIO)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            grantPermission(manager, admin, context, Manifest.permission.POST_NOTIFICATIONS)
        }
        return true
    }

    fun enterKiosk(activity: Activity) {
        val manager = activity.getSystemService(DevicePolicyManager::class.java)
        if (!manager.isLockTaskPermitted(activity.packageName)) return
        runCatching { activity.startLockTask() }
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
