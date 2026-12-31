package io.github.emmanuelquintana.capri

import android.content.Context
import android.graphics.BitmapFactory
import android.webkit.WebResourceResponse
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * (1.18, Emma: «la gente debe poder generar decoraciones para mi cuarto y yo las apruebo») The decorations the community drew
 * for Capri's room and Emma approved (the website's /api/decor). The store page (decor.html) only lists them; a picture is
 * downloaded here, and only when you add it: it's kept in the app's own files (decor/<id>.png, checked: from the website, the
 * size and SHA-256 the store said, a transparent PNG of w x h, its longest side 64..512) with its credits in decor/index.json.
 * Her room page (room.html) reads the list through CapriPage.decorList() and draws each one from https://<host>/decor/<id>.png,
 * which PageActivity serves as its own file. Format: docs/room-format.md (place floor|wall|surface, size s|m|l).
 */
object Decor {
    private const val HOST = "capri-web-sdkn.vercel.app"
    private const val MAX_BYTES = 300 * 1024 // the same ceiling the site keeps
    private const val MAX_KEPT = 60
    private val ID = Regex("^dc-[a-z0-9][a-z0-9-]{1,36}$")
    private val PLACES = setOf("floor", "wall", "surface")
    private val SIZES = setOf("s", "m", "l")
    private val KINDS = setOf("furniture", "wallart", "plant", "light", "plush", "other")
    private val lock = Any()

    private fun dir(c: Context) = File(c.filesDir, "decor").apply { mkdirs() }
    private fun indexFile(c: Context) = File(dir(c), "index.json")
    private fun png(c: Context, id: String) = File(dir(c), "$id.png")

    /** The decorations on this phone: [{id, name, author, authorUrl, added, desc, place, size, w, h, bytes, sha256}]. */
    fun list(c: Context): JSONArray = synchronized(lock) {
        runCatching { JSONArray(indexFile(c).readText()) }.getOrElse { JSONArray() }
    }

    private fun write(c: Context, arr: JSONArray) = synchronized(lock) {
        val f = indexFile(c)
        val tmp = File(f.parentFile, "index.json.tmp")
        tmp.writeText(arr.toString())
        tmp.renameTo(f)
    }

    private fun short(v: Any?, max: Int = 60): Any? = when (v) {
        is String -> v.trim().take(max)
        is JSONObject -> JSONObject().also { o -> v.keys().forEach { k -> o.put(k, v.optString(k).trim().take(max)) } }
        else -> null
    }

