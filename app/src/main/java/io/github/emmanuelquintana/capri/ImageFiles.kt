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
 * (1.17.0) Pictures Capri draws or asks an AI for, from chat (image.js, image-core.js): "dibuja un círculo azul",
 * "crea una imagen de un dragón para ibisPaint". Her page sends the finished PNG / JPG / WebP / layered PSD as base64; it is
 * kept in cacheDir/images (read by ApkProvider, never by other apps) and copied to the gallery (Pictures/Capri) or, the PSD,
 * to Downloads/Capri (API 29+, no permission needed). "Open in ibisPaint" hands the picture to that app if it is installed
 * and to Android's chooser if not.
 */
object ImageFiles {
    private const val MAX_BYTES = 12 * 1024 * 1024
    private const val WEEK_MS = 7L * 24 * 60 * 60 * 1000
    private const val IBIS = "jp.ne.ibis.ibispaintx.app"
    private val SAFE_CHARS = Regex("[^A-Za-z0-9._-]")
    private val KINDS = mapOf("png" to "image/png", "jpg" to "image/jpeg", "webp" to "image/webp", "psd" to "image/vnd.adobe.photoshop",
        // (1.18) text she writes for you (video scripts, subtitles): Download/Capri, as plain text
        "txt" to "text/plain", "srt" to "application/x-subrip", "vtt" to "text/vtt")

    fun dir(c: Context) = File(c.cacheDir, "images").apply { mkdirs() }

    /** A plain file name: path parts and odd characters become "_", and only png / jpg / webp / psd (and, 1.18, txt / srt / vtt) pass. */
    fun clean(name: String): String? {
        val base = name.substringAfterLast('/').substringAfterLast('\\').replace(SAFE_CHARS, "_").trimStart('.').take(80)
        return base.takeIf { KINDS.containsKey(it.substringAfterLast('.', "")) }
    }

    /** Keeps the picture in cacheDir/images and in the phone's folders. Returns { ok, saved, path }. */
    fun save(service: Context, name: String, b64: String): JSONObject {
        val fail = { why: String -> JSONObject().put("ok", false).put("saved", false).put("path", "").put("error", why) }
        val file = clean(name) ?: return fail("bad name")
        if (b64.length > MAX_BYTES / 3 * 4 + 8) return fail("too big")
        val bytes = runCatching { Base64.decode(b64, Base64.DEFAULT) }.getOrNull()
        if (bytes == null || bytes.isEmpty() || bytes.size > MAX_BYTES) return fail("bad data")
        cleanOld(service)
        File(dir(service), file).writeBytes(bytes)
        val path = toPhone(service, file, bytes)
        return JSONObject().put("ok", true).put("saved", path != null).put("path", path ?: "").put("file", file)
    }

    /** The picture as a bitmap-ready file for the chat tab (null if it is gone). */
    fun file(c: Context, name: String): File? = clean(name)?.let { File(dir(c), it) }?.takeIf { it.isFile }

    /** Opens the picture: ibisPaint if installed (ibis = true), else Android's chooser. False if nothing takes it. */
    fun open(c: Context, name: String, ibis: Boolean): Boolean {
        val file = clean(name) ?: return false
        if (!File(dir(c), file).isFile) return false
        val uri = ApkProvider.image(c, file)
        val type = KINDS[file.substringAfterLast('.')] ?: "image/*"
        val send = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri)
        send.clipData = ClipData.newRawUri("", uri)
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        if (ibis && runCatching { c.startActivity(Intent(send).setPackage(IBIS)) }.isSuccess) return true
        return runCatching { c.startActivity(Intent.createChooser(send, file).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
    }

    fun ibisInstalled(c: Context): Boolean = runCatching { c.packageManager.getPackageInfo(IBIS, 0) }.isSuccess

    /** Pictures/Capri (gallery, where ibisPaint's own picker finds it) for png/jpg/webp, Download/Capri for the PSD. */
    private fun toPhone(c: Context, file: String, bytes: ByteArray): String? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        val type = KINDS[file.substringAfterLast('.')] ?: return null
        val psd = !type.startsWith("image/") || file.endsWith(".psd") // (1.18) the PSD and the text files go to Downloads
        return runCatching {
            val resolver = c.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, file)
                put(MediaStore.MediaColumns.MIME_TYPE, type)
                put(MediaStore.MediaColumns.RELATIVE_PATH, if (psd) "Download/Capri" else "Pictures/Capri")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val table = if (psd) MediaStore.Downloads.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
            val uri = resolver.insert(table, values) ?: return null
            val written = resolver.openOutputStream(uri)?.use { it.write(bytes); true } ?: false
            if (!written) {
                resolver.delete(uri, null, null)
                return null
            }
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            val actual = resolver.query(uri, arrayOf(MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)
                ?.use { if (it.moveToFirst()) it.getString(0) else null } ?: file
            "${if (psd) "Download" else "Pictures"}/Capri/$actual"
        }.onFailure { Diag.add("W", "image save: ${it.message}") }.getOrNull()
    }

    private fun cleanOld(c: Context) {
        val old = System.currentTimeMillis() - WEEK_MS
        dir(c).listFiles()?.forEach { if (it.lastModified() < old) it.delete() }
    }
}
