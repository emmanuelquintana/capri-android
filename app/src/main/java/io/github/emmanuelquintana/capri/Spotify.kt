package io.github.emmanuelquintana.capri

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom

/** Spotify Connect through the official Web API. The developer Client ID is public; refresh tokens are sealed. */
object Spotify {
    private const val ACCOUNT = "https://accounts.spotify.com"
    private const val API = "https://api.spotify.com/v1"
        private const val SCOPE = "user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative user-library-read"
    private val NEED = SCOPE.split(" ")
    private data class Token(val access: String, val expires: Long)
    private var token: Token? = null
        private var issue = ""
    private val random = SecureRandom()

    private fun prefs(c: Context) = c.getSharedPreferences("spotify", Context.MODE_PRIVATE)

    fun connected(c: Context) = prefs(c).contains("refresh")

    @Synchronized
    fun status(c: Context) = JSONObject().put("connected", connected(c)).put("pending", exchanging || waiting?.let { it.until > SystemClock.elapsedRealtime() } == true)
        .put("client", prefs(c).getString("client", "").orEmpty()).put("error", issue).put("redirect", REDIRECT)
        .put("lists", connected(c) && (prefs(c).getString("scope", "") ?: "").split(" ").containsAll(NEED))

    private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    private fun randomKey() = encode(ByteArray(32).also { random.nextBytes(it) })

    /** The address to register in Spotify's dashboard: an own scheme, which Spotify accepts and Android hands back to Capri. */
    const val REDIRECT = "capri://spotify-callback"
    private class Wait(val client: String, val state: String, val verifier: String, val until: Long)
    private var waiting: Wait? = null

