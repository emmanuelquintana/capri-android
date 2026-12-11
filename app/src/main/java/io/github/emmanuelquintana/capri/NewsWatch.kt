package io.github.emmanuelquintana.capri

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent

/**
 * (1.15.7, Emma: "cuando le lleguen las novedades a la app debe salir una notificación, o si tienes a tu Capri
 * activa que diga «Emmanuel lanzó novedades, revísalas en la app»") A look at «Noticias y avances» every few hours,
 * from her service and from UpdateJob (even with Capri off): each entry not told before gets one system
 * notification (a tap opens the campanita) and, if her service is up, she says it on screen (host.js, her recorded
 * phrase news.new when her voice packs are there). The first look only learns what was already there.
 */
object NewsWatch {
    private const val PREFS = "capri_newswatch"
    private const val CHANNEL = "news"
    private const val NOTIFICATION_ID = 3
    private const val EVERY = 25L * 60L * 1000L

    /** Ignores a look made less than [EVERY] ago (her service and the job both ask), unless [force]. */
    fun check(context: Context, force: Boolean = false, done: () -> Unit = {}, onNew: (List<NewsFeed.Item>) -> Unit = {}) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        if (!force && now - prefs.getLong("checked", 0L) in 0L until EVERY) return done()
        Threads.make {
            try {
                val items = NewsFeed.refresh(context) ?: return@make
                prefs.edit().putLong("checked", now).apply()
                val keys = items.map { Bell.key(it) }
                if (!prefs.getBoolean("init", false)) {
                    prefs.edit().putBoolean("init", true).putStringSet("told", keys.toSet()).apply()
                    return@make
                }
                val told = prefs.getStringSet("told", emptySet()).orEmpty()
                val fresh = items.filter { Bell.key(it) !in told }
                if (fresh.isEmpty()) return@make
                prefs.edit().putStringSet("told", told + keys).apply()
                // the ones you saw in the app already (the campanita) aren't news to tell
                val unseen = fresh.filter { Bell.unseenKey(context, it) }
                if (unseen.isEmpty()) return@make
                notifyNew(context, unseen)
                onNew(unseen)
            } finally {
                done()
            }
        }.start()
    }

    private fun notifyNew(context: Context, items: List<NewsFeed.Item>) {
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(NotificationChannel(CHANNEL, context.getString(R.string.news_channel), NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(
            context, 11, Intent(context, MainActivity::class.java).putExtra(MainActivity.EXTRA_BELL, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val first = items.first()
        val more = items.drop(1).joinToString("\n") { "• " + it.title }
        val n = Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(context.getString(R.string.news_notify_title))
            .setContentText(first.title)
            .setStyle(Notification.BigTextStyle().bigText(listOfNotNull(first.title, first.text?.take(200), more.ifEmpty { null }).joinToString("\n")))
            .setColor(Hud.YELLOW)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { nm.notify(NOTIFICATION_ID, n) }
    }
}
