package io.github.emmanuelquintana.capri

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Settings

/** "Start with Windows" in her menu, on a phone: she comes back when it starts. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_REVIVE) { Watchdog.revive(context); return }
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        UpdateJob.schedule(context) // her look for new versions, every few hours
        Agenda.plan(context) // your classes and your calendar: her next reminder (alarms don't survive a restart)
        Sleep.resume(context) // (1.11.0) her sleep mode's alarm, set again
        Weekly.plan(context) // (Weekly.kt) «Tu semana»: the Sunday note's alarm, set again
        val wanted = Store(context).configFlag("startOnBoot", false)
        Watchdog.schedule(context)
        if (wanted && Settings.canDrawOverlays(context)) CapriService.start(context)
    }

    companion object { const val ACTION_REVIVE = "capri.REVIVE" }
}
