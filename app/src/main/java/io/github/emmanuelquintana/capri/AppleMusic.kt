package io.github.emmanuelquintana.capri

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale

/**
 * Apple Music without an account or a key. There is no free library API (MusicKit needs a paid developer account),
 * so the only list is a local "saved in Capri" list. Search uses the public iTunes Search API, and playing opens the
 * song in the Apple Music app (or its web page when the app is missing).
 */
object AppleMusic {
    private const val SEARCH = "https://itunes.apple.com/search"
    private const val PREFS = "applemusic"
    private const val KEY_SAVED = "saved"
    private const val LIST_SAVED = "saved"
    private const val LIST_LIBRARY = "library"
    private const val MAX_SAVED = 500
    private val HOSTS = setOf("music.apple.com", "itunes.apple.com", "geo.music.apple.com")

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun status(c: Context): JSONObject = JSONObject()
        .put("connected", true)
        .put("pending", false)
        .put("client", "")
        .put("error", "")
        .put("lists", true)
        .put("installed", MusicSession.installed(c, "applemusic"))
        .put("access", MusicSession.listening(c))

    /** Public iTunes Search API (no key). Results without a song page are dropped. */
    fun search(c: Context, query: String): JSONArray {
        val term = query.trim().take(200)
        if (term.isEmpty()) return JSONArray()
        val country = Locale.getDefault().country.uppercase(Locale.ROOT).takeIf { it.matches(Regex("[A-Z]{2}")) } ?: "US"
        val url = "$SEARCH?term=${Uri.encode(term)}&media=music&entity=song&limit=15&country=$country"
        val results = request(url).optJSONArray("results")
        val out = JSONArray()
        for (n in 0 until (results?.length() ?: 0)) {
            val item = results?.optJSONObject(n) ?: continue
            out.put(track(item) ?: continue)
        }
        return out
    }

    /** One iTunes result as a Capri song, or null when it has no usable id or song page. */
    private fun track(item: JSONObject): JSONObject? {
        val id = item.optString("trackId").takeIf { it.matches(Regex("[0-9]{1,20}")) } ?: return null
        val url = item.optString("trackViewUrl").takeIf { it.startsWith("https://") } ?: return null
        val image = item.optString("artworkUrl100").replace("100x100", "300x300").takeIf { it.startsWith("https://") }.orEmpty()
        return JSONObject()
            .put("id", id)
            .put("title", item.optString("trackName"))
            .put("artist", item.optString("artistName"))
            .put("duration", item.optLong("trackTimeMillis"))
            .put("image", image)
            .put("url", url)
    }

    /** The only list: "saved", with the number of songs saved in Capri. */
    fun playlists(c: Context): JSONArray = JSONArray().put(
        JSONObject()
            .put("id", LIST_SAVED)
            .put("name", LIST_SAVED)
            .put("image", "")
            .put("total", savedRows(c).size)
    )

    /** "saved" or "library" both give the songs saved in Capri, newest first. Any other list is empty. */
    fun listTracks(c: Context, list: String): JSONArray {
        if (list != LIST_SAVED && list != LIST_LIBRARY) return JSONArray()
        return JSONArray(savedRows(c))
    }

    /** Adds a song to the front of the saved list (a song already there moves to the front). */
    @Synchronized
    fun save(c: Context, track: JSONObject) {
        val id = track.optString("id").trim()
        require(id.isNotEmpty()) { "track" }
        val row = JSONObject()
            .put("id", id)
            .put("title", track.optString("title"))
            .put("artist", track.optString("artist"))
            .put("duration", track.optLong("duration"))
            .put("image", track.optString("image").takeIf { it.startsWith("https://") }.orEmpty())
            .put("url", track.optString("url"))
        val others = savedRows(c).filter { it.optString("id") != id }
        writeSaved(c, listOf(row) + others.take(MAX_SAVED - 1))
    }

    @Synchronized
    fun unsave(c: Context, id: String) {
        writeSaved(c, savedRows(c).filter { it.optString("id") != id })
    }

    /** Opens the song's Apple Music page in the app. Throws IllegalStateException("app") when nothing can open it. */
    fun play(c: Context, id: String, url: String) {
        require(id.matches(Regex("[0-9]{1,20}"))) { "track" }
        val link = Uri.parse(url)
        val host = link.host.orEmpty().lowercase(Locale.ROOT)
        require(link.scheme?.lowercase(Locale.ROOT) == "https" && host in HOSTS && link.port == -1 && link.userInfo == null) { "url" }
        if (!MusicSession.open(c, "applemusic", url)) throw IllegalStateException("app")
    }

    /** The saved songs as stored, newest first. A damaged value reads as an empty list. */
    private fun savedRows(c: Context): List<JSONObject> {
        val array = runCatching { JSONArray(prefs(c).getString(KEY_SAVED, "[]").orEmpty()) }.getOrElse { JSONArray() }
        return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }

    private fun writeSaved(c: Context, rows: List<JSONObject>) {
        prefs(c).edit().putString(KEY_SAVED, JSONArray(rows).toString()).apply()
    }

    /** Plain GET with timeouts; redirects are not followed. Errors carry only the HTTP code. */
    private fun request(url: String): JSONObject {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8000
            conn.readTimeout = 12000
            conn.instanceFollowRedirects = false
            conn.requestMethod = "GET"
            conn.setRequestProperty("Accept", "application/json")
            val code = conn.responseCode
            if (code !in 200..299) error("HTTP $code")
            return conn.inputStream.bufferedReader().use { JSONObject(it.readText()) }
        } finally {
            conn.disconnect()
        }
    }
}
