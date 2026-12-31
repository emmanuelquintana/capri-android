package io.github.emmanuelquintana.capri.wear

import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService

/**
 * The phone's messages to the watch: «/capri/ready» (it has Capri on) and «/capri/reply» (her answer, JSON with the
 * text and the face, or plain text from an older phone; WearInbox.parse reads both).
 */
class WearReplyService : WearableListenerService() {
    override fun onMessageReceived(event: MessageEvent) {
        when (event.path) {
            "/capri/ready" -> WearInbox.ready()
            "/capri/reply" -> {
                val raw = String(event.data ?: ByteArray(0), Charsets.UTF_8).trim()
                if (raw.isEmpty()) return
                val reply = WearInbox.parse(raw)
                if (reply.text.isNotEmpty()) WearInbox.reply(this, reply.text, reply.face)
            }
        }
    }
}
