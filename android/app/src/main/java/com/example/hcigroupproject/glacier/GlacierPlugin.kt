package com.example.hcigroupproject.glacier

import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "Glacier")
class GlacierPlugin : Plugin() {

    @PluginMethod
    fun getPlatformInfo(call: PluginCall) {
        val result = JSObject()
        result.put("platform", "android")
        result.put("sdkVersion", Build.VERSION.SDK_INT)
        result.put("model", Build.MODEL)
        call.resolve(result)
    }

    /** Starts the app-watching foreground service (no-op if already running). */
    @PluginMethod
    fun startWatcher(call: PluginCall) {
        AppWatcherService.start(context)
        val result = JSObject()
        result.put("started", true)
        call.resolve(result)
    }

    /** Honest permission/runtime state so the UI can render grant prompts. */
    @PluginMethod
    fun getWatcherStatus(call: PluginCall) {
        val result = JSObject()
        result.put("running", AppWatcherService.isRunning)
        result.put("overlayPermission", WatcherPermissions.canDrawOverlays(context))
        result.put("usageAccess", WatcherPermissions.usageAccessGranted(context))
        call.resolve(result)
    }

    /** Deep-links to the "Display over other apps" grant screen. */
    @PluginMethod
    fun openOverlaySettings(call: PluginCall) {
        val opened = WatcherPermissions.openOverlaySettings(context)
        val result = JSObject()
        result.put("opened", opened)
        call.resolve(result)
    }

    /** Deep-links to the "Usage access" grant screen. */
    @PluginMethod
    fun openUsageAccessSettings(call: PluginCall) {
        val opened = WatcherPermissions.openUsageAccessSettings(context)
        val result = JSObject()
        result.put("opened", opened)
        call.resolve(result)
    }
}