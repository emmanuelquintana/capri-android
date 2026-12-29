package io.github.emmanuelquintana.capri

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONObject

/**
 * (1.18, Emma: «Capri en tu reloj») Her notifications and a chat with her from ANY smartwatch paired to the phone.
 * Android mirrors the phone's notifications, and their reply actions, to the watch: so no app is needed on it.
 *
 * - Opt-in (Ajustes › Reloj), off by default. On: ONE ongoing, quiet notification «Habla con Capri» with a reply
 *   action. What the watch sends (WatchReply) goes to her chat (AppChat.ask); her answer comes back as its own
 *   notification (onReply), which the watch mirrors too.
 * - Only answers to questions that came from the watch are shown (their ids are remembered here, until she answers).
 * - With the app lock on, her answer shows as «Capri te respondió» on a locked screen.
 */
object WatchTalk {
    /** The reply's text, under this key (RemoteInput). */
    const val REPLY_KEY = "q"
    /** Permissions.ask's request code for the notification permission asked from this page (MainActivity answers it). */
    const val ASK = Permissions.WATCH

    private const val CH_TALK = "capri_watch"
    private const val CH_REPLY = "capri_watch_reply"
    private const val ID_TALK = 7318      // her ongoing «Habla con Capri»: one, fixed
    private const val ID_OPEN = 7319      // its tap: opens the app
    private const val ID_TEST = 7320      // the «Probar» notification
    private const val REMEMBER_MAX = 20

    /** (1.18, the watch's face) the faces the watch knows how to draw; anything else is «smug», her usual one. */
    private val FACES = setOf("smug", "aside", "wide", "thinking", "sad", "love", "laugh", "wink", "surprised", "sleepy", "look", "calm", "grin")
    private const val DEFAULT_FACE = "smug"

    /** The face name the watch can draw, or «smug» when it is missing or unknown. Pure, tested (WatchTalkFaceTest). */
    fun cleanFace(face: String?): String {
        val f = face?.trim()?.lowercase().orEmpty()
        return if (f in FACES) f else DEFAULT_FACE
    }

    /** Her answer for the watch, as the JSON the watch reads: {"text":"...","face":"smug"}. The face goes through cleanFace. */
    fun replyJson(text: String, face: String?): String =
        JSONObject().put("text", text).put("face", cleanFace(face)).toString()

    /** The ids of the questions that came from a watch and are not answered yet. */
    private val asked = LinkedHashSet<String>()

    /** (1.18, layer 2) Questions sent by the watch app (WearBridge): id → the phone node that asked, to answer it there. */
    private val fromWatchApp = BoundedNodes(REMEMBER_MAX)

    fun enabled(c: Context): Boolean = Store(c).configFlag("watch_on", false)

    /** The switch in Ajustes › Reloj: saved (as her other settings), then the ongoing notification follows it. */
    fun setEnabled(c: Context, on: Boolean) {
        CapriSettings.set(c, "watch_on", on)
        refresh(c)
    }

    /** Posts (or cancels, when off) her ongoing notification. Called at start, at boot, and after the switch. */
    fun refresh(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        if (!enabled(c)) {
            nm.cancel(ID_TALK)
            nm.cancel(ID_TEST)
            return
        }
        if (!allowed(c)) return
        Compat.channel(nm, CH_TALK, c.getString(R.string.watch_channel), NotificationManager.IMPORTANCE_LOW) { quietChannel(this) }
        val input = RemoteInput.Builder(REPLY_KEY).setLabel(c.getString(R.string.watch_action)).build()
        val action = Notification.Action.Builder(null, c.getString(R.string.watch_action), replyIntent(c, ID_TALK))
            .addRemoteInput(input)
            .build()
        val b = Compat.builder(c, CH_TALK, NotificationManager.IMPORTANCE_LOW)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(Hud.CYAN)
            .setContentTitle(c.getString(R.string.watch_title))
            .setContentText(c.getString(R.string.watch_text))
            .setOngoing(true)
            .setContentIntent(openApp(c))
            .addAction(action)
        quiet(b)
        runCatching { nm.notify(ID_TALK, b.build()) }.onFailure { Diag.add("W", "watch: ${it.message}") }
    }

    /** «Probar» in Ajustes › Reloj: her ongoing one (as the switch says) and a reply like the ones she sends. */
    fun test(c: Context) {
        refresh(c)
        if (allowed(c)) postReply(c, ID_TEST, c.getString(R.string.watch_test_text))
    }

    /** The question went out from the watch: remember its id, so her answer comes back to the watch. */
    fun remember(id: String) {
        synchronized(asked) {
            asked.add(id)
            while (asked.size > REMEMBER_MAX) asked.remove(asked.first())
        }
    }

