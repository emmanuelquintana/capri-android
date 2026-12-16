package io.github.emmanuelquintana.capri

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * YouTube Music through the YouTube Data API v3 (her library, playlists, search) with Google's device flow.
 * Each user brings their own OAuth client ("TVs and Limited Input devices"), as with Spotify; the secret and
 * the refresh token are sealed. Playback opens the song or list in the YouTube Music app.
 */
object YtMusic {
    private const val DEVICE_URL = "https://oauth2.googleapis.com/device/code"
    private const val TOKEN_URL = "https://oauth2.googleapis.com/token"
    private const val API = "https://www.googleapis.com/youtube/v3"
    private const val SCOPE = "https://www.googleapis.com/auth/youtube.readonly"
    private const val GRANT = "urn:ietf:params:oauth:grant-type:device_code"
    private const val LIBRARY = "library"
    private const val FALLBACK_URL = "https://www.google.com/device"
    private val VIDEO = Regex("[A-Za-z0-9_-]{11}")
    private val PLAYLIST = Regex("[A-Za-z0-9_-]{10,64}")

    private data class Token(val access: String, val expires: Long)
    private class Pending(
        val client: String, val secret: String, val device: String,
        val code: String, val url: String, val interval: Long, val until: Long,
    )

    /** A non-2xx answer from the API, kept whole so the caller can read its reason. */
    private class Http(val code: Int, val body: String) : RuntimeException("HTTP $code")

    private var token: Token? = null
    private var pending: Pending? = null
    private var issue = ""

    private fun prefs(c: Context) = c.getSharedPreferences("ytmusic", Context.MODE_PRIVATE)

    /** A string field of a JSON object that may be missing: "" when absent. */
    private fun JSONObject?.text(key: String): String = this?.optString(key) ?: ""

    fun connected(c: Context) = YtmWeb.connected(c) || prefs(c).contains("refresh")

    @Synchronized
    fun status(c: Context): JSONObject {
        val wait = pending
        val waiting = wait != null && wait.until > SystemClock.elapsedRealtime()
        return JSONObject().put("connected", connected(c)).put("web", YtmWeb.connected(c)).put("pending", waiting)
            .put("client", prefs(c).getString("client", "") ?: "").put("error", issue)
            .put("lists", true)
            .put("code", if (wait != null && waiting) wait.code else "")
            .put("url", if (wait != null && waiting) wait.url else "")
    }

    /**
     * Asks Google for a device code and shows it (status: code + url). A background thread polls until the
     * user approves it on the Google page, then keeps the refresh token.
     */
    fun connect(c: Context, client: String, secret: String) {
        val id = client.trim()
        val sec = secret.trim()
        require(id.matches(Regex("[A-Za-z0-9._-]{10,200}"))) { "client" }
        require(sec.matches(Regex("[A-Za-z0-9_.-]{8,200}"))) { "client" }
        synchronized(this) { issue = "" }
        val reply = form(DEVICE_URL, mapOf("client_id" to id, "scope" to SCOPE))
        val device = reply.optString("device_code")
        val userCode = reply.optString("user_code")
        if (device.isBlank() || userCode.isBlank()) {
            val failure = reply.optString("error")
            error(if (failure == "invalid_client" || failure == "unauthorized_client") "client" else "connection")
        }
        val raw = reply.optString("verification_url").ifBlank { reply.optString("verification_uri") }
        val url = if (raw.startsWith("https://")) raw else FALLBACK_URL
        val interval = reply.optLong("interval", 5).coerceIn(5L, 60L)
        val expires = reply.optLong("expires_in", 1800).coerceIn(60L, 3600L)
        val wait = Pending(id, sec, device, userCode, url, interval, SystemClock.elapsedRealtime() + expires * 1000)
        synchronized(this) { pending = wait }
        val app = c.applicationContext
        Threads.make { poll(app, wait) }.start()
    }

