package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** User-selected OpenAI-compatible ASR/TTS endpoint. Nothing is uploaded until the user uses it. */
object LocalVoiceApi {
    private const val URL_KEY = "localVoiceUrl"
    private const val MODEL_KEY = "localVoiceModel"
    private const val KEY_KEY = "localVoiceKey"

    fun url(c: Context) = Store(c).configString(URL_KEY).orEmpty()
    fun model(c: Context) = Store(c).configString(MODEL_KEY).orEmpty()
    fun key(c: Context) = Store(c).open(Store(c).configString(KEY_KEY).orEmpty())

    private fun prefs(c: Context) = c.getSharedPreferences("assistant", Context.MODE_PRIVATE)
    fun active(c: Context) = prefs(c).getBoolean("active", false)

    private val models = setOf("faster-whisper", "whisper-1", "nova-2")

    fun enable(c: Context, on: Boolean): Boolean {
        if (on && (valid(url(c)) == null || model(c) !in models || key(c).isBlank())) return false
        prefs(c).edit().putBoolean("active", on)
            .putString("host", url(c)).putString("model", model(c)).apply()
        return true
    }

    /** Solo después de confirmar el nombre localmente y comprobar la voz del propietario. */
    fun refine(c: Context, pcm: ShortArray, lang: String, current: () -> Boolean): String? {
        if (!active(c) || !current() || pcm.size !in 1600..320000) return null
        val base = valid(url(c)) ?: return null
        val id = model(c)
        if (id !in models) return null
        if (prefs(c).getString("host", null) != base || prefs(c).getString("model", null) != id) return null
        val secret = key(c)
        if (secret.isBlank()) return null
        val bytes = java.nio.ByteBuffer.allocate(pcm.size * 2).order(java.nio.ByteOrder.LITTLE_ENDIAN)
        bytes.asShortBuffer().put(pcm)
        val body = CloudEar.wav(bytes.array())
        val conn = URL("$base/v1/capri/transcribe").openConnection() as HttpURLConnection
        try {
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 1200
            conn.readTimeout = 3500
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.setFixedLengthStreamingMode(body.size)
            conn.setRequestProperty("Content-Type", "audio/wav")
            conn.setRequestProperty("X-Language", lang)
            conn.setRequestProperty("X-Model", id)
            conn.setRequestProperty("Authorization", "Bearer $secret")
            if (!current() || !active(c)) return null
            conn.outputStream.use { it.write(body) }
            if (conn.responseCode != 200 || !current() || !active(c)) return null
            val size = conn.contentLength
            if (size !in 1..16384) return null
            val response = ByteArray(size)
            java.io.DataInputStream(conn.inputStream).use { it.readFully(response) }
            val text = JSONObject(String(response, Charsets.UTF_8)).optString("text")
            return CloudEar.clean(text, emptyList(), lang, pcm.size / 16L)
        } finally {
            conn.disconnect()
        }
    }

    fun valid(raw: String): String? {
        val u = runCatching { URL(raw.trim()) }.getOrNull() ?: return null
        if (u.protocol !in listOf("http", "https") || u.host.isEmpty() || u.userInfo != null || u.query != null || u.ref != null) return null
        if (u.path.trim('/').isNotEmpty()) return null
        if (u.protocol == "http" && u.host !in setOf("127.0.0.1", "localhost", "::1")) return null
        return "${u.protocol}://${u.host}${if (u.port > 0) ":${u.port}" else ""}"
    }

    fun save(c: Context, rawUrl: String, model: String, key: String): Boolean {
        val clean = valid(rawUrl) ?: return false
        if (url(c) != clean || LocalVoiceApi.model(c) != model.trim()) enable(c, false)
        CapriSettings.set(c, URL_KEY, clean)
        CapriSettings.set(c, MODEL_KEY, model.trim().take(160))
        CapriSettings.set(c, KEY_KEY, Store(c).seal(key.trim().take(500)))
        return true
    }

    fun test(c: Context): String? {
        val base = valid(url(c)) ?: return "URL"
        val conn = (URL("$base/v1/models").openConnection() as HttpURLConnection)
        conn.instanceFollowRedirects = false
        conn.connectTimeout = 5000; conn.readTimeout = 8000; conn.requestMethod = "GET"
        conn.setRequestProperty("User-Agent", "Capri-Android")
        key(c).takeIf { it.isNotEmpty() }?.let { conn.setRequestProperty("Authorization", "Bearer $it") }
        return try {
            val code = conn.responseCode
            if (code !in 200..299) return "HTTP $code"
            if (model(c) in models) {
                if (conn.contentLength !in 1..16384) return "HTTP $code · /v1/models"
                val data = JSONObject(conn.inputStream.bufferedReader().use { it.readText() }).getJSONArray("data")
                if ((0 until data.length()).none { data.optJSONObject(it)?.optString("id") == model(c) })
                    return "HTTP $code · /v1/models"
            }
            null
        } catch (e: Exception) { e.message ?: "sin conexión" } finally { conn.disconnect() }
    }
}
