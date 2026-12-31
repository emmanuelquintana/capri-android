package io.github.emmanuelquintana.capri

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

/**
 * Every few hours, with the network on, even when Capri is off: a look at GitHub for a newer
 * release, and a system notification when there is one (Updater.checkInBackground, once per version).
 */
class UpdateJob : JobService() {
    override fun attachBaseContext(newBase: android.content.Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onStartJob(params: JobParameters): Boolean {
        Stats.maybePing(this) // (once a day at most, if allowed: Stats.kt)
        CapriVoice.keepFresh(this) // (1.17 audit) her phrases: retried here (on Wi-Fi, every few hours) if the first try found no network
        Agenda.plan(this) // (her next class or calendar reminder, in case its alarm got lost)
        // (1.15.7) the news: a notification (and her word, if her service is up) once each, from here too, with Capri off
        NewsWatch.check(this, force = true, onNew = { items -> CapriService.current?.newNews(items) })
        Updater.checkInBackground(this, force = true, done = { jobFinished(params, false) }) { r ->
            CapriService.current?.newRelease(r)
        }
        return true
    }

    override fun onStopJob(params: JobParameters) = true

    companion object {
        private const val ID = 4701

        /** Once is enough (it survives restarts); calling it again keeps the same job. */
        fun schedule(context: Context) {
            val js = context.getSystemService(JobScheduler::class.java) ?: return
            if (js.getPendingJob(ID) != null) return
            val job = JobInfo.Builder(ID, ComponentName(context, UpdateJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED) // (batería y datos: la revisión de versiones solo con wifi)
                .setPeriodic(Updater.CHECK_EVERY)
                .setPersisted(true)
                .build()
            runCatching { js.schedule(job) }.onFailure { Diag.add("W", "update job: ${it.message}") }
        }
    }
}
