package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URL

/**
 * (1.14.0, Emma: "apaga las luces", "conexión a Alexa o Google Home") Her house, through Home Assistant: the address
 * of yours (http://homeassistant.local:8123 on your Wi-Fi, or https://….ui.nabu.casa from anywhere) and a long-lived
 * access token (your Home Assistant profile). The token stays on this phone, sealed, and goes to nobody but your own
 * Home Assistant. Alexa, Google Home, Hue, IKEA, Tuya, Xiaomi, Matter… are connected to Home Assistant, and through it
 * to her. What to ask for is decided in her page (home.js); this only stores the two things and makes the calls.
 *
 * Android blocks plain http except to a few addresses (network_security_config.xml), and a home on your Wi-Fi is plain
 * http. So http is spoken here, by hand, ONLY to addresses of your own network (192.168.x.x, 10.x.x.x, 172.16-31.x.x,
 * .local names, 127.0.0.1, Tailscale's 100.64-127.x.x): anything public must be https.
 */
object HomeAssistant {
    private const val PREFS = "home"

    private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun url(c: Context): String = prefs(c).getString("url", null).orEmpty()
    private fun token(c: Context): String = prefs(c).getString("token", null)?.let { runCatching { Store(c).open(it) }.getOrNull() }.orEmpty()
    fun configured(c: Context) = url(c).isNotEmpty() && prefs(c).getString("token", null).orEmpty().isNotEmpty()

    fun status(c: Context): JSONObject = JSONObject().put("configured", configured(c)).put("host", runCatching { URL(url(c)).host }.getOrDefault(""))

    fun forget(c: Context) { prefs(c).edit().clear().apply() }

    /** "192.168.1.5" → "http://192.168.1.5:8123"; "casa.ui.nabu.casa" → "https://casa.ui.nabu.casa". */
    fun normalize(raw: String): String {
        var u = raw.trim().trimEnd('/')
        if (u.isEmpty()) return ""
        if (!Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(u)) {
            val host = u.substringBefore('/').substringBefore(':')
            u = (if (isHomeName(host)) "http://" else "https://") + u
        }
        val parsed = runCatching { URL(u) }.getOrNull() ?: return ""
        val port = if (parsed.port == -1 && parsed.protocol == "http") ":8123" else if (parsed.port != -1) ":${parsed.port}" else ""
        return "${parsed.protocol}://${parsed.host}$port"
    }

    private fun isHomeName(host: String): Boolean {
        val h = host.lowercase()
        return h == "localhost" || !h.contains('.') || h.endsWith(".local") || h.endsWith(".lan") || h.endsWith(".home") || h.endsWith(".home.arpa") ||
            Regex("^\\d{1,3}(\\.\\d{1,3}){3}$").matches(h)
    }

    private fun isPrivate(a: InetAddress): Boolean {
        if (a.isLoopbackAddress || a.isSiteLocalAddress || a.isLinkLocalAddress) return true
        val b = (a as? Inet4Address)?.address ?: return false
        return (b[0].toInt() and 0xff) == 100 && (b[1].toInt() and 0xff) in 64..127 // Tailscale / CGNAT
    }

    /** Saves them if the address answers like a Home Assistant and the token is accepted; null = saved, else why not. */
    fun save(c: Context, rawUrl: String, rawToken: String): String? {
        val u = normalize(rawUrl)
        val t = rawToken.trim().removePrefix("Bearer ").trim()
        if (u.isEmpty()) return "badurl"
        if (t.length < 20) return "badtoken"
        val res = runCatching { call(u, t, "GET", "/api/", null) }.getOrElse { Diag.add("W", "home: ${it.javaClass.simpleName} ${it.message}"); return "offline" }
        return when {
            res.first == 200 -> {
                val sealed = runCatching { Store(c).seal(t) }.getOrElse { return it.message ?: "Keystore" }
                prefs(c).edit().putString("url", u).putString("token", sealed).apply()
                Diag.add("I", "home: connected to ${runCatching { URL(u).host }.getOrDefault("?")}")
                null
            }
            res.first == 401 || res.first == 403 -> "badtoken"
            res.first == 404 -> "notha"
            else -> "HTTP ${res.first}"
        }
    }

