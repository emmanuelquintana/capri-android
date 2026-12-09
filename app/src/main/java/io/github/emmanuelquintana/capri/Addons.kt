package io.github.emmanuelquintana.capri

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.MediaStore
import android.util.Base64
import org.json.JSONObject
import java.io.File

/**
 * (1.14.0) Minecraft addons Capri builds for you from a chat (minecraft.js, minecraft-core.js). Her page sends the
 * finished .mcaddon / .mcpack as base64; it is kept in cacheDir/addons (read by ApkProvider, never by other apps),
 * copied to Downloads/Capri (Android 10+, no permission needed), and handed to Android's "open with" so Minecraft imports it.
 */
object Addons {
    private const val MAX_BYTES = 2 * 1024 * 1024
    private const val WEEK_MS = 7L * 24 * 60 * 60 * 1000
    private const val MINECRAFT = "com.mojang.minecraftpe"
    private val SAFE_CHARS = Regex("[^A-Za-z0-9 ._-]")

    private fun dir(c: Context) = File(c.cacheDir, "addons").apply { mkdirs() }

    /** A plain file name: path parts and odd characters become "_", and only .mcaddon / .mcpack pass. */
    fun clean(name: String): String? {
        val base = name.substringAfterLast('/').substringAfterLast('\\').replace(SAFE_CHARS, "_").trim().trimStart('.').take(120)
        return base.takeIf { it.endsWith(".mcaddon") || it.endsWith(".mcpack") }
    }

    /** Keeps the addon in cacheDir/addons and in Downloads/Capri (API 29+). Returns { ok, saved, path }. */
    fun save(service: Context, name: String, b64: String): JSONObject {
        val file = clean(name) ?: return JSONObject().put("ok", false).put("saved", false).put("path", "").put("error", "bad name")
        if (b64.length > MAX_BYTES / 3 * 4 + 8) return JSONObject().put("ok", false).put("saved", false).put("path", "").put("error", "too big")
        val bytes = runCatching { Base64.decode(b64, Base64.DEFAULT) }.getOrNull()
        if (bytes == null || bytes.isEmpty() || bytes.size > MAX_BYTES) {
            return JSONObject().put("ok", false).put("saved", false).put("path", "").put("error", "bad data")
        }
        cleanOld(service)
        File(dir(service), file).writeBytes(bytes)
        val path = toDownloads(service, file, bytes)
        return JSONObject().put("ok", true).put("saved", path != null).put("path", path ?: "")
    }

    /** Opens the addon with Minecraft if it is installed, else with Android's chooser. False if nothing takes it. */
    fun open(service: Context, name: String): Boolean {
        val file = clean(name) ?: return false
        if (!File(dir(service), file).isFile) return false
        val uri = ApkProvider.addon(service, file)
        val view = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/octet-stream")
            .setClipData(ClipData.newRawUri("", uri))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        if (runCatching { service.startActivity(Intent(view).setPackage(MINECRAFT)) }.isSuccess) return true
        return runCatching { service.startActivity(Intent.createChooser(view, file).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
    }

    /** Downloads/Capri through MediaStore (no permission on API 29+); MediaStore adds " (1)" to a repeated name. */
    private fun toDownloads(c: Context, file: String, bytes: ByteArray): String? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        return runCatching {
            val resolver = c.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, file)
                put(MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream")
                put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/Capri")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return null
            val written = resolver.openOutputStream(uri)?.use { it.write(bytes); true } ?: false
            if (!written) {
                resolver.delete(uri, null, null)
                return null
            }
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            val actual = resolver.query(uri, arrayOf(MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)
                ?.use { if (it.moveToFirst()) it.getString(0) else null } ?: file
            "Download/Capri/$actual"
        }.onFailure { Diag.add("W", "addon save: ${it.message}") }.getOrNull()
    }

    private fun cleanOld(c: Context) {
        val old = System.currentTimeMillis() - WEEK_MS
        dir(c).listFiles()?.forEach { if (it.lastModified() < old) it.delete() }
    }
}
