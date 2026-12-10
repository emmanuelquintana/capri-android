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

/**
 * TIDAL through its official API v2 (public client, OAuth 2.0 PKCE, no secret). The developer Client ID is public;
 * refresh tokens are sealed. The API cannot play audio: play() opens the track in the TIDAL app.
 */
object Tidal {
    private const val AUTHORIZE = "https://login.tidal.com/authorize"
    private const val TOKEN = "https://auth.tidal.com/v1/oauth2/token"
    private const val API = "https://openapi.tidal.com/v2"
    private const val SCOPE = "user.read collection.read playlists.read search.read"
    private val NEED = SCOPE.split(" ")
    private const val TRACK_INCLUDE = "items,items.artists,items.albums.coverArt"
    private const val SEARCH_INCLUDE = "include=tracks,tracks.artists,tracks.albums.coverArt"
    private val TRACK_ID = Regex("\\d{1,20}")
    private val LIST_ID = Regex("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
    private val CLIENT_ID = Regex("[A-Za-z0-9]{8,64}")
    private val COUNTRY = Regex("[A-Z]{2}")

    private data class Token(val access: String, val expires: Long)
    private var token: Token? = null
    private var issue = ""
    private var exchanging = false
    private val random = SecureRandom()

    private class Wait(val client: String, val state: String, val verifier: String, val until: Long)
    private var waiting: Wait? = null

    private fun prefs(c: Context) = c.getSharedPreferences("tidal", Context.MODE_PRIVATE)

    fun connected(c: Context) = prefs(c).contains("refresh")

    /** The address to register in TIDAL's developer portal: an own scheme, which TIDAL accepts and Android hands back to Capri. */
    const val REDIRECT = "capri://tidal-callback"

    @Synchronized
    fun status(c: Context): JSONObject {
        val granted = (prefs(c).getString("scope", "") ?: "").split(" ")
        return JSONObject().put("connected", connected(c))
            .put("pending", exchanging || waiting?.let { it.until > SystemClock.elapsedRealtime() } == true)
            .put("client", prefs(c).getString("client", "").orEmpty()).put("error", issue)
            .put("redirect", REDIRECT)
            .put("lists", connected(c) && granted.containsAll(NEED))
    }

    private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    private fun randomKey() = encode(ByteArray(32).also { random.nextBytes(it) })

    @Synchronized
    fun connect(c: Context, client: String) {
        val id = client.trim()
        require(CLIENT_ID.matches(id)) { "client" }
        issue = ""
        val state = randomKey()
        val verifier = randomKey()
        val challenge = encode(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))
        val url = Uri.parse(AUTHORIZE).buildUpon()
            .appendQueryParameter("response_type", "code").appendQueryParameter("client_id", id)
            .appendQueryParameter("redirect_uri", REDIRECT).appendQueryParameter("scope", SCOPE)
            .appendQueryParameter("code_challenge", challenge).appendQueryParameter("code_challenge_method", "S256")
            .appendQueryParameter("state", state).build()
        waiting = Wait(id, state, verifier, SystemClock.elapsedRealtime() + 180_000)
        try {
            Actions(c, Store(c)).openUrl(url.toString())
        } catch (e: Exception) {
            waiting = null
            throw e
        }
    }

