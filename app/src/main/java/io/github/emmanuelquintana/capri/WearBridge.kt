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
                    val id = AppChat.ask(applicationContext, text)
                    WatchTalk.rememberNode(id, node)
                }
            }
        } catch (t: Throwable) {
            Diag.add("W", "wear: ${t.message}")
        }
    }

    companion object {
        const val PATH_HELLO = "/capri/hello"
        const val PATH_READY = "/capri/ready"
        const val PATH_ASK = "/capri/ask"
        const val PATH_REPLY = "/capri/reply"

        /** The question's text from the watch's bytes (UTF-8, trimmed). Empty means nothing to ask. */
        fun askText(data: ByteArray): String = String(data, Charsets.UTF_8).trim()

        /** Her answer to the watch that asked. Never throws: no Google Play services here means no watch, and that is fine. */
        fun sendReply(c: Context, nodeId: String, text: String) {
            runCatching {
                Wearable.getMessageClient(c).sendMessage(nodeId, PATH_REPLY, text.toByteArray(Charsets.UTF_8))
            }.onFailure { Diag.add("W", "wear reply: ${it.message}") }
        }
    }
}
