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
    fun key(c: Context) = Store(c).configString(KEY_KEY).orEmpty()

    fun valid(raw: String): String? {
        val u = runCatching { URL(raw.trim()) }.getOrNull() ?: return null
        if (u.protocol !in listOf("http", "https") || u.host.isEmpty() || u.userInfo != null || u.query != null || u.ref != null) return null
        if (u.path.trim('/').isNotEmpty()) return null
        if (u.protocol == "http" && u.host !in setOf("127.0.0.1", "localhost", "::1")) return null
        return "${u.protocol}://${u.host}${if (u.port > 0) ":${u.port}" else ""}"
    }

    fun save(c: Context, rawUrl: String, model: String, key: String): Boolean {
        val clean = valid(rawUrl) ?: return false
        CapriSettings.set(c, URL_KEY, clean)
        CapriSettings.set(c, MODEL_KEY, model.trim().take(160))
        CapriSettings.set(c, KEY_KEY, key.trim().take(500))
        return true
    }

    fun test(c: Context): String? {
        val base = url(c).ifEmpty { return "URL vacía" }
        val conn = (URL("$base/v1/models").openConnection() as HttpURLConnection)
        conn.connectTimeout = 5000; conn.readTimeout = 8000; conn.requestMethod = "GET"
        conn.setRequestProperty("User-Agent", "Capri-Android")
        key(c).takeIf { it.isNotEmpty() }?.let { conn.setRequestProperty("Authorization", "Bearer $it") }
        return try {
            val code = conn.responseCode
            if (code in 200..299) null else "HTTP $code"
        } catch (e: Exception) { e.message ?: "sin conexión" } finally { conn.disconnect() }
    }
}
