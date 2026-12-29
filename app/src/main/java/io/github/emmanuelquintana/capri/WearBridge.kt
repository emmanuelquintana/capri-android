package io.github.emmanuelquintana.capri

import android.content.Context
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService

/**
 * (1.18, layer 2: «Capri en tu reloj») The phone's end of the watch app (module :wear), over the Wearable Data Layer.
 * Messages come in here by path; her answers go back the same way. Layer 1 (notifications, WatchTalk) is unchanged.
 *
 * - /capri/hello → /capri/ready: the watch asks whether the phone has her on (only while Ajustes › Reloj is on).
 * - /capri/ask (text) → her chat (AppChat.ask); the asking node is remembered, so her answer goes back to it.
 *   The ask runs on its own thread: it may start CapriService, which Android 12+ can refuse from the background.
 *   When that fails and she is not running, the watch is told to open Capri on the phone.
 * - Every Wearable call is wrapped: phones without Google Play services (Huawei and others) never crash here.
 * - Off (Ajustes › Reloj) → it ignores everything.
 */
class WearBridge : WearableListenerService() {
    override fun onMessageReceived(event: MessageEvent) {
        try {
            if (!WatchTalk.enabled(this)) return
            val node = event.sourceNodeId
            when (event.path) {
                PATH_HELLO -> runCatching {
                    Wearable.getMessageClient(this).sendMessage(node, PATH_READY, ByteArray(0))
                }.onFailure { Diag.add("W", "wear ready: ${it.message}") }
                PATH_ASK -> {
                    val text = askText(event.data ?: ByteArray(0))
                    if (text.isEmpty()) return
                    val app = applicationContext
                    Threads.make { ask(app, node, text) }.start()
                }
                PATH_MUSIC -> {
                    val action = musicAction(event.data ?: ByteArray(0))
                    if (action.isEmpty()) return
                    val app = applicationContext
                    Threads.make { music(app, node, action) }.start()
                }
            }
        } catch (t: Throwable) {
            Diag.add("W", "wear: ${t.message}")
        }
    }

    /** Off the callback's thread: her chat, and the watch's node remembered for her answer. */
    private fun ask(app: Context, node: String, text: String) {
        val id = try {
            AppChat.ask(app, text)
        } catch (t: Throwable) { // (Android 12+: starting CapriService from the background can be refused)
            Diag.add("W", "wear ask: ${t.message}")
            null
        }
        if (id == null) {
            if (needsOpenPhone(CapriService.running, failed = true)) sendReply(app, node, app.getString(R.string.watch_open_phone), "sad")
            return
        }
        WatchTalk.rememberNode(id, node)
    }

    /**
     * (1.18, the watch's music shortcuts) play, pause, toggle, next or previous, through the notification access
     * (CapriNotifications.control). Off the callback's thread, like ask. Without that access the watch is told how to give it.
     */
    private fun music(app: Context, node: String, action: String) {
        val ok = try {
            CapriNotifications.instance?.control(action) == true
        } catch (t: Throwable) {
            Diag.add("W", "wear music: ${t.message}")
            false
        }
        if (ok) sendReply(app, node, app.getString(R.string.watch_music_ok), "smug")
        else sendReply(app, node, app.getString(R.string.watch_music_needs_access), "aside")
    }

    companion object {
        const val PATH_HELLO = "/capri/hello"
        const val PATH_READY = "/capri/ready"
        const val PATH_ASK = "/capri/ask"
        const val PATH_REPLY = "/capri/reply"
        const val PATH_MUSIC = "/capri/music"

        private val MUSIC_ACTIONS = setOf("play", "pause", "toggle", "next", "previous")

        /** The question's text from the watch's bytes (UTF-8, trimmed). Empty means nothing to ask. */
        fun askText(data: ByteArray): String = String(data, Charsets.UTF_8).trim()

        /** A music action from the watch's bytes (UTF-8, trimmed, lower case). Empty when it is not one of the five. */
        fun musicAction(data: ByteArray): String {
            val action = String(data, Charsets.UTF_8).trim().lowercase()
            return if (action in MUSIC_ACTIONS) action else ""
        }

        /**
         * The watch gets «open Capri on the phone» only when her chat could not take the question and she is not running:
         * if she is running, the failure is something else and that message would mislead.
         */
        fun needsOpenPhone(running: Boolean, failed: Boolean): Boolean = failed && !running

        /**
         * Her answer to the watch that asked: JSON {"text","face"} (WatchTalk.replyJson). Never throws: no Google Play
         * services here means no watch, and that is fine.
         */
        fun sendReply(c: Context, nodeId: String, text: String, face: String? = "smug") {
            runCatching {
                val json = WatchTalk.replyJson(text, face)
                Wearable.getMessageClient(c).sendMessage(nodeId, PATH_REPLY, json.toByteArray(Charsets.UTF_8))
            }.onFailure { Diag.add("W", "wear reply: ${it.message}") }
        }
    }
}
