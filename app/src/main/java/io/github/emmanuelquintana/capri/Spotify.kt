package io.github.emmanuelquintana.capri

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom

/** Spotify Connect through the official Web API. The developer Client ID is public; refresh tokens are sealed. */
object Spotify {
    private const val ACCOUNT = "https://accounts.spotify.com"
    private const val API = "https://api.spotify.com/v1"
    private const val PATH = "/capri/spotify"
    private const val SCOPE = "user-read-playback-state user-modify-playback-state"
    private data class Token(val access: String, val expires: Long)
    private var token: Token? = null
    private var pending: ServerSocket? = null
    private var issue = ""
    private val random = SecureRandom()

    private fun prefs(c: Context) = c.getSharedPreferences("spotify", Context.MODE_PRIVATE)

    fun connected(c: Context) = prefs(c).contains("refresh")

    @Synchronized
    fun status(c: Context) = JSONObject().put("connected", connected(c)).put("pending", pending != null)
        .put("client", prefs(c).getString("client", "").orEmpty()).put("error", issue)

    private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    private fun randomKey() = encode(ByteArray(32).also { random.nextBytes(it) })

    @Synchronized
    fun connect(c: Context, id: String) {
        val client = id.trim()
        require(client.matches(Regex("[a-fA-F0-9]{32}"))) { "client" }
        val app = c.applicationContext
        pending?.close()
        issue = ""
        val server = ServerSocket(0, 8, InetAddress.getByName("127.0.0.1")).apply { soTimeout = 500 }
        pending = server
        val redirect = "http://127.0.0.1:${server.localPort}$PATH"
        val state = randomKey()
        val verifier = randomKey()
        val challenge = encode(MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray()))
        val url = Uri.parse("$ACCOUNT/authorize").buildUpon()
            .appendQueryParameter("client_id", client).appendQueryParameter("response_type", "code")
            .appendQueryParameter("redirect_uri", redirect).appendQueryParameter("scope", SCOPE)
            .appendQueryParameter("state", state).appendQueryParameter("code_challenge_method", "S256")
            .appendQueryParameter("code_challenge", challenge).build()
        try {
            Actions(c, Store(c)).openUrl(url.toString())
        } catch (e: Exception) {
            server.close()
            pending = null
            throw e
        }
        Threads.make {
            var error = "timeout"
            try {
                val code = callback(server, state)
                if (code != null) {
                    val reply = exchange(mapOf("grant_type" to "authorization_code", "code" to code,
                        "redirect_uri" to redirect, "client_id" to client, "code_verifier" to verifier))
                    synchronized(this) {
                        if (pending === server) keep(app, client, reply, "")
                    }
                    error = ""
                }
            } catch (e: Exception) {
                error = e.message.takeIf { it in setOf("denied", "rate", "account") }.orEmpty().ifEmpty { "connection" }
            } finally {
                runCatching { server.close() }
                synchronized(this) {
                    if (pending === server) {
                        pending = null
                        issue = error
                    }
                }
            }
        }.start()
    }

    private fun callback(server: ServerSocket, state: String): String? {
        val until = SystemClock.elapsedRealtime() + 180_000
        while (!server.isClosed && SystemClock.elapsedRealtime() < until) {
            val socket = try { server.accept() } catch (_: SocketTimeoutException) { continue }
            socket.use {
                it.soTimeout = 1000
                val request = runCatching {
                    val input = it.getInputStream().buffered()
                    val line = StringBuilder()
                    while (line.length < 8192) {
                        val b = input.read()
                        if (b < 0 || b == 10) break
                        line.append(b.toChar())
                    }
                    line.toString()
                }.getOrDefault("")
                val match = Regex("^GET (/[^ ]+) HTTP/1\\.[01]\\s*$").matchEntire(request)
                val url = match?.groupValues?.get(1)?.let { target -> Uri.parse("http://127.0.0.1$target") }
                val valid = url?.path == PATH && url.getQueryParameter("state") == state
                val code = if (valid) url?.getQueryParameter("code") else null
                val reply = if (valid) "200 OK" else "400 Bad Request"
                val text = if (code != null) "Vuelve a Capri / Return to Capri" else "Spotify"
                runCatching { it.getOutputStream().write("HTTP/1.1 $reply\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n$text".toByteArray()) }
                if (valid) return code ?: error("denied")
            }
        }
        return null
    }

    @Synchronized
    fun disconnect(c: Context) {
        pending?.close()
        pending = null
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
                400, 401 -> error("account")
                403 -> error("premium")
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

    private fun track(item: JSONObject) = JSONObject().put("id", item.optString("id")).put("title", item.optString("name"))
        .put("artist", item.optJSONArray("artists")?.let { list ->
            (0 until list.length()).mapNotNull { list.optJSONObject(it)?.optString("name") }.joinToString(", ")
        }.orEmpty())
        .put("duration", item.optLong("duration_ms"))
        .put("url", "https://open.spotify.com/track/${item.optString("id")}")

    fun state(c: Context): JSONObject {
        val player = api(c, "/me/player")
        val item = player.optJSONObject("item") ?: return JSONObject()
        return track(item).put("playing", player.optBoolean("is_playing")).put("position", player.optLong("progress_ms"))
    }

    fun control(c: Context, action: String, id: String = "", ms: Long = 0) {
        when (action) {
            "play" -> {
                require(id.isEmpty() || id.matches(Regex("[a-zA-Z0-9]{22}"))) { "track" }
                api(c, "/me/player/play", "PUT", id.takeIf { it.isNotEmpty() }?.let {
                    JSONObject().put("uris", JSONArray(listOf("spotify:track:$it"))).toString()
                })
            }
            "pause" -> api(c, "/me/player/pause", "PUT")
            "next", "previous" -> api(c, "/me/player/$action", "POST")
            "seek" -> api(c, "/me/player/seek?position_ms=${ms.coerceAtLeast(0)}", "PUT")
            "rewind" -> control(c, "seek", ms = (state(c).optLong("position") - 10_000).coerceAtLeast(0))
            "toggle" -> control(c, if (state(c).optBoolean("playing")) "pause" else "play")
            else -> error("action")
        }
    }
}
