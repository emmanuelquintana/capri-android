package io.github.emmanuelquintana.capri

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Settings

/** "Start with Windows" in her menu, on a phone: she comes back when it starts. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_REVIVE) { Watchdog.revive(context); return }
        // (1.17) a new time zone: her reminders («todos los días a las 8») are worked out again by the wall clock
        if (intent.action == Intent.ACTION_TIMEZONE_CHANGED) { Agenda.plan(context); return }
        if (intent.action != Intent.ACTION_BOOT_COMPLETED && intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
        UpdateJob.schedule(context) // her look for new versions, every few hours
        Agenda.plan(context) // your classes and your calendar: her next reminder (alarms don't survive a restart)
        Threads.make { WatchTalk.refresh(context.applicationContext) }.start() // (1.18) her notification for the watch, if you turned it on (it doesn't survive a restart)
        Sleep.resume(context) // (1.11.0) her sleep mode's alarm, set again
        Weekly.plan(context) // (Weekly.kt) «Tu semana»: the Sunday note's alarm, set again
        val wanted = Store(context).configFlag("startOnBoot", false)
        Watchdog.schedule(context)
        // (1.16) an app update kills her process, and nothing brought her back until the 15-min watchdog job:
        // if she was running, she comes back right away (Watchdog.revive checks wanted, the permission, and that she's not up)
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED && Watchdog.wanted(context)) Watchdog.revive(context)
        else if (wanted && Settings.canDrawOverlays(context)) CapriService.start(context)
    }

    companion object { const val ACTION_REVIVE = "capri.REVIVE" }
}
