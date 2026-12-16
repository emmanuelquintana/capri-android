package io.github.emmanuelquintana.capri

import android.content.ContentValues
import android.content.Context
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import org.json.JSONArray
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * (1.17.0) Export a conversation, or all of them, as Markdown, plain text or JSON (Emma: «exportar conversaciones»).
 * [build] and [buildAll] are pure text (no Android): what was said, in order, with the date and time of each line.
 * The internal note she gets with each message ("(Note for you, never repeat it: …") is never written out.
 *
 * [save] keeps the file in cacheDir/exports (ApkProvider serves it to the share sheet) and copies it to
 * Downloads/Capri: MediaStore on Android 10+, the classic folder below that (only if the app may write there).
 */
object ChatExport {
    enum class Format(val ext: String, val mime: String) { MD("md", "text/markdown"), TXT("txt", "text/plain"), JSON("json", "application/json") }

    /** One line of the chat: what you wrote (q, may be blank) and what she answered (a), when. */
    class Entry(val q: String, val a: String, val at: Long)

    /** The words written in the file itself (localized by the caller). */
    class Labels(val you: String = "You", val her: String = "Capri", val exported: String = "Exported from Capri")

    class Saved(val shareUri: Uri, val inDownloads: Boolean)

    private val NOTE = Regex("""\s*\(Note for you, never repeat it:[\s\S]*$""")
    private val UNSAFE = Regex("""[\\/:*?"<>|\p{Cntrl}]""")

    /** The chat as it was kept (ChatLog.forConv), oldest first. */
    fun entries(log: JSONArray): List<Entry> {
        val out = ArrayList<Entry>()
        for (i in 0 until log.length()) {
            val o = log.optJSONObject(i) ?: continue
            val q = clean(o.optString("q"))
            val a = clean(o.optString("a"))
            if (q.isNotEmpty() || a.isNotEmpty()) out.add(Entry(q, a, o.optLong("at")))
        }
        return out.sortedBy { it.at }
    }

    /** One conversation as a text in [format]. */
    fun build(format: Format, name: String, entries: List<Entry>, labels: Labels = Labels(), at: Long = System.currentTimeMillis()): String =
        buildAll(format, listOf(name to entries), labels, at)

    /** Several conversations in one file (Export all): each one with its name. */
    fun buildAll(format: Format, convs: List<Pair<String, List<Entry>>>, labels: Labels = Labels(), at: Long = System.currentTimeMillis()): String = when (format) {
        Format.MD -> markdown(convs, labels, at)
        Format.TXT -> plain(convs, labels, at)
        Format.JSON -> json(convs, at)
    }

    private fun markdown(convs: List<Pair<String, List<Entry>>>, labels: Labels, at: Long): String {
        val out = StringBuilder("_${labels.exported} · ${stamp(at)}_\n")
        for ((name, entries) in convs) {
            out.append("\n# ").append(oneLine(name)).append("\n\n")
            for (e in sorted(entries)) {
                val q = clean(e.q)
                val a = clean(e.a)
                if (q.isNotEmpty()) out.append("**${labels.you}** · ${stamp(e.at)}\n\n").append(q).append("\n\n")
                if (a.isNotEmpty()) out.append("**${labels.her}** · ${stamp(e.at)}\n\n").append(a).append("\n\n")
            }
        }
        return out.toString()
    }

    private fun plain(convs: List<Pair<String, List<Entry>>>, labels: Labels, at: Long): String {
        val out = StringBuilder("${labels.exported} · ${stamp(at)}\n")
        for ((name, entries) in convs) {
            val title = oneLine(name)
            out.append("\n").append(title).append("\n").append("=".repeat(title.length.coerceIn(3, 60))).append("\n\n")
            for (e in sorted(entries)) {
                val q = clean(e.q)
                val a = clean(e.a)
                if (q.isNotEmpty()) out.append("[${stamp(e.at)}] ${labels.you}: ").append(q).append("\n\n")
                if (a.isNotEmpty()) out.append("[${stamp(e.at)}] ${labels.her}: ").append(a).append("\n\n")
            }
        }
        return out.toString()
    }