    /** TIDAL sent you back to capri://tidal-callback?code=…&state=… (MainActivity): finish the connection. */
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
                synchronized(this) { keep(app, wait.client, reply, "", SCOPE) }
                error = ""
            } catch (e: Exception) {
                error = e.message.takeIf { it in setOf("denied", "rate", "account") }.orEmpty().ifEmpty { "connection" }
            } finally {
                synchronized(this) { exchanging = false; issue = error }
            }
        }.start()
    }

    @Synchronized
    fun disconnect(c: Context) {
        waiting = null
        issue = ""
        token = null
        prefs(c).edit().clear().apply()
    }

    private fun exchange(form: Map<String, String>): JSONObject {
        val body = form.entries.joinToString("&") { (key, value) -> "${Uri.encode(key)}=${Uri.encode(value)}" }
        return request(TOKEN, "application/json", form = body)
    }

    /** Stores the refresh token (sealed) and keeps the access token in memory. [requested] is the scope asked for, used when TIDAL doesn't echo one. */
    private fun keep(c: Context, client: String, reply: JSONObject, previous: String, requested: String = "") {
        val refresh = reply.optString("refresh_token").ifBlank { previous }
        val access = reply.optString("access_token")
        require(refresh.isNotBlank() && access.isNotBlank()) { "account" }
        if (!connected(c) || refresh != previous) prefs(c).edit().putString("client", client)
            .putString("refresh", Store(c).seal(refresh)).apply()
        reply.optString("scope").ifBlank { requested }.takeIf { it.isNotBlank() }
            ?.let { prefs(c).edit().putString("scope", it).apply() }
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

    /** A JSON:API GET on the v2 base. A missing scope or a rejected account is shown as the service error, so the UI asks to reconnect. */
    private fun api(c: Context, path: String): JSONObject {
        try {
            return request("$API$path", "application/vnd.api+json", access = access(c))
        } catch (e: IllegalStateException) {
            val why = e.message.orEmpty()
            if (why == "scope" || why == "account") synchronized(this) {
                issue = why
                if (why == "scope") prefs(c).edit().remove("scope").apply()
            }
            throw e
        }
    }

    private fun request(url: String, accept: String, access: String? = null, form: String? = null): JSONObject {
        val conn = URL(url).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 8000
            conn.readTimeout = 12000
            conn.instanceFollowRedirects = false
            conn.setRequestProperty("Accept", accept)
            access?.let { conn.setRequestProperty("Authorization", "Bearer $it") }
            form?.let {
                conn.requestMethod = "POST"
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                conn.outputStream.use { stream -> stream.write(it.toByteArray()) }
            }
            return when (val code = conn.responseCode) {
                204 -> JSONObject()
                in 200..299 -> conn.inputStream.bufferedReader().use { JSONObject(it.readText()) }
                401 -> error("account")
                403 -> error(if (conn.errorStream?.bufferedReader()?.use { it.readText() }?.contains("scope", true) == true) "scope" else "forbidden")
                429 -> error("rate")
                else -> error("HTTP $code")
            }
        } finally {
            conn.disconnect()
        }
    }

    /** The user's country code (cached), needed by every catalogue call. */
    private fun country(c: Context): String {
        prefs(c).getString("country", null)?.let { return it }
        // Follows TIDAL's v2 reference: GET /users/me -> data.attributes.country
        val code = api(c, "/users/me").optJSONObject("data")?.optJSONObject("attributes")?.optString("country").orEmpty()
        if (!COUNTRY.matches(code)) return "US"
        prefs(c).edit().putString("country", code).apply()
        return code
    }

    /** JSON:API `included` resources, keyed by "type:id". */
    private fun included(doc: JSONObject): Map<String, JSONObject> {
        val map = HashMap<String, JSONObject>()
        val list = doc.optJSONArray("included")
        for (n in 0 until (list?.length() ?: 0)) {
            val res = list?.optJSONObject(n) ?: continue
            val key = "${res.optString("type")}:${res.optString("id")}"
            if (!map.containsKey(key)) map[key] = res
        }
        return map
    }

    /** The resource identifiers in `data` ({type, id}). */
    private fun identifiers(doc: JSONObject): List<JSONObject> {
        val list = doc.optJSONArray("data") ?: return emptyList()
        return (0 until list.length()).mapNotNull { list.optJSONObject(it) }
    }

    /** The identifiers of one relationship of a resource. */
    private fun related(node: JSONObject?, rel: String): List<JSONObject> {
        val list = node?.optJSONObject("relationships")?.optJSONObject(rel)?.optJSONArray("data") ?: return emptyList()
        return (0 until list.length()).mapNotNull { list.optJSONObject(it) }
    }

    /** Follows links.next (a cursor) for at most 4 pages. */
    private fun pages(c: Context, first: String, each: (JSONObject) -> Unit) {
        var path: String? = first
        var count = 0
        while (path != null && count++ < 4) {
            val doc = api(c, path)
            each(doc)
            val next = doc.optJSONObject("links")?.optString("next").orEmpty()
            path = when {
                next.startsWith("$API/") -> next.removePrefix(API)
                next.startsWith("/") && !next.startsWith("//") -> next
                else -> null
            }
        }
    }

    /** The "PT3M20S" duration as milliseconds (0 when it can't be read). */
    private fun duration(iso: String): Long {
        val m = Regex("^PT(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+(?:\\.\\d+)?)S)?$").find(iso) ?: return 0L
        val hours = m.groupValues[1].toLongOrNull() ?: 0L
        val minutes = m.groupValues[2].toLongOrNull() ?: 0L
        val seconds = m.groupValues[3].toDoubleOrNull() ?: 0.0
        return (hours * 3600 + minutes * 60) * 1000 + (seconds * 1000).toLong()
    }

    /** An image near 320 px with an https link, from a list of { href, meta }; "" when there is none. */
    private fun image(list: JSONArray?): String {
        val options = (0 until (list?.length() ?: 0)).mapNotNull { list?.optJSONObject(it) }
            .filter { it.optString("href").startsWith("https://") }
        return options.sortedBy { Math.abs((it.optJSONObject("meta")?.optInt("width", 0) ?: 0) - 320) }
            .firstOrNull()?.optString("href").orEmpty()
    }

    /** A track resource (with its included artists and cover) as { id, title, artist, duration, image, url }, or null. */
    private fun track(res: JSONObject, inc: Map<String, JSONObject>): JSONObject? {
        val id = res.optString("id")
        if (!TRACK_ID.matches(id)) return null
        val attrs = res.optJSONObject("attributes") ?: JSONObject()
        val artist = related(res, "artists").mapNotNull { ref ->
            inc["artists:${ref.optString("id")}"]?.optJSONObject("attributes")?.optString("name")?.takeIf { it.isNotBlank() }
        }.joinToString(", ")
        val art = related(res, "albums").firstOrNull()
            ?.let { inc["albums:${it.optString("id")}"] }
            ?.let { related(it, "coverArt").firstOrNull() }
            ?.let { inc["artworks:${it.optString("id")}"] }
            ?.optJSONObject("attributes")?.optJSONArray("files")
        return JSONObject().put("id", id).put("title", attrs.optString("title")).put("artist", artist)
            .put("duration", duration(attrs.optString("duration"))).put("image", image(art))
            .put("url", "https://tidal.com/browse/track/$id")
    }

    /** A playlist resource as { id, name, image, total }, or null. */
    private fun playlist(res: JSONObject): JSONObject? {
        val id = res.optString("id")
        if (!LIST_ID.matches(id)) return null
        val attrs = res.optJSONObject("attributes") ?: JSONObject()
        return JSONObject().put("id", id).put("name", attrs.optString("name"))
            .put("image", image(attrs.optJSONArray("imageLinks"))).put("total", attrs.optInt("numberOfItems"))
    }

    /** Adds the tracks of [refs] (video items are skipped) to [out], at most [limit] in total. */
    private fun tracksOf(refs: List<JSONObject>, inc: Map<String, JSONObject>, out: JSONArray, limit: Int = Int.MAX_VALUE) {
        for (ref in refs) {
            if (out.length() >= limit) return
            if (ref.optString("type") == "videos") continue
            val res = inc["tracks:${ref.optString("id")}"] ?: continue
            track(res, inc)?.let { out.put(it) }
        }
    }

    fun search(c: Context, query: String): JSONArray {
        val term = query.trim().take(200)
        if (term.isEmpty()) return JSONArray()
        val market = country(c)
        val (doc, refs) = try {
            // Follows TIDAL's v2 reference: GET /searchResults/{query}/relationships/tracks
            val direct = api(c, "/searchResults/${Uri.encode(term)}/relationships/tracks?countryCode=$market&$SEARCH_INCLUDE")
            direct to identifiers(direct)
        } catch (e: IllegalStateException) {
            if (e.message != "HTTP 400" && e.message != "HTTP 404") throw e
            // Follows TIDAL's v2 reference: GET /searchResults?filter[query]=… (the tracks relationship of data[0])
            val full = api(c, "/searchResults?filter[query]=${Uri.encode(term)}&countryCode=$market&$SEARCH_INCLUDE")
            full to related(identifiers(full).firstOrNull(), "tracks")
        }
        val result = JSONArray()
        tracksOf(refs, included(doc), result, 10)
        return result
    }

    fun playlists(c: Context): JSONArray {
        val market = country(c)
        val result = JSONArray()
        // Follows TIDAL's v2 reference: GET /userCollectionPlaylists/me/relationships/items
        pages(c, "/userCollectionPlaylists/me/relationships/items?countryCode=$market&include=items") { doc ->
            val inc = included(doc)
            for (ref in identifiers(doc)) {
                playlist(inc["playlists:${ref.optString("id")}"] ?: continue)?.let { result.put(it) }
            }
        }
        return result
    }

    /** "library" = your favourite tracks; otherwise a playlist's UUID. */
    fun listTracks(c: Context, list: String): JSONArray {
        require(list == "library" || LIST_ID.matches(list)) { "list" }
        val market = country(c)
        val path = if (list == "library") {
            // Follows TIDAL's v2 reference: GET /userCollectionTracks/me/relationships/items (the id is the literal "me")
            "/userCollectionTracks/me/relationships/items?countryCode=$market&include=$TRACK_INCLUDE"
        } else {
            // Follows TIDAL's v2 reference: GET /playlists/{uuid}/relationships/items
            "/playlists/$list/relationships/items?countryCode=$market&include=$TRACK_INCLUDE"
        }
        val result = JSONArray()
        pages(c, path) { doc -> tracksOf(identifiers(doc), included(doc), result) }
        return result
    }

    /**
     * TIDAL's API cannot play audio, so the track opens in the TIDAL app (MusicSession). [list] is validated but the app
     * opens the track alone.
     */
    fun play(c: Context, id: String, list: String = "") {
        require(TRACK_ID.matches(id)) { "track" }
        if (list.isNotEmpty()) require(list == "library" || LIST_ID.matches(list)) { "list" }
        if (!MusicSession.open(c, "tidal", "https://tidal.com/browse/track/$id")) error("app")
    }
}
