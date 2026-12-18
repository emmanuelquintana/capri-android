package io.github.emmanuelquintana.capri

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews
import java.util.Date

/**
 * "Pomodoro de Capri": a 2x1 on your home screen. What's on now (your activity, its focus or break block) with a
 * countdown the phone counts itself (a Chronometer: no refresh needed until the next change), and two buttons,
 * "Empezar" (the last kind you started, 25 and 5) and "Parar". With nothing on: "Listo para enfocarte" and your next
 * programmed activity. Agenda.kt redraws it wherever an activity starts, changes block or ends (Agenda.run).
 * The taps go to [Tap], a receiver only this app can reach.
 */
class PomodoroWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = update(context)

    /** A tap on one of its buttons, from its PendingIntents only (not exported). */
    class Tap : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val app = context.applicationContext
            when (intent.getStringExtra(EXTRA_DO)) {
                "start" -> if (!Agenda.rushing(app)) Agenda.startNow(app, Agenda.lastKind(app))
                "stop" -> Agenda.stopNow(app)
            }
            update(app)
        }
    }

    companion object {
        private const val EXTRA_DO = "do"

        private fun tap(context: Context, what: String, code: Int) = PendingIntent.getBroadcast(
            context, 780 + code,
            Intent(context, Tap::class.java).putExtra(EXTRA_DO, what),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        /** Redrawn as the activities are: what's on (its phase, a countdown to the next change), or the next one. */
        fun update(context: Context) {
            val app = context.applicationContext
            val manager = AppWidgetManager.getInstance(app) ?: return
            val ids = runCatching { manager.getAppWidgetIds(ComponentName(app, PomodoroWidget::class.java)) }.getOrNull() ?: return
            if (ids.isEmpty()) return
            val ctx = Lang.wrap(app)
            val now = System.currentTimeMillis()
            val v = RemoteViews(app.packageName, R.layout.widget_pomodoro)
            val on = Agenda.current(ctx, now)
            if (on != null) {
                v.setTextViewText(R.id.wp_title, on.name)
                v.setTextViewText(R.id.wp_phase, ctx.getString(when {
                    on.phase == "break" -> R.string.pw_break
                    on.focus -> R.string.pw_focus
                    else -> R.string.pw_going
                }))
                v.setViewVisibility(R.id.wp_clock, View.VISIBLE)
                // counts down from the next change (the phone does the counting: this is not refreshed each second)
                v.setChronometerCountDown(R.id.wp_clock, true)
                v.setChronometer(R.id.wp_clock, SystemClock.elapsedRealtime() + (on.next - now), null, true)
            } else {
                v.setTextViewText(R.id.wp_title, ctx.getString(R.string.pw_ready))
                val next = Agenda.next(ctx, now)
                v.setTextViewText(R.id.wp_phase, next?.let {
                    ctx.getString(R.string.pw_next, Agenda.label(ctx, it.first), DateFormat.getTimeFormat(ctx).format(Date(it.second)))
                } ?: ctx.getString(R.string.pw_none))
                v.setViewVisibility(R.id.wp_clock, View.GONE)
            }
            v.setOnClickPendingIntent(R.id.wp_start, tap(app, "start", 0))
            v.setOnClickPendingIntent(R.id.wp_stop, tap(app, "stop", 1))
            runCatching { manager.updateAppWidget(ids, v) }
        }
    }
}