    /** Downloads a decoration the store listed (checked) and keeps it. Network: call it off the main thread. Returns null when it's in, or why not. */
    fun add(c: Context, meta: JSONObject): String? {
        val id = meta.optString("id")
        if (!ID.matches(id)) return "id"
        val place = meta.optString("place")
        val size = meta.optString("size")
        if (place !in PLACES || size !in SIZES) return "meta"
        val w = meta.optInt("w", 0)
        val h = meta.optInt("h", 0)
        if (w < 1 || h < 1 || maxOf(w, h) !in 64..512) return "meta"
        val url = runCatching { URL(meta.optString("image")) }.getOrNull() ?: return "url"
        if (url.protocol != "https" || !(url.host == HOST || url.host.endsWith(".r2.dev"))) return "url"
        val want = meta.optString("sha256").lowercase()
        val sizeBytes = meta.optInt("bytes", 0)
        if (want.length != 64 || sizeBytes <= 0 || sizeBytes > MAX_BYTES) return "meta"
        val bytes = try {
            val conn = (url.openConnection() as HttpURLConnection).apply { connectTimeout = 15_000; readTimeout = 30_000; instanceFollowRedirects = false }
            try {
                if (conn.responseCode != 200) return "http ${conn.responseCode}"
                conn.inputStream.use { input ->
                    val out = java.io.ByteArrayOutputStream(sizeBytes)
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val r = input.read(buf)
                        if (r < 0) break
                        out.write(buf, 0, r)
                        if (out.size() > MAX_BYTES) return "big"
                    }
                    out.toByteArray()
                }
            } finally { conn.disconnect() }
        } catch (e: Exception) { return "net" }
        if (bytes.size != sizeBytes) return "size"
        val got = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
        if (got != want) return "sha"
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        if (opts.outMimeType != "image/png" || opts.outWidth != w || opts.outHeight != h) return "png"
        val name = short(meta.opt("name"))
        if (name == null || (name is String && name.isEmpty())) return "name"
        val keep = JSONObject().put("id", id).put("name", name).put("author", short(meta.opt("author")) ?: "")
            .put("place", place).put("size", size).put("kind", meta.optString("kind").takeIf { it in KINDS } ?: "other").put("w", w).put("h", h).put("bytes", sizeBytes).put("sha256", want)
        short(meta.opt("desc"), 300)?.let { keep.put("desc", it) }
        meta.optString("authorUrl").takeIf { it.startsWith("https://") && it.length <= 200 }?.let { keep.put("authorUrl", it) }
        meta.optString("added").take(40).takeIf { it.isNotEmpty() }?.let { keep.put("added", it) }
        synchronized(lock) {
            val tmp = File(dir(c), "$id.png.tmp")
            tmp.writeBytes(bytes)
            if (!tmp.renameTo(png(c, id))) return "disk"
            val arr = list(c)
            val next = JSONArray()
            for (i in 0 until arr.length()) arr.optJSONObject(i)?.takeIf { it.optString("id") != id }?.let { next.put(it) }
            if (next.length() >= MAX_KEPT) return "max"
            next.put(keep)
            write(c, next)
        }
        Diag.add("I", "decor: + $id")
        return null
    }

    fun drop(c: Context, id: String) {
        if (!ID.matches(id)) return
        synchronized(lock) {
            val arr = list(c)
            val next = JSONArray()
            for (i in 0 until arr.length()) arr.optJSONObject(i)?.takeIf { it.optString("id") != id }?.let { next.put(it) }
            write(c, next)
            png(c, id).delete()
        }
        Diag.add("I", "decor: - $id")
    }

    /** (the account) The decorations it had that aren't on this phone are asked from the store again, in the background. */
    fun restore(c: Context, wanted: JSONArray) {
        val have = (0 until list(c).length()).mapNotNull { list(c).optJSONObject(it)?.optString("id") }.toSet()
        val ids = (0 until wanted.length()).mapNotNull { wanted.optJSONObject(it)?.optString("id") }.filter { ID.matches(it) && it !in have }.toSet()
        if (ids.isEmpty()) return
        Threads.make {
            runCatching {
                val conn = (URL("${Skins.SITE}/api/decor?sort=new&lang=en").openConnection() as HttpURLConnection).apply { connectTimeout = 15_000; readTimeout = 30_000 }
                val body = try { conn.inputStream.use { it.readBytes().toString(Charsets.UTF_8) } } finally { conn.disconnect() }
                val all = JSONObject(body).optJSONArray("decor") ?: return@runCatching
                for (i in 0 until all.length()) {
                    val meta = all.optJSONObject(i) ?: continue
                    if (meta.optString("id") in ids) add(c, meta)
                }
            }
        }.start()
    }

    /** Her pages' /decor/… files: a kept picture (/decor/<id>.png), nothing else. null = not a decoration path. */
    fun serve(c: Context, path: String): WebResourceResponse? {
        if (!path.startsWith("/decor/")) return null
        val id = path.removePrefix("/decor/").removeSuffix(".png")
        val f = png(c, id)
        if (!path.endsWith(".png") || !ID.matches(id) || !f.isFile) {
            return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
        }
        return WebResourceResponse("image/png", null, FileInputStream(f)).apply { responseHeaders = mapOf("Cache-Control" to "no-cache") }
    }
}
