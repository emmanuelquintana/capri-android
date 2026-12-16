package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * YouTube Music with just her Google login (1.16): she signs in once inside Capri (YtmLoginActivity), the cookies of
 * music.youtube.com are kept sealed, and her library, playlists and search are read from the same private service the
 * website uses, signed with the SAPISIDHASH header. No Google Cloud project, Client ID or secret.
 * Playback still opens the song in the YouTube Music app (YtMusic.play).
 */
object YtmWeb {
    private const val ORIGIN = "https://music.youtube.com"
    private const val API = "$ORIGIN/youtubei/v1"
    private const val SONGS = "EgWKAQIIAWoMEA4QChADEAQQCRAF"
    private const val AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0"
    private val VIDEO = Regex("[A-Za-z0-9_-]{11}")

    private fun prefs(c: Context) = c.getSharedPreferences("ytmweb", Context.MODE_PRIVATE)

    fun connected(c: Context) = prefs(c).contains("cookie")

    /** Keeps the cookie header of music.youtube.com once it carries a signed-in session; false when it does not. */
    fun save(c: Context, cookie: String): Boolean {
        if (!cookie.contains("SAPISID=")) return false
        val full = if (cookie.contains("SOCS=")) cookie else "$cookie; SOCS=CAI"
        prefs(c).edit().putString("cookie", Store(c).seal(full)).apply()
        return true
    }

    fun disconnect(c: Context) {
        prefs(c).edit().clear().apply()
        runCatching {
            val jar = android.webkit.CookieManager.getInstance()
            jar.removeAllCookies(null)
            jar.flush()
        }
    }

    private fun cookie(c: Context): String =
        prefs(c).getString("cookie", null)?.let { Store(c).open(it) }?.takeIf { it.isNotBlank() } ?: error("connect")

    private fun sapisid(cookie: String): String {
        val parts = cookie.split(";").map { it.trim() }
        fun value(name: String) = parts.firstOrNull { it.startsWith("$name=") }?.substringAfter('=').orEmpty()
        return value("SAPISID").ifBlank { value("__Secure-3PAPISID") }
    }

    private fun sha1(text: String) = MessageDigest.getInstance("SHA-1").digest(text.toByteArray()).joinToString("") { "%02x".format(it) }

    private fun clientVersion(): String {
        val fmt = SimpleDateFormat("yyyyMMdd", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
        return "1.${fmt.format(Date())}.01.00"
    }

    /** One POST to the service; 401/403 means the session ended (the cookie is dropped so the UI asks to sign in again). */
    private fun post(c: Context, path: String, extra: JSONObject): JSONObject {
        val cookie = cookie(c)
        val sid = sapisid(cookie)
        val stamp = System.currentTimeMillis() / 1000
        val body = JSONObject(extra.toString()).put("context", JSONObject().put("client", JSONObject()
            .put("clientName", "WEB_REMIX").put("clientVersion", clientVersion()).put("hl", Locale.getDefault().language)))
        val conn = URL("$API/$path?prettyPrint=false").openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8000
            conn.readTimeout = 15000
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            conn.setRequestProperty("User-Agent", AGENT)
            conn.setRequestProperty("Origin", ORIGIN)
            conn.setRequestProperty("Referer", "$ORIGIN/")
            conn.setRequestProperty("X-Goog-AuthUser", "0")
            conn.setRequestProperty("X-Origin", ORIGIN)
            conn.setRequestProperty("Cookie", cookie)
            if (sid.isNotBlank()) conn.setRequestProperty("Authorization", "SAPISIDHASH ${stamp}_" + sha1("$stamp $sid $ORIGIN"))
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = conn.responseCode
            if (code == 401 || code == 403) {
                prefs(c).edit().clear().apply()
                error("account")
            }
            if (code !in 200..299) error("HTTP $code")
            return JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
        } finally {
            conn.disconnect()
        }
    }

    // ---- reading the answers: the layout changes now and then, so look for the pieces instead of following a fixed path ----

    private fun find(node: Any?, key: String, out: MutableList<JSONObject>) {
        when (node) {
            is JSONObject -> node.keys().forEach { k ->
                val v = node.opt(k)
                if (k == key && v is JSONObject) out.add(v) else find(v, key, out)
            }
            is JSONArray -> for (i in 0 until node.length()) find(node.opt(i), key, out)
        }
    }

    private fun all(root: JSONObject, key: String) = ArrayList<JSONObject>().also { find(root, key, it) }

    private fun firstText(node: JSONObject?): String = node?.optJSONObject("text")?.optJSONArray("runs")?.optJSONObject(0)?.optString("text").orEmpty()

    private fun runs(node: JSONObject?): List<String> {
        val arr = node?.optJSONObject("text")?.optJSONArray("runs") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { arr.optJSONObject(it)?.optString("text") }
    }

    private fun image(node: JSONObject): String {
        val found = ArrayList<String>()
        fun urls(n: Any?) {
            when (n) {
                is JSONObject -> n.keys().forEach { k ->
                    val v = n.opt(k)
                    if (k == "thumbnails" && v is JSONArray) {
                        for (i in 0 until v.length()) v.optJSONObject(i)?.optString("url")?.let(found::add)
                    } else urls(v)
                }
                is JSONArray -> for (i in 0 until n.length()) urls(n.opt(i))
            }
        }
        urls(node)
        return found.lastOrNull { it.startsWith("https://") }.orEmpty()
    }

