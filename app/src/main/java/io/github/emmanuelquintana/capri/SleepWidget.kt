package io.github.emmanuelquintana.capri

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.text.format.DateFormat
import android.widget.RemoteViews
import android.widget.Toast
import java.util.Calendar
import java.util.Date

/**
 * "Sueño de Capri": a 2x2 on your home screen with two big buttons, "A dormir" and "Ya desperté", and a line
 * on the night: "Durmiendo desde las 23:10" while the night is on, last night's summary otherwise.
 * It uses the sleep mode of Sleep.kt as it is (her last alarm, from the sleep card). Sleep changes redraw it
 * (Sleep.start / Sleep.stop, and CapriWidget.update). The taps go to [Tap], a receiver only this app can reach.
 */
class SleepWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = update(context)

    /** A tap on one of its buttons, from its PendingIntents only (not exported). */
    class Tap : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val app = context.applicationContext
            when (intent.getStringExtra(EXTRA_DO)) {
                "sleep" -> goToSleep(app)
                "woke" -> wokeUp(app)
            }
            update(app)
        }
    }

    companion object {
        private const val EXTRA_DO = "do"

        private fun tap(context: Context, what: String, code: Int) = PendingIntent.getBroadcast(
            context, 730 + code,
            Intent(context, Tap::class.java).putExtra(EXTRA_DO, what),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        /** The app, on her card's tab (Funciones), where the permissions are asked for. */
        private fun openApp(context: Context) {
            context.startActivity(
                Intent(context, MainActivity::class.java)
                    .putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_FUNCS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
            )
        }

        /** "A dormir": the night starts now, with her last alarm (the next time it comes), or none. */
        private fun goToSleep(app: Context) {
            if (Sleep.on(app)) return
            val minutes = app.getSharedPreferences("sleep", Context.MODE_PRIVATE).getInt("lastAlarm", 7 * 60)
            val at = if (minutes < 0) 0L else Calendar.getInstance().run {
                set(Calendar.HOUR_OF_DAY, minutes / 60)
                set(Calendar.MINUTE, minutes % 60)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
                if (timeInMillis <= System.currentTimeMillis() + 60_000) add(Calendar.DAY_OF_YEAR, 1)
                timeInMillis
            }
            // a permission is missing (over the screen, or the exact minute for her alarm): the app asks for it
            if (!Settings.canDrawOverlays(app) || (at > 0 && !Sleep.exact(app))) {
                openApp(app)
                return
            }
            // (she sleeps on your screen only while CapriService runs; Sleep itself works without it)
            if (!CapriService.running) {
                runCatching { CapriService.start(app) }.onFailure {
                    Diag.add("W", "sleep widget: ${it.message}")
                    openApp(app)
                    return
                }
            }
            Sleep.start(app, at)
        }

        /** "Ya desperté": the night is summed up and kept, and the summary shows. */
        private fun wokeUp(app: Context) {
            if (!Sleep.on(app)) return
            val night = Sleep.stop(app) ?: return
            val ctx = Lang.wrap(app)
            Toast.makeText(ctx, Sleep.describe(ctx, night), Toast.LENGTH_LONG).show()
        }

        /** Redrawn as the night is: on, since when; or last night's summary. */
        fun update(context: Context) {
            val app = context.applicationContext
            val manager = AppWidgetManager.getInstance(app) ?: return
            val ids = runCatching { manager.getAppWidgetIds(ComponentName(app, SleepWidget::class.java)) }.getOrNull() ?: return
            if (ids.isEmpty()) return
            val ctx = Lang.wrap(app)
            val v = RemoteViews(app.packageName, R.layout.widget_sleep)
            v.setTextViewText(R.id.ws_status, status(ctx))
            v.setOnClickPendingIntent(R.id.ws_sleep, tap(app, "sleep", 0))
            v.setOnClickPendingIntent(R.id.ws_woke, tap(app, "woke", 1))
            runCatching { manager.updateAppWidget(ids, v) }
        }

        private fun status(ctx: Context): String {
            if (Sleep.on(ctx)) {
                val since = DateFormat.getTimeFormat(ctx).format(Date(Sleep.startedAt(ctx)))
                return ctx.getString(R.string.wsl_sleeping, since)
            }
            val nights = Sleep.nights(ctx)
            return if (nights.length() > 0) Sleep.describe(ctx, nights.getJSONObject(nights.length() - 1))
            else ctx.getString(R.string.wsl_idle)
        }
    }
}