    /** Waits for the user's approval; stops when it is granted, denied, expired, or replaced by another connect. */
    private fun poll(app: Context, wait: Pending) {
        var interval = wait.interval
        var error = ""
        try {
            while (true) {
                Thread.sleep(interval * 1000)
                if (!isCurrent(wait)) return
                if (SystemClock.elapsedRealtime() > wait.until) { error = "timeout"; break }
                val reply = runCatching {
                    form(TOKEN_URL, mapOf(
                        "client_id" to wait.client, "client_secret" to wait.secret,
                        "device_code" to wait.device, "grant_type" to GRANT,
                    ))
                }.getOrNull() ?: continue
                if (reply.has("access_token")) {
                    val stored = synchronized(this) {
                        if (pending !== wait) false else {
                            keep(app, wait.client, wait.secret, reply, "")
                            true
                        }
                    }
                    if (!stored) return
                    break
                }
                when (reply.optString("error")) {
                    "authorization_pending" -> Unit
                    "slow_down" -> interval += 5
                    "access_denied" -> { error = "denied"; break }
                    "expired_token" -> { error = "timeout"; break }
                    "invalid_client", "unauthorized_client" -> { error = "client"; break }
                    else -> { error = "connection"; break }
                }
            }
        } catch (e: Exception) {
            val known = e is IllegalStateException && (e.message == "account" || e.message == "client")
            error = if (known) e.message.orEmpty() else "connection"
        } finally {
            synchronized(this) {
                if (pending === wait) {
                    pending = null
                    issue = error
                }
            }
        }
    }

    @Synchronized
    private fun isCurrent(wait: Pending) = pending === wait

    /** Stores what Google gave back (client, sealed secret, sealed refresh token) and the short-lived access token. */
    private fun keep(c: Context, client: String, secret: String, reply: JSONObject, previous: String) {
        val access = reply.optString("access_token")
        val refresh = reply.optString("refresh_token").ifBlank { previous }
        require(access.isNotBlank() && refresh.isNotBlank()) { "account" }
        val store = Store(c)
        prefs(c).edit().putString("client", client).putString("secret", store.seal(secret))
            .putString("refresh", store.seal(refresh)).apply()
        token = Token(access, SystemClock.elapsedRealtime() + (reply.optLong("expires_in", 3600) - 60).coerceAtLeast(30) * 1000)
    }

    /** Drops the account and remembers why, so the UI asks to connect again. */
    @Synchronized
    private fun drop(c: Context, reason: String) {
        pending = null
        token = null
        prefs(c).edit().clear().apply()
        issue = reason
    }

    @Synchronized
    fun disconnect(c: Context) {
        YtmWeb.disconnect(c)
        pending = null
        token = null
        issue = ""
        prefs(c).edit().clear().apply()
    }

    /** A valid access token, refreshed with the stored refresh token when the last one is old. */
    private fun access(c: Context): String {
        synchronized(this) {
            val cached = token
            if (cached != null && cached.expires > SystemClock.elapsedRealtime()) return cached.access
        }
        val p = prefs(c)
        val client = p.getString("client", null) ?: error("connect")
        val store = Store(c)
        val secret = p.getString("secret", null)?.let { store.open(it) } ?: ""
        val refresh = p.getString("refresh", null)?.let { store.open(it) }?.takeIf { it.isNotBlank() } ?: error("connect")
        val params = mutableMapOf("grant_type" to "refresh_token", "refresh_token" to refresh, "client_id" to client)
        if (secret.isNotBlank()) params["client_secret"] = secret
        val reply = form(TOKEN_URL, params)
        if (reply.optString("error") == "invalid_grant") {
            // Google's test-mode refresh tokens last 7 days: this account must connect again.
            drop(c, "account")
            error("account")
        }
        if (!reply.has("access_token")) error(if (reply.optString("error") == "invalid_client") "client" else "connection")
        synchronized(this) { keep(c, client, secret, reply, refresh) }
        return synchronized(this) { token?.access } ?: error("connect")
    }

    /** Reads a response body whatever its status: Google answers its errors as JSON with a 4xx code. */
    private fun readBody(conn: HttpURLConnection): Pair<Int, String> {
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
        return code to text
    }

