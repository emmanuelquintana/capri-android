package io.github.emmanuelquintana.capri.wear

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.wear.tiles.TileService
import org.json.JSONObject

/** Her reply, as the phone sends it: the text and the face to show (FaceMap has the names). */
data class Reply(val text: String, val face: String)

/**
 * (layer 2) What the phone sends back, to the open screen (MainActivity) or, when it is closed, as a notification.
 * WearReplyService calls it; the handler runs everything on the main thread. Her last answer and face are also kept for
 * the tile (CapriTileService), which is asked to redraw whenever a new one comes.
 */
object WearInbox {
    interface Listener {
        fun onReady()
        fun onReply(text: String, face: String)
    }

    private const val CHANNEL = "capri_reply"
    private const val NOTIF_ID = 4101
    private const val PREFS = "capri_wear"
    private const val KEY_LAST = "last_answer"
    private const val KEY_FACE = "last_face"
    // the face of a plain-text reply (an older phone, or a reply without a face)
    private const val PLAIN_FACE = "smug"
    // the tile has room for about this much
    private const val SHORT_LENGTH = 60

    private val main = Handler(Looper.getMainLooper())

    /** Set while MainActivity is on screen (onResume to onPause). */
    @Volatile var listener: Listener? = null

    fun ready() {
        main.post { listener?.onReady() }
    }

    /**
     * The phone's payload: a JSON object {"text":"...","face":"smug"} (face optional), or, when it does not start with
     * '{' or is not valid JSON, the whole payload as plain text with the face PLAIN_FACE.
     */
    fun parse(raw: String): Reply {
        val s = raw.trim()
        if (s.startsWith("{")) {
            try {
                val o = JSONObject(s)
                val text = if (o.isNull("text")) "" else o.optString("text").trim()
                val face = if (o.isNull("face")) PLAIN_FACE else o.optString("face", PLAIN_FACE).trim().ifEmpty { PLAIN_FACE }
                return Reply(text, face)
            } catch (e: org.json.JSONException) {
                // not JSON after all: it is plain text
            }
        }
        return Reply(s, PLAIN_FACE)
    }

    /** Her answer: the open screen shows it and its face; otherwise it is a notification that opens the app. */
    fun reply(c: Context, text: String, face: String) {
        val app = c.applicationContext
        remember(app, text, face)
        main.post {
            val l = listener
            if (l != null) l.onReply(text, face) else notify(app, text)
        }
    }

    /** The last answer, as the tile shows it (empty before the first one). */
    fun lastAnswer(c: Context): String =
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LAST, "").orEmpty()

    /** The face of the last answer (PLAIN_FACE before the first one). */
    fun lastFace(c: Context): String =
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_FACE, PLAIN_FACE) ?: PLAIN_FACE

    private fun remember(c: Context, text: String, face: String) {
        val oneLine = text.replace(Regex("\\s+"), " ").trim()
        val short = if (oneLine.length > SHORT_LENGTH) oneLine.take(SHORT_LENGTH - 1).trimEnd() + "…" else oneLine
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(KEY_LAST, short)
            .putString(KEY_FACE, face)
            .apply()
        runCatching { TileService.getUpdater(c).requestUpdate(CapriTileService::class.java) }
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