    private fun clock(text: String): Long {
        val parts = text.trim().split(":").map { it.toLongOrNull() ?: return 0L }
        return parts.fold(0L) { acc, n -> acc * 60 + n } * 1000
    }

    private fun videoId(row: JSONObject): String {
        row.optJSONObject("playlistItemData")?.optString("videoId")?.takeIf { it.matches(VIDEO) }?.let { return it }
        val ids = ArrayList<String>()
        fun walk(n: Any?) {
            when (n) {
                is JSONObject -> n.keys().forEach { k ->
                    val v = n.opt(k)
                    if (k == "videoId" && v is String && v.matches(VIDEO)) ids.add(v) else walk(v)
                }
                is JSONArray -> for (i in 0 until n.length()) walk(n.opt(i))
            }
        }
        walk(row)
        return ids.firstOrNull().orEmpty()
    }

    private fun track(row: JSONObject): JSONObject? {
        val id = videoId(row)
        if (id.isEmpty()) return null
        val cols = row.optJSONArray("flexColumns") ?: return null
        fun col(i: Int) = cols.optJSONObject(i)?.optJSONObject("musicResponsiveListItemFlexColumnRenderer")
        val title = firstText(col(0))
        if (title.isEmpty()) return null
        // the second column: "Artist • Album • 3:45" (songs from search start with the type, e.g. "Song • Artist • …")
        val bits = runs(col(1)).map { it.trim() }.filter { it.isNotEmpty() && it != "•" }
        val kinds = setOf("Song", "Video", "Canción", "Vídeo", "Chanson", "Música", "Musik", "Brano")
        val artist = (if (bits.firstOrNull() in kinds) bits.drop(1) else bits).firstOrNull().orEmpty()
        val fixed = row.optJSONArray("fixedColumns")?.optJSONObject(0)?.optJSONObject("musicResponsiveListItemFixedColumnRenderer")
        val duration = clock(firstText(fixed).ifEmpty { bits.lastOrNull { Regex("\\d+(:\\d+)+").matches(it) }.orEmpty() })
        return JSONObject().put("id", id).put("title", title).put("artist", artist).put("duration", duration)
            .put("image", image(row)).put("url", "$ORIGIN/watch?v=$id")
    }

    private fun tracks(root: JSONObject): JSONArray {
        val out = JSONArray()
        val seen = HashSet<String>()
        for (row in all(root, "musicResponsiveListItemRenderer")) {
            val t = track(row) ?: continue
            if (seen.add(t.optString("id"))) out.put(t)
        }
        return out
    }

    private fun continuation(root: JSONObject): String {
        all(root, "nextContinuationData").firstOrNull()?.optString("continuation")?.takeIf { it.isNotBlank() }?.let { return it }
        return all(root, "continuationCommand").firstOrNull()?.optString("token").orEmpty()
    }

    fun playlists(c: Context): JSONArray {
        val root = post(c, "browse", JSONObject().put("browseId", "FEmusic_liked_playlists"))
        val out = JSONArray()
        val seen = HashSet<String>()
        for (card in all(root, "musicTwoRowItemRenderer")) {
            val browse = card.optJSONObject("navigationEndpoint")?.optJSONObject("browseEndpoint")?.optString("browseId").orEmpty()
            if (!browse.startsWith("VL")) continue
            val id = browse.removePrefix("VL")
            if (id == "LM" || !seen.add(id)) continue
            val name = card.optJSONObject("title")?.optJSONArray("runs")?.optJSONObject(0)?.optString("text").orEmpty()
            if (name.isEmpty()) continue
            val subtitle = runs(JSONObject().put("text", card.optJSONObject("subtitle") ?: JSONObject())).joinToString("")
            val total = Regex("(\\d+)").find(subtitle)?.value?.toIntOrNull() ?: 0
            out.put(JSONObject().put("id", id).put("name", name).put("image", image(card)).put("total", total))
        }
        return out
    }

    /** "library" = her liked music ("LM"); any other list is a playlist id. Follows up to 4 more pages. */
    fun listTracks(c: Context, list: String): JSONArray {
        val id = if (list == "library") "LM" else list
        require(id.matches(Regex("[A-Za-z0-9_-]{2,64}"))) { "track" }
        var page = post(c, "browse", JSONObject().put("browseId", "VL$id"))
        val out = tracks(page)
        var pages = 0
        while (pages < 4) {
            val next = continuation(page)
            if (next.isEmpty()) break
            page = runCatching { post(c, "browse", JSONObject().put("continuation", next)) }.getOrNull() ?: break
            val more = tracks(page)
            if (more.length() == 0) break
            for (i in 0 until more.length()) out.put(more.get(i))
            pages++
        }
        return out
    }

    fun search(c: Context, query: String): JSONArray {
        val term = query.trim().take(200)
        if (term.isEmpty()) return JSONArray()
        val songs = tracks(post(c, "search", JSONObject().put("query", term).put("params", SONGS)))
        if (songs.length() > 0) return songs
        return tracks(post(c, "search", JSONObject().put("query", term)))
    }
}