    @Synchronized
    fun connect(c: Context, id: String) {
        // (1.17) pasted IDs often carry spaces, line breaks or invisible characters: cleaned before checking
        val client = id.replace(Regex("[\\s\\u200B-\\u200D\\uFEFF]"), "")
        require(client.matches(Regex("[a-fA-F0-9]{32}"))) { "client" }
        issue = ""
        val state = randomKey()
        val verifier = randomKey()
        val challenge = encode(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))
        val url = Uri.parse("$ACCOUNT/authorize").buildUpon()
            .appendQueryParameter("client_id", client).appendQueryParameter("response_type", "code")
            .appendQueryParameter("redirect_uri", REDIRECT).appendQueryParameter("scope", SCOPE)
            .appendQueryParameter("state", state).appendQueryParameter("code_challenge_method", "S256")
            .appendQueryParameter("code_challenge", challenge).build()
        waiting = Wait(client, state, verifier, SystemClock.elapsedRealtime() + 180_000)
        try {
            Actions(c, Store(c)).openUrl(url.toString())
        } catch (e: Exception) {
            waiting = null
            throw e
        }
    }

    /** Spotify sent you back to capri://spotify-callback?code=…&state=… (MainActivity): finish the connection. */
    fun callback(c: Context, uri: Uri) {
        val app = c.applicationContext
        val wait: Wait
        synchronized(this) {
            wait = waiting ?: return
            if (uri.getQueryParameter("state") != wait.state) return
            waiting = null
            if (SystemClock.elapsedRealtime() > wait.until) { issue = "timeout"; return }
        }
        val code = uri.getQueryParameter("code")
        if (code == null) { synchronized(this) { issue = "denied" }; return }
        synchronized(this) { exchanging = true }
        Threads.make {
            var error = "connection"
            try {
                val reply = exchange(mapOf("grant_type" to "authorization_code", "code" to code,
                    "redirect_uri" to REDIRECT, "client_id" to wait.client, "code_verifier" to wait.verifier))
                synchronized(this) { keep(app, wait.client, reply, "") }
                error = ""
            } catch (e: Exception) {
                error = e.message.takeIf { it in setOf("denied", "rate", "account") }.orEmpty().ifEmpty { "connection" }
            } finally {
                synchronized(this) { exchanging = false; issue = error }
            }
        }.start()
    }
    private var exchanging = false

    @Synchronized
    fun disconnect(c: Context) {
        waiting = null
        issue = ""
        token = null
        prefs(c).edit().clear().apply()
    }

    private fun exchange(form: Map<String, String>): JSONObject {
        val body = form.entries.joinToString("&") { (key, value) -> "${Uri.encode(key)}=${Uri.encode(value)}" }
        return request("$ACCOUNT/api/token", "POST", "application/x-www-form-urlencoded", body)
    }

    private fun keep(c: Context, client: String, reply: JSONObject, previous: String) {
        val refresh = reply.optString("refresh_token").ifBlank { previous }
        val access = reply.optString("access_token")
        require(refresh.isNotBlank() && access.isNotBlank()) { "account" }
        if (!connected(c) || refresh != previous) prefs(c).edit().putString("client", client)
            .putString("refresh", Store(c).seal(refresh)).apply()
        reply.optString("scope").takeIf { it.isNotBlank() }?.let { prefs(c).edit().putString("scope", it).apply() }
        token = Token(access, SystemClock.elapsedRealtime() + (reply.optLong("expires_in", 3600) - 45).coerceAtLeast(30) * 1000)
    }

    @Synchronized
    private fun access(c: Context): String {
        token?.takeIf { it.expires > SystemClock.elapsedRealtime() }?.let { return it.access }
        val client = prefs(c).getString("client", null) ?: error("connect")
        val refresh = prefs(c).getString("refresh", null)?.let { Store(c).open(it) }?.takeIf { it.isNotBlank() } ?: error("connect")
        keep(c, client, exchange(mapOf("grant_type" to "refresh_token", "refresh_token" to refresh, "client_id" to client)), refresh)
        return token?.access ?: error("connect")
    }

    private fun api(c: Context, path: String, method: String = "GET", body: String? = null): JSONObject =
        request("$API$path", method, "application/json", body, access(c))

    private fun request(url: String, method: String, type: String, body: String?, access: String? = null): JSONObject {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8000
            conn.readTimeout = 12000
            conn.instanceFollowRedirects = false
            conn.requestMethod = method
            access?.let { conn.setRequestProperty("Authorization", "Bearer $it") }
            body?.let {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", type)
                conn.outputStream.use { stream -> stream.write(it.toByteArray()) }
            }
            return when (val code = conn.responseCode) {
                204 -> JSONObject()
                in 200..299 -> conn.inputStream.bufferedReader().use { JSONObject(it.readText()) }
                401 -> error("account")
                403 -> error(if (conn.errorStream?.bufferedReader()?.use { it.readText() }?.contains("scope", true) == true) "scope" else "premium")
                404 -> error("device")
                429 -> error("rate")
                else -> error("HTTP $code")
            }
        } finally {
            conn.disconnect()
        }
    }

    fun search(c: Context, query: String): JSONArray {
        val term = query.trim().take(200)
        if (term.isEmpty()) return JSONArray()
        val tracks = api(c, "/search?type=track&limit=10&q=${Uri.encode(term)}").optJSONObject("tracks")?.optJSONArray("items")
        val result = JSONArray()
        for (n in 0 until (tracks?.length() ?: 0)) {
            val item = tracks?.optJSONObject(n) ?: continue
            val id = item.optString("id")
            if (id.isBlank() || item.optBoolean("is_local") || (item.has("is_playable") && !item.optBoolean("is_playable"))) continue
            result.put(track(item))
        }
        return result
    }

    /** A mid-size cover from Spotify's own image servers (https only), or "". */
    private fun cover(images: JSONArray?): String {
        val list = images ?: return ""
        val pick = list.optJSONObject(if (list.length() > 1) 1 else 0) ?: return ""
        return pick.optString("url").takeIf { it.startsWith("https://") }.orEmpty()
    }

    private fun track(item: JSONObject) = JSONObject().put("id", item.optString("id")).put("title", item.optString("name"))
        .put("artist", item.optJSONArray("artists")?.let { list ->
            (0 until list.length()).mapNotNull { list.optJSONObject(it)?.optString("name") }.joinToString(", ")
        }.orEmpty())
        .put("duration", item.optLong("duration_ms"))
        .put("image", cover(item.optJSONObject("album")?.optJSONArray("images")))
        .put("url", "https://open.spotify.com/track/${item.optString("id")}")

    fun playlists(c: Context): JSONArray {
        val result = JSONArray()
        var path: String? = "/me/playlists?limit=50"
        var pages = 0
        while (path != null && pages++ < 4) {
            val page = api(c, path)
            val items = page.optJSONArray("items")
            for (n in 0 until (items?.length() ?: 0)) {
                val p = items?.optJSONObject(n) ?: continue
                result.put(JSONObject().put("id", p.optString("id")).put("name", p.optString("name")).put("image", cover(p.optJSONArray("images")))
                    .put("total", p.optJSONObject("tracks")?.optInt("total") ?: p.optJSONObject("items")?.optInt("total") ?: 0))
            }
            path = page.optString("next").takeIf { it.startsWith("$API/") }?.removePrefix(API)
        }
        return result
    }

    /** "library" = your liked songs; otherwise a playlist's id. */
    fun listTracks(c: Context, list: String): JSONArray {
        val result = JSONArray()
        if (list == "library") {
            val items = api(c, "/me/tracks?limit=50").optJSONArray("items")
            for (n in 0 until (items?.length() ?: 0)) items?.optJSONObject(n)?.optJSONObject("track")?.let { if (it.optString("id").isNotBlank()) result.put(track(it)) }
            return result
        }
        require(list.matches(Regex("[a-zA-Z0-9]{22}"))) { "track" }
        val page = runCatching { api(c, "/playlists/$list/tracks?limit=100") }.getOrElse { api(c, "/playlists/$list/items?limit=100") }
        val items = page.optJSONArray("items")
        for (n in 0 until (items?.length() ?: 0)) {
            val row = items?.optJSONObject(n) ?: continue
            val t = row.optJSONObject("track") ?: row.optJSONObject("item") ?: continue
            if (t.optString("id").isNotBlank() && !t.optBoolean("is_local")) result.put(track(t))
        }
        return result
    }

    /** Play a song (inside its list when you chose it from one), moving playback to this phone when nothing is active. */
    fun playTrack(c: Context, id: String, list: String = "") {
        require(id.matches(Regex("[a-zA-Z0-9]{22}"))) { "track" }
        val body = JSONObject().apply {
            if (list.matches(Regex("[a-zA-Z0-9]{22}"))) {
                put("context_uri", "spotify:playlist:$list")
                put("offset", JSONObject().put("uri", "spotify:track:$id"))
            } else put("uris", JSONArray(listOf("spotify:track:$id")))
        }.toString()
        withDevice(c) { d -> api(c, "/me/player/play?device_id=$d", "PUT", body) }
    }

    private var mine: Pair<String, Long>? = null

    /**
     * (1.13.0, Emma: "empezó a reproducir en otro dispositivo con la misma cuenta") the Spotify device that is THIS phone:
     * its name is the phone's own (Settings' device name or its model). Never "whichever was active": that was her other
     * device. With the Spotify app closed the phone isn't listed, so the app is opened and the list asked again.
     */
    private fun target(c: Context): String {
        mine?.let { if (SystemClock.elapsedRealtime() - it.second < 60_000) return it.first }
        // (1.13.0) a device she picked in the player's device list (Spotify Connect), while it still shows up
        prefs(c).getString("device", null)?.let { chosen ->
            val list = api(c, "/me/player/devices").optJSONArray("devices")
            val found = (0 until (list?.length() ?: 0)).any { list?.optJSONObject(it)?.optString("id") == chosen }
            if (found) { mine = chosen to SystemClock.elapsedRealtime(); return chosen }
            prefs(c).edit().remove("device").apply()
        }
        var opened = false
        var woken = false
        val wasInFront = MainActivity.inFront
        repeat(20) { attempt ->
            val list = api(c, "/me/player/devices").optJSONArray("devices")
            val devices = (0 until (list?.length() ?: 0)).mapNotNull { list?.optJSONObject(it) }.filter { !it.optBoolean("is_restricted") }
            val names = listOfNotNull(
                runCatching { android.provider.Settings.Global.getString(c.contentResolver, "device_name") }.getOrNull(),
                android.os.Build.MODEL, android.os.Build.DEVICE,
            ).map { it.lowercase() }.filter { it.length > 2 }
            val phones = devices.filter { it.optString("type") in setOf("Smartphone", "Tablet") }
            val pick = phones.firstOrNull { d -> names.any { d.optString("name").lowercase().contains(it) || it.contains(d.optString("name").lowercase()) } }
                ?: phones.singleOrNull()
            if (pick != null) {
                mine = pick.optString("id") to SystemClock.elapsedRealtime()
                // (1.14.0/1.16, Emma: "siempre abre Spotify") only when waking it in the background was not enough it
                // was opened: her player comes back to the front if she was in Capri, and the song plays from there
                if (opened && wasInFront) runCatching { MainActivity.openMusic(c) }
                return pick.optString("id")
            }
            // (1.16) first wake Spotify without showing it (a «play» media key, like headphones): it becomes this
            // phone's device in a few seconds. Only if it doesn't, its app is opened (as before).
            if (!woken) {
                woken = true
                if (MusicSession.wake(c, "spotify")) { if (attempt < 19) Thread.sleep(700); return@repeat }
            }
            if (!opened && attempt >= 8) {
                opened = true
                runCatching {
                    c.packageManager.getLaunchIntentForPackage("com.spotify.music")?.let {
                        c.startActivity(it.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
                    }
                }
            }
            if (attempt < 19) Thread.sleep(700)
        }
        error("device")
    }

    /** The devices of her account, this phone first: { id, name, type, active, mine }. */
    fun devices(c: Context): JSONArray {
        val list = api(c, "/me/player/devices").optJSONArray("devices")
        val names = listOfNotNull(
            runCatching { android.provider.Settings.Global.getString(c.contentResolver, "device_name") }.getOrNull(),
            android.os.Build.MODEL, android.os.Build.DEVICE,
        ).map { it.lowercase() }.filter { it.length > 2 }
        val chosen = prefs(c).getString("device", null)
        val rows = (0 until (list?.length() ?: 0)).mapNotNull { list?.optJSONObject(it) }.filter { !it.optBoolean("is_restricted") }.map { d ->
            val name = d.optString("name")
            val phone = d.optString("type") in setOf("Smartphone", "Tablet") && names.any { name.lowercase().contains(it) || it.contains(name.lowercase()) }
            JSONObject().put("id", d.optString("id")).put("name", name).put("type", d.optString("type"))
                .put("active", d.optBoolean("is_active")).put("mine", phone).put("chosen", chosen == d.optString("id") || (chosen == null && phone))
        }.sortedByDescending { it.optBoolean("mine") }
        return JSONArray(rows)
    }

    /** Moves playback to [id] (or back to this phone with ""), and remembers it. */
    fun transfer(c: Context, id: String) {
        mine = null
        if (id.isEmpty()) { prefs(c).edit().remove("device").apply(); return }
        require(id.matches(Regex("[a-zA-Z0-9]{10,60}"))) { "device" }
        prefs(c).edit().putString("device", id).apply()
        api(c, "/me/player", "PUT", JSONObject().put("device_ids", JSONArray(listOf(id))).put("play", true).toString())
        mine = id to SystemClock.elapsedRealtime()
    }

    /** Runs [call] with this phone's device id; a 404 (the id went stale) looks it up again once. */
    private fun withDevice(c: Context, call: (String) -> Unit) {
        try { call(target(c)) } catch (e: IllegalStateException) {
            if (e.message != "device") throw e
            mine = null
            call(target(c))
        }
    }

    fun state(c: Context): JSONObject {
        val player = api(c, "/me/player")
        val item = player.optJSONObject("item") ?: return JSONObject()
        return track(item).put("playing", player.optBoolean("is_playing")).put("position", player.optLong("progress_ms"))
    }

    fun control(c: Context, action: String, id: String = "", ms: Long = 0) {
        when (action) {
            "play" -> if (id.isNotEmpty()) playTrack(c, id) else withDevice(c) { d -> api(c, "/me/player/play?device_id=$d", "PUT") }
            "pause" -> withDevice(c) { d -> api(c, "/me/player/pause?device_id=$d", "PUT") }
            "next", "previous" -> withDevice(c) { d -> api(c, "/me/player/$action?device_id=$d", "POST") }
            "seek" -> api(c, "/me/player/seek?position_ms=${ms.coerceAtLeast(0)}", "PUT")
            // (1.14) the same shuffle and repeat as Spotify's own player (off / context = the list / track = this song)
            "shuffle-on", "shuffle-off" -> withDevice(c) { d -> api(c, "/me/player/shuffle?state=${action.endsWith("on")}&device_id=$d", "PUT") }
            "repeat-none", "repeat-all", "repeat-one" -> withDevice(c) { d ->
                val mode = when (action) { "repeat-all" -> "context"; "repeat-one" -> "track"; else -> "off" }
                api(c, "/me/player/repeat?state=$mode&device_id=$d", "PUT")
            }
            "rewind" -> control(c, "seek", ms = (state(c).optLong("position") - 10_000).coerceAtLeast(0))
            "toggle" -> control(c, if (state(c).optBoolean("playing")) "pause" else "play")
            else -> error("action")
        }
    }
}
