package io.github.emmanuelquintana.capri.wear

import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService

/** The phone's messages to the watch: «/capri/ready» (it has Capri on) and «/capri/reply» (her answer). */
class WearReplyService : WearableListenerService() {
    override fun onMessageReceived(event: MessageEvent) {
        when (event.path) {
            "/capri/ready" -> WearInbox.ready()
            "/capri/reply" -> {
                val text = String(event.data ?: ByteArray(0), Charsets.UTF_8).trim()
                if (text.isNotEmpty()) WearInbox.reply(this, text)
            }
        }
    }
}
