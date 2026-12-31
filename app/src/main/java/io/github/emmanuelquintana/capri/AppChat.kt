package io.github.emmanuelquintana.capri

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONObject

/**
 * Her chat inside the app (1.11.0, the Chat tab of MainActivity): what you write goes to her page
 * (assets/android/appchat.js, "app:chat"), which answers with her own brain, and her answer comes
 * back here ("appchat:reply" in HostBridge). If she isn't on yet, she's started and your message
 * waits for her page.
 */
object AppChat {
    class Reply(val id: String, val text: String, val face: String, val ok: Boolean, val image: String = "", val undo: String = "", val undoId: String = "")

    private val main = Handler(Looper.getMainLooper())
    private val pending = mutableListOf<String>()
    @Volatile var listener: ((Reply) -> Unit)? = null

    /** (1.18) The app's context, from the last question: a question from a smartwatch gets its answer there too (WatchTalk.kt). */
    @Volatile var appContext: Context? = null

    // UI only. Recognition already routed this turn, never submit it again as a typed command.
    var spokenListener: ((String, String, String, String) -> Unit)? = null
    fun spoken(json: JSONObject) {
        val question = json.optString("q").trim()
        val answer = json.optString("a").trim()
        if (question.isEmpty() || answer.isEmpty()) return
        main.post { spokenListener?.invoke(json.optString("conv"), question, answer, json.optString("face")) }
    }

    fun ask(context: Context, text: String): String {
        appContext = context.applicationContext
        val id = System.currentTimeMillis().toString()
        val json = JSONObject().put("id", id).put("text", text).put("conv", Conversations.active(context)).toString()
        val svc = CapriService.current
        if (svc != null && svc.pageReady) svc.overlay?.emit("app:chat", json)
        else {
            synchronized(pending) { pending.add(json) }
            if (!CapriService.running) CapriService.start(context.applicationContext, auto = true)
        }
        return id
    }

    /** Her page is up: what you wrote while she was starting. */
    fun flush(service: CapriService) {
        val list = synchronized(pending) { pending.toList().also { pending.clear() } }
        list.forEachIndexed { i, json -> main.postDelayed({ service.overlay?.emit("app:chat", json) }, 2500L + i * 400) }
    }

    /** (1.11.8) Her answer so far, while her AI writes it: the Chat tab shows it as it comes. */
    @Volatile var partialListener: ((String, String) -> Unit)? = null

    fun partial(json: JSONObject) {
        val id = json.optString("id"); val text = json.optString("text")
        main.post { partialListener?.invoke(id, text) }
    }

    fun deliver(json: JSONObject) {
        val r = Reply(json.optString("id"), json.optString("text"), json.optString("face", "smug"), json.optBoolean("ok", true), json.optString("image"),
            json.optString("undo"), json.optString("undoId"))
        main.post { listener?.invoke(r) }
        // (1.18) and on the smartwatch, if that question came from one (WatchTalk.onReply ignores the others)
        appContext?.let { c -> runCatching { WatchTalk.onReply(c, r) }.onFailure { Diag.add("W", "watch: ${it.message}") } }
    }

    /** (1.17) The Chat tab's «Deshacer» was taken: what she says about it, under the answer it undoes (id, text, face). */
    @Volatile var undoneListener: ((String, String, String) -> Unit)? = null

    fun undone(json: JSONObject) {
        val text = json.optString("text")
        main.post { undoneListener?.invoke(json.optString("id"), text, json.optString("face", "aside")) }
    }

    /** (1.17) The button under her answer, tapped: her page undoes that change if it is still the last one. */
    fun undo(context: Context, id: String) {
        val svc = CapriService.current
        if (svc != null && svc.pageReady) svc.overlay?.emit("app:undo", JSONObject().put("id", id).toString())
    }
}
