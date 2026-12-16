package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Several conversations with her (1.16.0, Emma: «poder tener varias conversaciones, como con Claude: distintos chats y cada
 * uno con el contexto del chat»). Each one has its own history in the Chat tab (ChatLog entries carry its id in "c") and its own
 * context for her AI (memory.json "convHistory", kept by host.js). What she knows about you (facts, personality, moods) stays one.
 *
 * File conversations.json (this phone; with an account it travels in the cloud copy as "convs"):
 *   { "active": "main", "items": [{ "id", "name", "created", "updated" }], "deleted": ["id", …] }
 * The first one is always "main": your chat from before 1.16.0 lives there (ChatLog entries without "c", memory.json "history").
 * A blank name shows as a default (main chat / «Conversation N») and the first thing you write names it (see [autoName]).
 */
object Conversations {
    const val MAIN = "main"
    private const val FILE = "conversations.json"
    private const val NAME_MAX = 40
    private const val FOLDER_MAX = 30 // (1.17.0) a folder's name
    private val lock = Any()

    /** (1.17.0) [pinned] and [folder] are optional: conversations from before them have neither ("" = no folder). */
    class Conv(val id: String, val name: String, val created: Long, val updated: Long, val pinned: Boolean = false, val folder: String = "")

    /** (1.17.0) The list's order: the pinned ones first, then each folder (by its newest), then the ones with no folder. */
    class Arranged(val pinned: List<Conv>, val folders: List<Pair<String, List<Conv>>>, val loose: List<Conv>)

    fun arrange(convs: List<Conv>): Arranged {
        val sorted = convs.sortedWith(compareByDescending<Conv> { it.updated }.thenBy { it.created })
        val rest = sorted.filter { !it.pinned }
        val folders = rest.filter { it.folder.isNotBlank() }.groupBy { it.folder }.toList()
            .sortedByDescending { (_, list) -> list.maxOf { it.updated } }
        return Arranged(sorted.filter { it.pinned }, folders, rest.filter { it.folder.isBlank() })
    }

    private fun file(c: Context) = File(c.filesDir, FILE)

    private fun read(c: Context): JSONObject = runCatching { JSONObject(file(c).readText()) }.getOrNull()
        ?.takeIf { it.optJSONArray("items")?.length() ?: 0 > 0 }
        ?: JSONObject().put("active", MAIN).put("deleted", JSONArray())
            .put("items", JSONArray().put(item(MAIN, "", 0L, 0L)))

    private fun item(id: String, name: String, created: Long, updated: Long) =
        JSONObject().put("id", id).put("name", name).put("created", created).put("updated", updated)

    private fun write(c: Context, o: JSONObject, notify: Boolean = true) {
        val f = file(c)
        val tmp = File(f.parentFile, "$FILE.tmp")
        tmp.writeText(o.toString())
        tmp.renameTo(f)
        if (notify) Account.changed(c)
    }

