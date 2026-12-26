package io.github.emmanuelquintana.capri.wear

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper

/**
 * (layer 2) What the phone sends back, to the open screen (MainActivity) or, when it is closed, as a notification.
 * WearReplyService calls it; the handler runs everything on the main thread.
 */
object WearInbox {
    interface Listener {
        fun onReady()
        fun onReply(text: String)
    }

    private const val CHANNEL = "capri_reply"
    private const val NOTIF_ID = 4101

    private val main = Handler(Looper.getMainLooper())

    /** Set while MainActivity is on screen (onResume to onPause). */
    @Volatile var listener: Listener? = null

    fun ready() {
        main.post { listener?.onReady() }
    }

    /** Her answer: the open screen shows it; otherwise it is a notification that opens the app. */
    fun reply(c: Context, text: String) {
        val app = c.applicationContext
        main.post {
            val l = listener
            if (l != null) l.onReply(text) else notify(app, text)
        }
    }

    private fun notify(c: Context, text: String) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.channel_name), NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(c, 0,
            Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(c.getString(R.string.notif_title))
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { nm.notify(NOTIF_ID, n) }
    }
}
