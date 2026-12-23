package io.github.emmanuelquintana.capri

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.app.Notification

/**
 * (1.15, «se me cierra después de un rato») Some phones stop her service (a swipe in the recent apps, the battery
 * saver, memory) and she simply stays gone until you open the app. Here she remembers that you wanted her on
 * (and only a real «Salir» turns that off), and a job every 15 minutes brings her back. Android 12+ may refuse to
 * start her from the background: then a notification says so and one tap brings her back.
 */
object Watchdog {
    private const val PREFS = "watchdog"
    private const val JOB_ID = 4702
    private const val CHANNEL = "capri-back"
    private const val NOTE_ID = 7

    fun wanted(c: Context): Boolean = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("wanted", false)

    fun setWanted(c: Context, on: Boolean) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("wanted", on).apply()
        if (on) runCatching { c.getSystemService(NotificationManager::class.java)?.cancel(NOTE_ID) }
    }

    fun schedule(c: Context) {
        val js = c.getSystemService(JobScheduler::class.java) ?: return
        if (js.getPendingJob(JOB_ID) != null) return
        val job = JobInfo.Builder(JOB_ID, ComponentName(c, WatchdogJob::class.java))
            .setPeriodic(15 * 60 * 1000L)
            .setPersisted(true)
            .build()
        runCatching { js.schedule(job) }.onFailure { Diag.add("W", "watchdog job: ${it.message}") }
    }

    /** Wanted, allowed and not running: start her, or say how if Android won't let the app do it. */
    fun revive(c: Context) {
        if (CapriService.running || !wanted(c) || !Settings.canDrawOverlays(c)) return
        // (1.16) the alarm of a swipe fires 3 s later: if «Salir» came meanwhile, wanted is already false (above)
        Diag.add("I", "watchdog: she was closed, bringing her back")
        try {
            CapriService.start(c.applicationContext)
        } catch (e: Exception) {
            Diag.add("W", "watchdog: Android refused to start her (${e.javaClass.simpleName}), notification instead")
            notify(c)
        }
    }

    /** Swiped away from the recent apps: a short alarm to start her again. */
    fun comeBackSoon(c: Context) {
        val am = c.getSystemService(AlarmManager::class.java) ?: return
        val pi = PendingIntent.getBroadcast(c, 77, Intent(c, BootReceiver::class.java).setAction(BootReceiver.ACTION_REVIVE),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        runCatching { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 3000, pi) }
    }

    /** (1.16) «Salir»: the short alarm of a swipe from the recent apps must not bring her back after it. */
    fun cancelComeBack(c: Context) {
        val am = c.getSystemService(AlarmManager::class.java) ?: return
        val pi = PendingIntent.getBroadcast(c, 77, Intent(c, BootReceiver::class.java).setAction(BootReceiver.ACTION_REVIVE),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        runCatching { am.cancel(pi) }
        runCatching { c.getSystemService(NotificationManager::class.java)?.cancel(NOTE_ID) }
    }

    private fun notify(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.channel_name), NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(c, 78, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(c.getString(R.string.watchdog_closed)).setContentIntent(open).setAutoCancel(true).build()
        runCatching { nm.notify(NOTE_ID, n) }
    }

    /** Whether «Modo ligero» was turned on by herself (learnFromExit), so the startup popup can say so. */
    fun autoLite(c: Context): Boolean = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("lite", false)
    /** She picked a mode by hand: the «put on by itself» mark no longer applies. */
    fun clearAutoLite(c: Context) { c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("lite", false).apply() }

    /**
     * Why Android closed her last times (API 30+). Memory or a crash twice in 12 hours on a modest phone (Perf.modest)
     * left on «Automático»: «Modo ligero» turns on by itself (once), which draws her with fewer pixels and uses less memory.
     * Flagships are never moved to lite: a crash there is a bug, not a speed problem.
     */
    fun learnFromExit(c: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        runCatching {
            val now = System.currentTimeMillis()
            val bad = c.getSystemService(ActivityManager::class.java)?.getHistoricalProcessExitReasons(c.packageName, 0, 6)?.count {
                now - it.timestamp < 12 * 3600_000L && (it.reason == android.app.ApplicationExitInfo.REASON_LOW_MEMORY ||
                    it.reason == android.app.ApplicationExitInfo.REASON_CRASH_NATIVE || it.reason == android.app.ApplicationExitInfo.REASON_CRASH ||
                    it.reason == android.app.ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE || it.reason == android.app.ApplicationExitInfo.REASON_SIGNALED)
            } ?: 0
            val p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (bad >= 2 && !p.getBoolean("lite", false) && Perf.mode(c) == "auto" && !Perf.lite(c) && Perf.modest(c)) {
                p.edit().putBoolean("lite", true).apply()
                CapriSettings.set(c, "perfMode", "lite")
                Diag.add("W", "closed $bad times lately by the system: «Modo ligero» turned on by itself")
            }
        }
    }
}

class WatchdogJob : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        Watchdog.revive(this)
        return false
    }

    override fun onStopJob(params: JobParameters) = false
}