    /** For her page: { status, body } (or { status: 0, error }). Only paths of Home Assistant's own API. */
    fun request(c: Context, method: String, path: String, body: String?): JSONObject {
        val u = url(c)
        val t = token(c)
        if (u.isEmpty() || t.isEmpty()) return JSONObject().put("status", 0).put("error", "not set up")
        if (!path.startsWith("/api/") || path.contains("..") || method !in setOf("GET", "POST")) return JSONObject().put("status", 0).put("error", "not allowed")
        return runCatching {
            val (status, text) = call(u, t, method, path, body)
            JSONObject().put("status", status).put("body", text)
        }.getOrElse { Diag.add("W", "home: $method $path: ${it.javaClass.simpleName} ${it.message}"); JSONObject().put("status", 0).put("error", it.message ?: it.javaClass.simpleName) }
    }

    private fun call(base: String, token: String, method: String, path: String, body: String?): Pair<Int, String> {
        val url = URL(base + path)
        val addr = InetAddress.getByName(url.host)
        return if (url.protocol == "https") https(url, token, method, body)
        else {
            // plain http: only inside your own network, by the address it really resolved to
            require(isPrivate(addr)) { "plain http is only for your own network (use https)" }
            plain(addr, if (url.port == -1) 80 else url.port, url.host, path, token, method, body)
        }
    }

    private fun https(url: URL, token: String, method: String, body: String?): Pair<Int, String> {
        val h = url.openConnection() as HttpURLConnection
        try {
            h.requestMethod = method
            h.connectTimeout = 6000
            h.readTimeout = 15000
            h.setRequestProperty("Authorization", "Bearer $token")
            h.setRequestProperty("Content-Type", "application/json")
            if (body != null) { h.doOutput = true; h.outputStream.use { it.write(body.toByteArray()) } }
            val code = h.responseCode
            val text = (if (code < 400) h.inputStream else h.errorStream)?.use { read(it, 8_000_000) }?.toString(Charsets.UTF_8).orEmpty()
            return code to text
        } finally { h.disconnect() }
    }

    private fun read(input: InputStream, max: Int): ByteArray {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(8192)
        while (true) {
            val n = input.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            require(out.size() <= max) { "answer too large" }
        }
        return out.toByteArray()
    }

    /** HTTP/1.1 by hand over a socket, `Connection: close`, for the address of your own network. */
    private fun plain(addr: InetAddress, port: Int, host: String, path: String, token: String, method: String, body: String?): Pair<Int, String> {
        Socket().use { s ->
            s.connect(InetSocketAddress(addr, port), 5000)
            s.soTimeout = 15000
            val payload = body?.toByteArray() ?: ByteArray(0)
            val head = buildString {
                append("$method $path HTTP/1.1\r\nHost: $host:$port\r\nAuthorization: Bearer $token\r\nAccept: application/json\r\nConnection: close\r\n")
                if (body != null) append("Content-Type: application/json\r\nContent-Length: ${payload.size}\r\n")
                append("\r\n")
            }
            s.getOutputStream().apply { write(head.toByteArray()); write(payload); flush() }
            val raw = read(s.getInputStream(), 8_000_000)
            val split = indexOf(raw, "\r\n\r\n".toByteArray())
            require(split > 0) { "no answer" }
            val lines = String(raw, 0, split, Charsets.ISO_8859_1).split("\r\n")
            val status = lines.first().split(' ').getOrNull(1)?.toIntOrNull() ?: 0
            val chunked = lines.any { it.startsWith("Transfer-Encoding:", true) && it.contains("chunked", true) }
            val data = raw.copyOfRange(split + 4, raw.size)
            return status to (if (chunked) dechunk(data) else data).toString(Charsets.UTF_8)
        }
    }

    private fun indexOf(data: ByteArray, what: ByteArray): Int {
        outer@ for (i in 0..data.size - what.size) {
            for (j in what.indices) if (data[i + j] != what[j]) continue@outer
            return i
        }
        return -1
    }

    private fun dechunk(data: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        var i = 0
        while (i < data.size) {
            val eol = indexOf(data.copyOfRange(i, minOf(data.size, i + 20)), "\r\n".toByteArray())
            if (eol < 0) break
            val size = String(data, i, eol, Charsets.ISO_8859_1).substringBefore(';').trim().toIntOrNull(16) ?: break
            i += eol + 2
            if (size == 0) break
            out.write(data, i, minOf(size, data.size - i))
            i += size + 2
        }
        return out.toByteArray()
    }
}