    /** A form POST to Google's OAuth endpoints. */
    private fun form(url: String, params: Map<String, String>): JSONObject {
        val body = params.entries.joinToString("&") { (key, value) -> "${Uri.encode(key)}=${Uri.encode(value)}" }
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8000
            conn.readTimeout = 12000
            conn.instanceFollowRedirects = false
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
            conn.outputStream.use { it.write(body.toByteArray()) }
            val (_, text) = readBody(conn)
            return runCatching { JSONObject(text) }.getOrElse { error("connection") }
        } finally {
            conn.disconnect()
        }
    }

    private fun fetch(url: String, access: String): JSONObject {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8000
            conn.readTimeout = 12000
            conn.instanceFollowRedirects = false
            conn.requestMethod = "GET"
            conn.setRequestProperty("Authorization", "Bearer $access")
            val (code, text) = readBody(conn)
            if (code !in 200..299) throw Http(code, text)
            return JSONObject(text)
        } finally {
            conn.disconnect()
        }
    }

    private fun failure(e: Http): IllegalStateException = IllegalStateException(
        when {
            e.code == 403 && (e.body.contains("quotaExceeded") || e.body.contains("dailyLimitExceeded")) -> "quota"
            e.code == 403 && e.body.contains("insufficientPermissions") -> "scope"
            e.code == 401 -> "account"
            e.code == 429 -> "rate"
            else -> "HTTP ${e.code}"
        }
    )

    /** Converts an API error to its code; a quota error is also shown as the service's issue. */
    private fun apiError(e: Http): IllegalStateException {
        val mapped = failure(e)
        if (mapped.message == "quota") synchronized(this) { issue = "quota" }
        return mapped
    }

    /** One GET on the API; a 401 refreshes the token once and retries. */
    private fun api(c: Context, path: String, query: Map<String, String>): JSONObject {
        val url = "$API$path?" + query.entries.joinToString("&") { (key, value) -> "${Uri.encode(key)}=${Uri.encode(value)}" }
        return try {
            fetch(url, access(c))
        } catch (e: Http) {
            if (e.code != 401) throw apiError(e)
            synchronized(this) { token = null }
            try { fetch(url, access(c)) } catch (again: Http) { throw apiError(again) }
        }
    }

    /** Follows nextPageToken for at most 4 pages. */
    private fun pageItems(c: Context, path: String, query: Map<String, String>): JSONArray {
        val out = JSONArray()
        var next: String? = null
        var pages = 0
        do {
            val after = next
            val page = api(c, path, if (after == null) query else query + ("pageToken" to after))
            val rows = page.optJSONArray("items")
            for (n in 0 until (rows?.length() ?: 0)) rows?.optJSONObject(n)?.let { out.put(it) }
            next = page.optString("nextPageToken").takeIf { it.isNotBlank() }
            pages++
        } while (next != null && pages < 4)
        return out
    }

    /** The mid-size thumbnail from Google's image servers (https only), or "". */
    private fun cover(snippet: JSONObject?): String {
        val url = snippet?.optJSONObject("thumbnails")?.optJSONObject("medium")?.optString("url") ?: ""
        return if (url.startsWith("https://")) url else ""
    }

    private fun track(id: String, title: String, artist: String, image: String) = JSONObject()
        .put("id", id).put("title", title).put("artist", artist.removeSuffix(" - Topic"))
        .put("duration", 0L).put("image", image).put("url", "https://music.youtube.com/watch?v=$id")

    /** "PT3M20S" / "PT1H2M" / "P1DT2H" -> milliseconds; anything else is 0. */
    private fun isoMillis(iso: String): Long {
        val m = Regex("P(?:(\\d+)D)?(?:T(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?)?").matchEntire(iso) ?: return 0L
        fun part(i: Int): Long = m.groupValues[i].toLongOrNull() ?: 0L
        return (((part(1) * 24 + part(2)) * 60 + part(3)) * 60 + part(4)) * 1000
    }

    /** One batched /videos call per 50 ids fills in each track's duration; if it fails the durations stay 0. */
    private fun fillDurations(c: Context, tracks: JSONArray) {
        val ids = (0 until tracks.length()).map { tracks.getJSONObject(it).optString("id") }.distinct()
        for (chunk in ids.chunked(50)) {
            val durations = HashMap<String, Long>()
            runCatching {
                val rows = api(c, "/videos", mapOf("part" to "contentDetails", "id" to chunk.joinToString(","))).optJSONArray("items")
                for (n in 0 until (rows?.length() ?: 0)) {
                    rows?.optJSONObject(n)?.let { row ->
                        durations.put(row.optString("id"), isoMillis(row.optJSONObject("contentDetails").text("duration")))
                    }
                }
            }
            for (n in 0 until tracks.length()) {
                val t = tracks.getJSONObject(n)
                durations[t.optString("id")]?.let { t.put("duration", it) }
            }
        }
    }

    fun playlists(c: Context): JSONArray {
        if (YtmWeb.connected(c)) return YtmWeb.playlists(c)
        val result = JSONArray()
        val rows = pageItems(c, "/playlists", mapOf("part" to "snippet,contentDetails", "mine" to "true", "maxResults" to "50"))
        for (n in 0 until rows.length()) {
            val p = rows.optJSONObject(n) ?: continue
            val id = p.optString("id")
            if (!id.matches(PLAYLIST)) continue
            val snippet = p.optJSONObject("snippet")
            result.put(JSONObject().put("id", id)
                .put("name", snippet.text("title"))
                .put("image", cover(snippet))
                .put("total", p.optJSONObject("contentDetails")?.optInt("itemCount") ?: 0))
        }
        return result
    }

    private fun playlistTracks(c: Context, playlist: String): JSONArray {
        val result = JSONArray()
        val rows = pageItems(c, "/playlistItems", mapOf("part" to "snippet,contentDetails", "playlistId" to playlist, "maxResults" to "50"))
        for (n in 0 until rows.length()) {
            val item = rows.optJSONObject(n) ?: continue
            val snippet = item.optJSONObject("snippet") ?: continue
            val title = snippet.text("title")
            if (title == "Private video" || title == "Deleted video") continue
            val fromDetails = item.optJSONObject("contentDetails").text("videoId")
            val id = fromDetails.ifEmpty { snippet.optJSONObject("resourceId").text("videoId") }
            if (!id.matches(VIDEO)) continue
            result.put(track(id, title, snippet.text("videoOwnerChannelTitle"), cover(snippet)))
        }
        return result
    }

    /** "library" = your liked music: the "LM" list, or "LL" (the older liked videos) when LM fails or is empty. */
    fun listTracks(c: Context, list: String): JSONArray {
        if (YtmWeb.connected(c)) return YtmWeb.listTracks(c, list)
        val result: JSONArray
        if (list == LIBRARY) {
            val liked = runCatching { playlistTracks(c, "LM") }.getOrNull()
            result = if (liked != null && liked.length() > 0) liked else playlistTracks(c, "LL")
        } else {
            require(list.matches(PLAYLIST)) { "track" }
            result = playlistTracks(c, list)
        }
        fillDurations(c, result)
        return result
    }

    fun search(c: Context, query: String): JSONArray {
        val term = query.trim().take(200)
        if (term.isEmpty()) return JSONArray()
        if (YtmWeb.connected(c)) return YtmWeb.search(c, term)
        val rows = api(c, "/search", mapOf(
            "part" to "snippet", "type" to "video", "videoCategoryId" to "10", "maxResults" to "10", "q" to term,
        )).optJSONArray("items")
        val result = JSONArray()
        for (n in 0 until (rows?.length() ?: 0)) {
            val item = rows?.optJSONObject(n) ?: continue
            val id = item.optJSONObject("id").text("videoId")
            if (!id.matches(VIDEO)) continue
            val snippet = item.optJSONObject("snippet")
            result.put(track(id, snippet.text("title"), snippet.text("channelTitle"), cover(snippet)))
        }
        fillDurations(c, result)
        return result
    }

    /**
     * (1.16, Emma: "siempre abre la app y no reproduce") plays the song in YouTube Music from Capri's player: through
     * its media session without opening it when it can; else the app opens already playing it («play from search»).
     */
    fun play(c: Context, id: String, list: String = "", title: String = "", artist: String = "") {
        require(id.matches(VIDEO)) { "track" }
        val inList = list.isNotBlank() && list != LIBRARY
        if (inList) require(list.matches(PLAYLIST)) { "track" }
        val url = "https://music.youtube.com/watch?v=$id" + if (inList) "&list=$list" else ""
        val query = listOf(title, artist).filter { it.isNotBlank() }.joinToString(" ").take(200)
        if (MusicSession.playQuiet(c, "ytmusic", url, query, title)) return
        check(MusicSession.playInApp(c, "ytmusic", query, url)) { "app" }
    }
}