    private fun json(convs: List<Pair<String, List<Entry>>>, at: Long): String {
        val list = convs.joinToString(",") { (name, entries) ->
            val messages = sorted(entries).flatMap { e ->
                listOfNotNull(
                    clean(e.q).takeIf { it.isNotEmpty() }?.let { msg("user", e.at, it) },
                    clean(e.a).takeIf { it.isNotEmpty() }?.let { msg("assistant", e.at, it) },
                )
            }
            "{\"name\":${jstr(name)},\"messages\":[${messages.joinToString(",")}]}"
        }
        return "{\"app\":\"Capri\",\"exported\":$at,\"conversations\":[$list]}\n"
    }

    private fun msg(from: String, at: Long, text: String) = "{\"from\":\"$from\",\"at\":$at,\"date\":${jstr(stamp(at))},\"text\":${jstr(text)}}"

    /** A plain file name: Capri-<conversation>-<date>.<ext> (or Capri-conversations-… for all of them). */
    fun fileName(format: Format, name: String?, at: Long): String {
        val base = name?.let { oneLine(it).replace(UNSAFE, "_").take(50).trim().trimStart('.') }?.takeIf { it.isNotEmpty() } ?: "conversations"
        val day = SimpleDateFormat("yyyyMMdd-HHmm", Locale.ROOT).format(Date(at))
        return "Capri-$base-$day.${format.ext}"
    }

    /** Writes the file to cacheDir/exports (for the share sheet) and, when it can, to Downloads/Capri. Throws only if the cache copy fails. */
    fun save(c: Context, fileName: String, mime: String, text: String): Saved {
        val dir = File(c.cacheDir, "exports").apply { mkdirs() }
        val old = System.currentTimeMillis() - 24L * 60 * 60 * 1000
        dir.listFiles()?.forEach { if (it.lastModified() < old) it.delete() }
        val bytes = text.toByteArray(Charsets.UTF_8)
        File(dir, fileName).writeBytes(bytes)
        val inDownloads = toDownloads(c, fileName, mime, bytes)
        return Saved(ApkProvider.export(c, fileName), inDownloads)
    }

    @Suppress("DEPRECATION")
    private fun toDownloads(c: Context, name: String, mime: String, bytes: ByteArray): Boolean = runCatching {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = c.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/Capri")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return@runCatching false
            val written = resolver.openOutputStream(uri)?.use { it.write(bytes); true } ?: false
            if (!written) {
                resolver.delete(uri, null, null)
                return@runCatching false
            }
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            true
        } else {
            // (Android 9 and older: the classic folder; it works only where the app may write there)
            val dir = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Capri").apply { mkdirs() }
            val file = File(dir, name)
            file.writeBytes(bytes)
            MediaScannerConnection.scanFile(c, arrayOf(file.path), arrayOf(mime), null)
            true
        }
    }.onFailure { Diag.add("W", "export save: ${it.message}") }.getOrDefault(false)

    private fun clean(s: String): String = s.replace(NOTE, "").trim()

    private fun sorted(entries: List<Entry>) = entries.sortedBy { it.at }

    private fun oneLine(s: String) = s.replace(Regex("\\s+"), " ").trim().ifEmpty { "Capri" }

    private fun stamp(at: Long): String = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.ROOT).format(Date(at))

    /** A JSON string, quoted and escaped. */
    private fun jstr(s: String): String {
        val b = StringBuilder("\"")
        for (ch in s) when {
            ch == '"' -> b.append("\\\"")
            ch == '\\' -> b.append("\\\\")
            ch == '\n' -> b.append("\\n")
            ch == '\r' -> b.append("\\r")
            ch == '\t' -> b.append("\\t")
            ch < ' ' -> b.append(String.format(Locale.ROOT, "\\u%04x", ch.code))
            else -> b.append(ch)
        }
        return b.append('"').toString()
    }
}
