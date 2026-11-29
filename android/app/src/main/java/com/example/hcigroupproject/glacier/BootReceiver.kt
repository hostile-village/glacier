package com.example.hcigroupproject.glacier

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Re-arms the app watcher after the device boots or the app is updated.
 *
 * The watcher is accountable-by-default: it starts on boot and stays on
 * until the user force-stops the app through the system settings — there is
 * no in-app kill switch. (Note: after a force-stop, Android refuses to run
 * any receiver until the app is manually opened once; that is a system
 * rule, not something the app can bypass.)
 *
 * The service itself tolerates missing special permissions: without "Usage
 * access" or "Display over other apps" granted it runs and simply stays
 * inert, so starting it at boot is always safe.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED -> AppWatcherService.start(context)
        }
    }
}