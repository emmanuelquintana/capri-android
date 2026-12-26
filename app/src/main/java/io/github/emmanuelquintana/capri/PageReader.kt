package io.github.emmanuelquintana.capri

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.nio.charset.Charset

/**
 * (1.17.0) «Resume este enlace»: the phone itself opens a link that was shared or pasted to her (page.js) and gives her page the
 * HTML, which page-core.js turns into the article's text. Her AI never browses: this is the only fetch, and it is boxed in:
 *  - only http and https, on port 80 or 443, with no user:password in the address;
 *  - only PUBLIC addresses: the name is resolved here and every address it gives (also at each redirect) must be on the open
 *    internet, never this phone, the local network, link-local, carrier-grade NAT or multicast;
 *  - at most [MAX_BYTES] of the page, [MAX_REDIRECTS] redirects and [DEADLINE_MS] in all;
 *  - web pages and plain text only (a video, a picture, a file or a download is not read);
 *  - no cookies, no login, no scripts: a page behind an account answers 401/403 or a login form, which is said as it is.
 * Known limit: the name is resolved once here to check it and again by the connection; a server that answers two different
 * addresses in that moment (DNS rebinding) could slip a private one in. Nothing the page says is ever used as an order.
 */
object PageReader {
    private const val MAX_BYTES = 1_500_000
    private const val MAX_REDIRECTS = 4
    private const val DEADLINE_MS = 15_000L
    private const val UA = "Mozilla/5.0 (Linux; Android 13; Capri) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36"

    /** { ok, status, url, type, html, cut } or { ok:false, code: "blocked" | "type" | "failed" } */
    fun read(link: String): JSONObject {
        val deadline = System.currentTimeMillis() + DEADLINE_MS
        var current = link.trim()
        try {
            for (hop in 0..MAX_REDIRECTS) {
                val url = URL(current)
                if (url.protocol != "http" && url.protocol != "https") return fail("blocked")
                if (url.userInfo != null) return fail("blocked")
                val port = if (url.port == -1) url.defaultPort else url.port
                if (port != 80 && port != 443) return fail("blocked")
                val host = url.host ?: return fail("blocked")
                val all = runCatching { InetAddress.getAllByName(host) }.getOrNull()
                if (all == null || all.isEmpty()) return fail("failed")
                if (all.any { !isPublic(it) }) {
                    Diag.add("I", "page: refused a non-public address (${host.takeLast(40)})")
                    return fail("blocked")
                }
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = 6_000
                    readTimeout = 8_000
                    requestMethod = "GET"
                    setRequestProperty("User-Agent", UA)
                    setRequestProperty("Accept", "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.1")
                    setRequestProperty("Accept-Language", java.util.Locale.getDefault().toLanguageTag() + ",en;q=0.6")
                }
                try {
                    val status = conn.responseCode
                    if (status in 301..308 && status != 304 && status != 306) {
                        val to = conn.getHeaderField("Location") ?: return fail("failed")
                        current = URL(url, to).toString()
                        continue
                    }
                    val type = (conn.contentType ?: "").lowercase()
                    if (status >= 400) return JSONObject().put("ok", false).put("status", status).put("url", current).put("type", type)
                    if (type.isNotEmpty() && !type.contains("html") && !type.contains("xml") && !type.startsWith("text/plain")) return fail("type")
                    val declared = conn.contentLengthLong
                    var cut = declared > MAX_BYTES
                    val out = ByteArrayOutputStream()
                    conn.inputStream.use { input ->
                        val buf = ByteArray(16 * 1024)
                        while (out.size() < MAX_BYTES) {
                            if (System.currentTimeMillis() > deadline) { cut = true; break }
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, minOf(n, MAX_BYTES - out.size()))
                        }
                        if (out.size() >= MAX_BYTES) cut = true
                    }
                    val bytes = out.toByteArray()
                    return JSONObject().put("ok", true).put("status", status).put("url", current).put("type", type)
                        .put("html", String(bytes, charsetOf(type, bytes))).put("cut", cut)
                } finally {
                    conn.disconnect()
                }
            }
            return fail("failed") // too many redirects
        } catch (e: Exception) {
            Diag.add("W", "page: ${e.javaClass.simpleName} ${e.message?.take(80)}")
            return fail("failed")
        }
    }

    private fun fail(code: String) = JSONObject().put("ok", false).put("code", code)

    /** Is [a] on the open internet? (not this phone, the local network, link-local, carrier-grade NAT, test ranges or multicast) */
    fun isPublic(a: InetAddress): Boolean {
        if (a.isAnyLocalAddress || a.isLoopbackAddress || a.isLinkLocalAddress || a.isSiteLocalAddress || a.isMulticastAddress) return false
        val b = a.address
        if (b.size == 4) {
            val x = b[0].toInt() and 255
            val y = b[1].toInt() and 255
            val z = b[2].toInt() and 255
            if (x == 0 || x >= 240) return false
            if (x == 100 && y in 64..127) return false
            if (x == 192 && y == 0 && (z == 0 || z == 2)) return false
            if (x == 198 && (y == 18 || y == 19 || (y == 51 && z == 100))) return false
            if (x == 203 && y == 0 && z == 113) return false
        } else if (b.size == 16) {
            if ((b[0].toInt() and 0xfe) == 0xfc) return false // unique local fc00::/7
        }
        return true
    }

    private fun charsetOf(type: String, bytes: ByteArray): Charset {
        val named = Regex("charset=([\\w-]+)").find(type)?.groupValues?.get(1)
            ?: Regex("<meta[^>]+charset=[\"']?([\\w-]+)", RegexOption.IGNORE_CASE)
                .find(String(bytes, 0, minOf(bytes.size, 3000), Charsets.ISO_8859_1))?.groupValues?.get(1)
        return runCatching { Charset.forName(named ?: "UTF-8") }.getOrDefault(Charsets.UTF_8)
    }
}