    /** (layer 2) The question came from the watch app: its answer goes back to that node, not as a notification. */
    fun rememberNode(id: String, nodeId: String) = fromWatchApp.put(id, nodeId)

    /** Her answer (AppChat.deliver): a question from the watch gets it as a notification; anything else is left alone. */
    fun onReply(c: Context, r: AppChat.Reply) {
        val node = fromWatchApp.take(r.id)
        val ours = synchronized(asked) { asked.remove(r.id) }
        if (!enabled(c)) return
        if (node != null) { // the watch app shows it: no notification for the same answer
            val text = WatchText.shorten(r.text, 400)
            if (text.isNotEmpty()) WearBridge.sendReply(c, node, text, r.face)
            return
        }
        if (!ours || !allowed(c)) return
        val text = WatchText.shorten(r.text)
        if (text.isEmpty()) return
        postReply(c, ("watch-reply:" + r.id).hashCode(), text)
    }

    /** Her answer as a notification the watch mirrors: its text, and a «Responder» that goes back to her. */
    private fun postReply(c: Context, nid: Int, text: String) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        Compat.channel(nm, CH_REPLY, c.getString(R.string.watch_reply_channel), NotificationManager.IMPORTANCE_DEFAULT)
        val follow = RemoteInput.Builder(REPLY_KEY).setLabel(c.getString(R.string.watch_reply_action)).build()
        val action = Notification.Action.Builder(null, c.getString(R.string.watch_reply_action), replyIntent(c, nid))
            .addRemoteInput(follow)
            .build()
        val title = c.getString(R.string.watch_reply_title)
        val b = Compat.builder(c, CH_REPLY, NotificationManager.IMPORTANCE_DEFAULT)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(Hud.YELLOW)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .addAction(action)
        quiet(b)
        if (AppLock.enabled(c)) { // (with the app lock on, a locked screen shows that she answered, not what)
            b.setVisibility(Notification.VISIBILITY_PRIVATE)
            b.setPublicVersion(Compat.builder(c, CH_REPLY, NotificationManager.IMPORTANCE_DEFAULT)
                .setSmallIcon(R.drawable.ic_notify)
                .setContentTitle(title)
                .setContentText(c.getString(R.string.watch_hidden))
                .build())
        }
        runCatching { nm.notify(nid, b.build()) }.onFailure { Diag.add("W", "watch reply: ${it.message}") }
    }

    /** The notification permission (Android 13+), and the notifications not switched off for the app. */
    private fun allowed(c: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        return c.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() != false
    }

    /** The reply goes to WatchReply; RemoteInput needs a mutable PendingIntent (Android fills the text in). */
    private fun replyIntent(c: Context, requestCode: Int): PendingIntent =
        PendingIntent.getBroadcast(c, requestCode, Intent(c, WatchReply::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)

    private fun openApp(c: Context): PendingIntent =
        PendingIntent.getActivity(c, ID_OPEN, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    // setOnlyAlertOnce is Android 8+: on 7.x the notification just alerts as it always did (it's updated quietly anyway)
    private fun quiet(b: Notification.Builder): Notification.Builder =
        if (Build.VERSION.SDK_INT >= 26) b.setOnlyAlertOnce(true) else b

    // Only ever run from Compat.channel, which calls its configure lambda on 26+ only (NotificationChannel is an Android 8 class).
    @android.annotation.TargetApi(26)
    private fun quietChannel(ch: NotificationChannel) {
        ch.setSound(null, null)
        ch.enableVibration(false)
        ch.setShowBadge(false)
    }
}

/** Her reply from the watch (or the phone's notification): the text goes to her chat, and she answers as a notification. */
class WatchReply : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (!WatchTalk.enabled(context)) return
        val text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(WatchTalk.REPLY_KEY)?.toString()?.trim().orEmpty()
        if (text.isEmpty()) return
        val pending = goAsync()
        val app = context.applicationContext
        Threads.make {
            try {
                WatchTalk.remember(AppChat.ask(app, text))
                WatchTalk.refresh(app) // the ongoing one again: that also clears the reply's spinner on the phone and the watch
            } catch (e: Exception) {
                Diag.add("W", "watch reply: ${e.message}")
            } finally {
                pending.finish()
            }
        }.start()
    }
}

/**
 * (1.18, layer 2) A small bounded map: question id → the phone node (watch) that asked it. The oldest entries go first.
 * Pure Kotlin, so it is tested on the JVM (BoundedNodesTest).
 */
class BoundedNodes(private val max: Int) {
    private val nodes = LinkedHashMap<String, String>()

    @Synchronized fun put(id: String, node: String) {
        nodes[id] = node
        while (nodes.size > max) nodes.remove(nodes.keys.first())
    }

    /** The node that asked [id], forgotten now; null when it is not remembered (or was dropped). */
    @Synchronized fun take(id: String): String? = nodes.remove(id)
}
