package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Your chat history with her (1.10.0, chatlog.js): what you said and what she answered, with when,
 * on this phone only (the app's own storage, nothing sent anywhere). The app shows it
 * (ChatLogActivity) and can empty it. The last [MAX] are kept.
 */
object ChatLog {
    private const val MAX = 1500
    private const val FILE = "chatlog.json"
    private val lock = Any()

    private fun file(context: Context) = File(context.filesDir, FILE)

    /** The history for the account copy: what stays on this phone ("p", 1.17.0) is left out. */
    fun shareable(context: Context): JSONArray = JSONArray().also { out ->
        val all = all(context)
        for (i in 0 until all.length()) all.optJSONObject(i)?.takeIf { it.optInt("p") == 0 }?.let { out.put(it) }
    }

    fun all(context: Context): JSONArray = synchronized(lock) {
        runCatching { JSONArray(file(context).readText()) }.getOrDefault(JSONArray())
    }

    /** [conv] is the conversation it belongs to (1.16.0, Conversations.kt); blank = the one that's open now. */
    /** [private] (1.17.0, «gasté 120 en comida»): shown in this phone's history, never in the account copy (Account.snapshot skips it). */
    fun add(context: Context, q: String, a: String, at: Long, conv: String = "", private: Boolean = false) = synchronized(lock) {
        if (a.isBlank()) return@synchronized
        Recap.bump(context, "chat") // (1.16.0) Tu recap
        val list = all(context)
        val c = conv.ifBlank { Conversations.active(context) }
        // (1.16.x) long messages and long answers (code, a file's text) are kept whole, up to 20 000 characters each
        list.put(JSONObject().put("q", q.take(20000)).put("a", a.take(20000)).put("at", at).put("c", c).also { if (private) it.put("p", 1) })
        Conversations.touch(context, c, at)
        val keep = JSONArray()
        for (i in maxOf(0, list.length() - MAX) until list.length()) keep.put(list.get(i))
        val f = file(context)
        val tmp = File(f.parentFile, "$FILE.tmp")
        tmp.writeText(keep.toString())
        tmp.renameTo(f)
        Account.changed(context) // (1.12.0) with an account, your chat goes to the cloud too, a little later
    }

    /** (1.16.0) What was said in one conversation (entries from before it existed belong to the first). */
    fun forConv(context: Context, id: String): JSONArray = synchronized(lock) {
        val out = JSONArray()
        val all = all(context)
        for (i in 0 until all.length()) {
            val o = all.optJSONObject(i) ?: continue
            if (o.optString("c", Conversations.MAIN).ifBlank { Conversations.MAIN } == id) out.put(o)
        }
        out
    }

    /** (1.16.0) A conversation was deleted: what was said in it goes too. */
    fun removeConv(context: Context, id: String) = synchronized(lock) {
        val all = all(context)
        val keep = JSONArray()
        for (i in 0 until all.length()) {
            val o = all.optJSONObject(i) ?: continue
            if (o.optString("c", Conversations.MAIN).ifBlank { Conversations.MAIN } != id) keep.put(o)
        }
        val f = file(context)
        val tmp = File(f.parentFile, "$FILE.tmp")
        tmp.writeText(keep.toString())
        tmp.renameTo(f)
        Account.changed(context)
    }

    fun clear(context: Context) = synchronized(lock) {
        file(context).delete()
        // (what was said before this doesn't come back from your other devices)
        context.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putLong("chatCleared", System.currentTimeMillis()).apply()
        Account.changed(context)
    }

    /** (1.12.0) Your chat from another phone joined with this one's (none lost, none twice), the last [MAX] kept. */
    fun merge(context: Context, other: JSONArray) = synchronized(lock) {
        val seen = HashSet<String>()
        val all = ArrayList<JSONObject>()
        val cleared = context.getSharedPreferences("app", Context.MODE_PRIVATE).getLong("chatCleared", 0L)
        val mine = all(context)
        for (list in listOf(mine, other)) for (i in 0 until list.length()) {
            val o = list.optJSONObject(i) ?: continue
            if (o.optLong("at") <= cleared) continue
            if (seen.add("${o.optLong("at")}|${o.optString("q").take(80)}")) all.add(o)
        }
        all.sortBy { it.optLong("at") }
        val keep = JSONArray()
        for (o in all.takeLast(MAX)) keep.put(o)
        val f = file(context)
        val tmp = File(f.parentFile, "$FILE.tmp")
        tmp.writeText(keep.toString())
        tmp.renameTo(f)
    }

    fun size(context: Context): Int = all(context).length()
}