    private fun items(o: JSONObject): List<JSONObject> =
        o.getJSONArray("items").let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } }

    /** Newest first, like Claude's list. */
    fun list(c: Context): List<Conv> = synchronized(lock) {
        items(read(c)).map { Conv(it.optString("id"), it.optString("name"), it.optLong("created"), it.optLong("updated"), it.optBoolean("pinned"), it.optString("folder").trim()) }
            .sortedWith(compareByDescending<Conv> { it.updated }.thenBy { it.created })
    }

    fun active(c: Context): String = synchronized(lock) {
        val o = read(c)
        val id = o.optString("active", MAIN)
        if (items(o).any { it.optString("id") == id }) id else items(o).first().optString("id")
    }

    /** What her page reads at start (host.js "conv:state"): the active one and every id that exists. */
    fun state(c: Context): JSONObject = synchronized(lock) {
        JSONObject().put("active", active(c)).put("ids", JSONArray().apply { items(read(c)).forEach { put(it.optString("id")) } })
    }

    /** The name to show: its own, or a default («Chat principal» for the first, «Conversación N» by creation order). */
    fun title(c: Context, conv: Conv): String {
        if (conv.name.isNotBlank()) return conv.name
        if (conv.id == MAIN) return c.getString(R.string.conv_main)
        val n = synchronized(lock) { items(read(c)).sortedBy { it.optLong("created") }.indexOfFirst { it.optString("id") == conv.id } } + 1
        return c.getString(R.string.conv_untitled, maxOf(n, 2))
    }

    fun setActive(c: Context, id: String) = synchronized(lock) {
        val o = read(c)
        if (items(o).none { it.optString("id") == id }) return@synchronized
        if (o.optString("active") == id) return@synchronized
        write(c, o.put("active", id))
        tell(c, id, emptyList())
    }

    /** A new, empty conversation, and it becomes the active one. */
    fun create(c: Context): String = synchronized(lock) {
        val o = read(c)
        val now = System.currentTimeMillis()
        val id = "c" + java.lang.Long.toString(now, 36) + java.lang.Integer.toString((Math.random() * 1296).toInt(), 36)
        o.getJSONArray("items").put(item(id, "", now, now))
        o.put("active", id)
        write(c, o)
        Recap.bump(c, "convos") // (1.16.0) Tu recap
        tell(c, id, emptyList())
        id
    }

    fun rename(c: Context, id: String, name: String) = synchronized(lock) {
        val o = read(c)
        val it = items(o).firstOrNull { x -> x.optString("id") == id } ?: return@synchronized
        it.put("name", name.trim().take(NAME_MAX)).put("manual", true)
        write(c, o)
    }

    /** The first thing you write names a conversation nobody named (never the first one: it has history from before). */
    fun autoName(c: Context, id: String, text: String) = synchronized(lock) {
        val o = read(c)
        val it = items(o).firstOrNull { x -> x.optString("id") == id } ?: return@synchronized
        if (id == MAIN || it.optString("name").isNotBlank() || it.optBoolean("manual")) return@synchronized
        val line = text.replace(Regex("\\s+"), " ").trim()
        if (line.isEmpty()) return@synchronized
        it.put("name", if (line.length > NAME_MAX) line.take(NAME_MAX - 1).trimEnd() + "…" else line)
        write(c, o)
    }

    /** (1.17.0) Pinned (or not) goes to the top of the list. Its place by activity stays. */
    fun setPinned(c: Context, id: String, pinned: Boolean) = edit(c, id) { it.put("pinned", pinned) }

    /** (1.17.0) Moves a conversation to a folder ("" = no folder). The folders are the ones your conversations are in. */
    fun setFolder(c: Context, id: String, folder: String) = edit(c, id) { it.put("folder", folder.trim().take(FOLDER_MAX)) }

    /** (1.17.0) Renames a folder for all its conversations (into an existing one, they join it). */
    fun renameFolder(c: Context, from: String, to: String) = moveAll(c, from, to.trim().take(FOLDER_MAX))

    /** (1.17.0) Removes a folder only: its conversations stay, with no folder. */
    fun deleteFolder(c: Context, name: String) = moveAll(c, name, "")

    /** (1.17.0) The folders that have conversations in them, the newest activity first. */
    fun folders(c: Context): List<String> = list(c).map { it.folder }.filter { it.isNotBlank() }.distinct()

    private fun edit(c: Context, id: String, change: (JSONObject) -> Unit) = synchronized(lock) {
        val o = read(c)
        val it = items(o).firstOrNull { x -> x.optString("id") == id } ?: return@synchronized
        change(it)
        it.put("mt", System.currentTimeMillis()) // (when pin or folder last changed: the merge keeps the newer one)
        write(c, o)
    }

    private fun moveAll(c: Context, from: String, to: String) = synchronized(lock) {
        if (from.isBlank() || from == to) return@synchronized
        val o = read(c)
        val now = System.currentTimeMillis()
        items(o).filter { it.optString("folder") == from }.forEach { it.put("folder", to).put("mt", now) }
        write(c, o)
    }

    /** It has something new: it goes to the top of the list. */
    fun touch(c: Context, id: String, at: Long = System.currentTimeMillis()) = synchronized(lock) {
        val o = read(c)
        val it = items(o).firstOrNull { x -> x.optString("id") == id } ?: return@synchronized
        if (at - it.optLong("updated") < 1000) return@synchronized
        it.put("updated", at)
        write(c, o)
    }

    /** Deletes one with its history and its context for her AI. There is always one left (a new empty one if it was the last). */
    fun delete(c: Context, id: String): String {
        val now = remove(c, id)
        ChatLog.removeConv(c, id) // (outside the lock: ChatLog.add takes its own, then ours)
        return now
    }

    private fun remove(c: Context, id: String): String = synchronized(lock) {
        val o = read(c)
        val kept = JSONArray()
        items(o).filter { it.optString("id") != id }.forEach { kept.put(it) }
        o.getJSONArray("deleted").put(id)
        o.put("items", kept)
        if (kept.length() == 0) {
            val now = System.currentTimeMillis()
            val fresh = "c" + java.lang.Long.toString(now, 36)
            kept.put(item(fresh, "", now, now))
            o.put("active", fresh)
        } else if (o.optString("active") == id) {
            o.put("active", items(o).maxByOrNull { it.optLong("updated") }!!.optString("id"))
        }
        write(c, o)
        val now = o.getString("active")
        tell(c, now, listOf(id))
        now
    }

    /** Her page (if it's on) switches her context to [active] and drops what belonged to [dropped]. At start it reads [state] itself. */
    private fun tell(c: Context, active: String, dropped: List<String>) {
        val svc = CapriService.current ?: return
        if (!svc.pageReady) { if (dropped.isNotEmpty()) pendingDrops.addAll(dropped); return }
        val json = JSONObject().put("active", active).put("drop", JSONArray(dropped + pendingDrops.toList())).toString()
        pendingDrops.clear()
        svc.overlay?.emit("app:conv", json)
    }
    private val pendingDrops = java.util.concurrent.CopyOnWriteArrayList<String>()

    /** The list from your account (or another phone) joined with this one's: none lost, none twice; deleted ones stay deleted. */
    fun merge(c: Context, other: JSONObject) = synchronized(lock) {
        val mine = read(c)
        val dead = HashSet<String>().apply {
            for (src in listOf(mine, other)) src.optJSONArray("deleted")?.let { a -> for (i in 0 until a.length()) add(a.optString(i)) }
        }
        val byId = LinkedHashMap<String, JSONObject>()
        for (src in listOf(mine, other)) {
            val a = src.optJSONArray("items") ?: continue
            for (i in 0 until a.length()) {
                val it = a.optJSONObject(i) ?: continue
                val id = it.optString("id")
                if (id.isEmpty() || id in dead) continue
                val had = byId[id]
                if (had == null) byId[id] = JSONObject(it.toString())
                else {
                    if (it.optLong("updated") > had.optLong("updated")) had.put("updated", it.optLong("updated"))
                    if (it.optBoolean("manual") && !had.optBoolean("manual") || had.optString("name").isBlank()) {
                        had.put("name", it.optString("name")); if (it.optBoolean("manual")) had.put("manual", true)
                    }
                    // (1.17.0) pinned and folder: whichever phone changed them last
                    if (it.optLong("mt") > had.optLong("mt")) {
                        had.put("pinned", it.optBoolean("pinned")).put("folder", it.optString("folder")).put("mt", it.optLong("mt"))
                    }
                }
            }
        }
        if (byId.isEmpty()) byId[MAIN] = item(MAIN, "", 0L, 0L)
        val keep = JSONArray().apply { byId.values.forEach { put(it) } }
        val active = mine.optString("active", MAIN).takeIf { it in byId } ?: byId.keys.first()
        write(c, JSONObject().put("active", active).put("items", keep).put("deleted", JSONArray(dead.toList())), notify = false)
    }

    /** For the cloud copy (Account.snapshot). */
    fun snapshot(c: Context): JSONObject = synchronized(lock) { read(c) }
}
