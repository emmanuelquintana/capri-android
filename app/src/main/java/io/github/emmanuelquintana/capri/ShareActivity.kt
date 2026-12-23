package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Base64
import android.widget.Toast
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * "Compartir → Capri" (1.9.0): a picture, a video or a text from any app, to her, as you'd send it
 * to a friend. She opens her chat and reacts to it (share.js); a video goes as three of its frames.
 * Nothing is saved: the picture waits in memory until her page takes it, and only her AI (the one
 * you chose, as for her looks at your screen) ever sees it.
 */
class ShareActivity : Activity() {
    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
            startActivity(Intent(this, MainActivity::class.java))
            finish()
            return
        }
        val type = intent?.type.orEmpty()
        val app = intent?.getStringExtra(EXTRA_APP_CHAT) // (1.12.0) from the Chat tab's 📎: answered there
        val text = listOfNotNull(intent?.getStringExtra(Intent.EXTRA_SUBJECT), intent?.getStringExtra(Intent.EXTRA_TEXT))
            .joinToString("\n").trim().take(TEXT_MAX)
        @Suppress("DEPRECATION")
        val uri = if (Build.VERSION.SDK_INT >= 33) intent?.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else intent?.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
        Toast.makeText(this, R.string.share_sending, Toast.LENGTH_SHORT).show()
        // read while this screen is open (the app that shared lets us read it only meanwhile)
        Threads.make {
            val name = uri?.let { u -> runCatching { contentResolver.query(u, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null } }.getOrNull() }.orEmpty()
            val kind = when {
                uri != null && type.startsWith("video/") -> "video"
                uri != null && type.startsWith("image/") -> "image"
                // (1.12.0, community: "subir archivos tipo PDF, Word… para que te ayude con errores, resumen") a PDF goes
                // as its first pages, side by side (any AI that sees reads them); a Word file or a text file as its words
                uri != null && (type == "application/pdf" || name.endsWith(".pdf", true)) -> "pdf"
                uri != null && (type.contains("wordprocessingml") || name.endsWith(".docx", true)) -> "doc"
                // (1.16.x) text and code (a mod's .java, .json, .kt, .py, .yml…): read as text, whatever Android calls them
                uri != null && (type.startsWith("text/") || name.matches(TEXT_FILE)) -> "doc"
                // (1.12.0, community: "que Capri pueda escuchar canciones y reconocer sus títulos") a song or a voice note
                uri != null && (type.startsWith("audio/") || name.matches(Regex(".*\\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|wma|amr|3gp|mka|weba)$", RegexOption.IGNORE_CASE))) -> "audio"
                // (1.13.0, community: "que Capri te ayude a instalar apks y archivos… un resumen de cada archivo") an APK:
                // what it is, and Android's installer if you want it; any other file: what it seems to be
                uri != null && (type == "application/vnd.android.package-archive" || name.endsWith(".apk", true)) -> "apk"
                uri != null && !type.startsWith("text/") -> "file"
                else -> "text"
            }
            var words = ""
            var raw: String? = null // (1.16.x) a text file's bytes, base64: decoded on her page (share.js)
            var rawCut = false
            var pdfRead = PdfRead("", "", false)
            var audio: Pair<String, String>? = null
            var clip: String? = null // (1.14.0) a video's sound, as a WAV (its first 75 s)
            var note = false // (1.17.0) a voice note: decoded from its start (up to 5 min) and held in VoiceNote, written down on her page's ask
            val image = runCatching {
                when (kind) {
                    "video" -> { clip = videoSound(uri!!); frames(uri!!) }
                    // (1.17.0) a picture sent with words («ticket») keeps more pixels: a receipt is long and narrow, and its letters need them
                    "image" -> picture(uri!!, if (text.isNotBlank()) RECEIPT_MAX else MAX)
                    // Keep the rendered preview for image-only PDFs, and extract text locally
                    // when it is present. Extraction is paginated and bounded so a large PDF
                    // cannot block the app or consume unbounded memory.
                    "pdf" -> {
                        // (1.16.x) never a crash: a PDF that breaks while it is read says so (share.js), and the picture of its pages is the fallback
                        pdfRead = runCatching { pdfText(sizeOf(uri!!)) { contentResolver.openInputStream(uri!!) } }
                            .getOrElse { Diag.add("W", "share: pdf ${it.message}"); PdfRead("", "error", false) }
                        words = pdfRead.text
                        if (pdfRead.code == "image") pages(uri!!) else null
                    }
                    "doc" -> {
                        if (name.endsWith(".docx", true) || type.contains("wordprocessingml")) words = docx(uri!!)
                        else plainBytes(uri!!).let { raw = it.first; rawCut = it.second }
                        null
                    }
                    "audio" -> {
                        // (1.17.0) a voice note (WhatsApp, Telegram…): from its start, up to five minutes, held here and written down by her ears
                        // (note.js); a song or any other sound goes as before, to Gemini
                        val size = sizeOf(uri!!)
                        val wav = if (VoiceNote.looksLike(name, type, size)) runCatching { wavOf(uri, fromStart = true, seconds = VoiceNote.MAX_SECONDS) }
                            .onFailure { Diag.add("W", "share: voice note ${it.message}") }.getOrNull() else null
                        if (wav != null) { VoiceNote.hold(wav); note = true } else audio = sound(uri, type, name)
                        null
                    }
                    "apk" -> { words = apkFacts(uri!!, name); null }
                    "file" -> { words = fileFacts(uri!!, name, type); null }
                    else -> null
                }
            }.onFailure { Diag.add("W", "share: ${it.message}") }.getOrNull()
            // (1.16.x) a PDF that can't be read as text (encrypted, too big, or it broke): said plainly on her page
            if (kind == "pdf" && pdfRead.code.isNotEmpty() && pdfRead.code != "image") {
                pending = JSONObject().put("kind", "pdf").put("text", text).put("name", name).put("pdfCode", pdfRead.code).apply {
                    if (app != null) put("app", app)
                }
                runOnUiThread {
                    if (CapriService.running) CapriService.send(this, CapriService.ACTION_SHARE)
                    else CapriService.start(this, CapriService.ACTION_SHARE)
                    finish()
                }
                return@make
            }
            if (kind == "pdf" && words.isNotBlank()) {
                pending = JSONObject().put("kind", "pdf").put("text", text).put("name", name).put("doc", words).apply {
                    if (pdfRead.cut) put("cut", true)
                    if (image != null) put("image", image)
                    if (app != null) put("app", app)
                }
                Diag.add("I", "share: pdf text (${name.takeLast(40)})")
                runOnUiThread {
                    if (CapriService.running) CapriService.send(this, CapriService.ACTION_SHARE)
                    else CapriService.start(this, CapriService.ACTION_SHARE)
                    finish()
                }
                return@make
            }
            val rawText = !raw.isNullOrEmpty()
            if ((kind == "doc" && (words.isNotBlank() || rawText)) || ((kind == "apk" || kind == "file") && words.isNotBlank()) || kind == "audio" && (audio != null || note)) {
                pending = JSONObject().put("kind", if (note) "voicenote" else kind).put("text", text).put("name", name).apply {
                    if (app != null) put("app", app)
                    if (kind == "doc" || kind == "apk" || kind == "file") put("doc", words)
                    if (kind == "doc" && rawText) put("raw", raw)
                    if (rawCut) put("cut", true)
                    audio?.let { put("audio", it.first).put("format", it.second) }
                }
                Diag.add("I", "share: a $kind (${name.takeLast(40)})")
                runOnUiThread {
                    if (CapriService.running) CapriService.send(this, CapriService.ACTION_SHARE)
                    else CapriService.start(this, CapriService.ACTION_SHARE)
                    if (kind == "apk") askInstall() else finish()
                }
                return@make
            }
            if (kind == "apk") {
                runOnUiThread {
                    Toast.makeText(this, R.string.share_apk_bad, Toast.LENGTH_LONG).show()
                    finish()
                }
                return@make
            }
            if (image == null && clip == null && text.isEmpty() && kind != "pdf") {
                runOnUiThread {
                    Toast.makeText(this, R.string.share_failed, Toast.LENGTH_LONG).show()
                    finish()
                }
                return@make
            }
            // (1.16.x) an image-only PDF goes on even without its picture: her page says it is an image (share.js)
            pending = JSONObject().put("kind", if (kind == "pdf") "pdf" else if (image == null && clip == null) "text" else kind).put("text", text).put("name", name).apply {
                if (image != null) put("image", image)
                clip?.let { put("audio", it).put("format", "wav") }
                if (kind == "pdf") put("pdfNoText", true)
                if (app != null) put("app", app)
            }
            Diag.add("I", "share: a $kind${if (text.isNotEmpty()) " with text" else ""}")
            runOnUiThread {
                if (CapriService.running) CapriService.send(this, CapriService.ACTION_SHARE)
                else CapriService.start(this, CapriService.ACTION_SHARE)
                finish()
            }
        }.start()
    }

    /** A picture, at most MAX px on its long side, as a JPEG in base64. */
    private fun picture(uri: Uri, max: Int = MAX): String? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= max) sample *= 2
        val bmp = contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        return jpeg(fit(bmp, max))
    }

    /** Three frames of a video (a bit in, the middle, near the end), side by side in one picture. */
    private fun frames(uri: Uri): String? {
        val r = MediaMetadataRetriever()
        try {
            r.setDataSource(this, uri)
            val ms = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
            val shots = listOf(0.15, 0.5, 0.85).mapNotNull { at ->
                val us = (ms * at * 1000).toLong()
                val f = if (Build.VERSION.SDK_INT >= 27) r.getScaledFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, FRAME, FRAME)
                else r.getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                f?.let { fit(it, FRAME) }
            }
            if (shots.isEmpty()) return null
            val h = shots.maxOf { it.height }
            val w = shots.sumOf { it.width } + GAP * (shots.size - 1)
            val sheet = Bitmap.createBitmap(w, h, Bitmap.Config.RGB_565)
            val c = Canvas(sheet)
            c.drawColor(Color.BLACK)
            var x = 0f
            for (s in shots) {
                c.drawBitmap(s, x, (h - s.height) / 2f, null)
                x += s.width + GAP
            }
            return jpeg(sheet)
        } finally {
            runCatching { r.release() }
        }
    }

    /** (1.14.0) A video's sound as a base64 WAV (its first 75 s). Null when it has no audio track, or it is silent. */
    private fun videoSound(uri: Uri): String? {
        val wav = runCatching { wavOf(uri, fromStart = true) }.onFailure { Diag.add("W", "share: video sound ${it.message}") }.getOrNull() ?: return null
        var peak = 0
        for (i in 44 until wav.size - 1 step 2) peak = maxOf(peak, kotlin.math.abs(((wav[i].toInt() and 0xff) or (wav[i + 1].toInt() shl 8)).toShort().toInt()))
        return if (peak < 200) null else Base64.encodeToString(wav, Base64.NO_WRAP)
    }

    /** (1.12.0) A PDF's first pages (up to 4), two by two, white like paper, in one picture. */
    private fun pages(uri: Uri): String? {
        val fd = contentResolver.openFileDescriptor(uri, "r") ?: return null
        fd.use {
            val pdf = android.graphics.pdf.PdfRenderer(it)
            pdf.use { r ->
                val shots = (0 until minOf(4, r.pageCount)).map { i ->
                    r.openPage(i).use { p ->
                        val k = PAGE.toFloat() / maxOf(p.width, p.height)
                        val bmp = Bitmap.createBitmap((p.width * k).toInt().coerceAtLeast(1), (p.height * k).toInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
                        bmp.eraseColor(Color.WHITE)
                        p.render(bmp, null, null, android.graphics.pdf.PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        bmp
                    }
                }
                if (shots.isEmpty()) return null
                if (shots.size == 1) return jpeg(shots[0])
                val cw = shots.maxOf { s -> s.width }
                val ch = shots.maxOf { s -> s.height }
                val sheet = Bitmap.createBitmap(cw * 2 + GAP, ch * ((shots.size + 1) / 2) + GAP * ((shots.size - 1) / 2), Bitmap.Config.RGB_565)
                val c = Canvas(sheet)
                c.drawColor(Color.DKGRAY)
                shots.forEachIndexed { i, s -> c.drawBitmap(s, (i % 2) * (cw + GAP).toFloat(), (i / 2) * (ch + GAP).toFloat(), null) }
                return jpeg(sheet)
            }
        }
    }

    /** What the reading of a PDF gave: its text (cut to PDF_MAX_CHARS when [cut]), or the [code] that says why there is none:
     * "image" (no readable text: the pictures of its pages go on), "encrypted", "large", "error". */
    private class PdfRead(val text: String, val code: String, val cut: Boolean)

    /** The readable text of a PDF, read on the device (no library). Its streams are inflated (Flate, with or without a PNG
     * predictor); a font's ToUnicode map turns its glyph codes (hex strings, as most PDFs made by Word or LibreOffice keep
     * them) into letters; the text operators (Tj, TJ, with literal or hex strings) are read. A PDF that keeps no readable
     * text gives "image"; one that needs a password gives "encrypted". Never throws (the caller also catches). */
    private fun pdfText(size: Long, open: () -> java.io.InputStream?): PdfRead {
        if (size > PDF_MAX_BYTES) return PdfRead("", "large", false)
        val raw = open()?.use { input ->
            val out = ByteArrayOutputStream()
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                out.write(buf, 0, n)
                if (out.size() > PDF_MAX_BYTES) return PdfRead("", "large", false)
            }
            out.toByteArray()
        } ?: return PdfRead("", "error", false)
        val source = raw.toString(Charsets.ISO_8859_1)
        if (source.contains("/Encrypt")) return PdfRead("", "encrypted", false)
        // every stream: the pages' content (text operators) and the glyph maps (ToUnicode, bfchar/bfrange)
        val pages = ArrayList<String>()
        val maps = ArrayList<String>()
        var cursor = 0
        var seen = 0
        while (seen < PDF_MAX_STREAMS) {
            val at = source.indexOf("stream", cursor)
            if (at < 0) break
            if (at >= 3 && source.startsWith("end", at - 3)) { cursor = at + 6; continue }
            var start = at + 6
            if (start < source.length && source[start] == '\r') start++
            if (start < source.length && source[start] == '\n') start++
            val end = source.indexOf("endstream", start)
            if (end < 0) break
            cursor = end + 9
            seen++
            // the dictionary is what follows the last "obj" before the keyword (a nested << >> inside it is fine)
            val dict = source.substring(maxOf(0, at - 800), at).substringAfterLast("obj")
            if (dict.contains("/Filter") && !dict.contains("/FlateDecode")) continue
            val bytes = raw.copyOfRange(start, end)
            val content = if (dict.contains("/FlateDecode")) {
                val inflated = inflate(bytes) ?: continue
                unPredict(inflated, dict)
            } else bytes
            val s = content.toString(Charsets.ISO_8859_1)
            when {
                s.contains("beginbfchar") || s.contains("beginbfrange") -> maps.add(s)
                BT_ET.containsMatchIn(s) -> pages.add(s)
            }
        }
        val glyphs = HashMap<String, String>()
        for (m in maps) readToUnicode(m, glyphs)
        val text = StringBuilder()
        for (page in pages) {
            if (text.length >= PDF_MAX_CHARS) break
            TEXT_SHOW.findAll(page).forEach { m ->
                val chunk = m.groupValues[1].ifEmpty { m.groupValues[2] }
                val line = StringBuilder()
                STRING_IN.findAll(chunk).forEach { t ->
                    val literal = t.groups[1]
                    if (literal != null) line.append(unescape(literal.value))
                    else line.append(decodeHex(t.groupValues[2], glyphs))
                }
                if (line.isNotBlank()) text.append(line).append(' ')
            }
        }
        // glyph codes with no map leave control characters: not words
        val result = text.toString().replace(Regex("[ \\t]+"), " ").trim()
        val letters = result.count { it.isLetter() }
        if (result.length < 20 || letters * 2 < result.length) return PdfRead("", "image", false)
        return if (result.length > PDF_MAX_CHARS) PdfRead(result.take(PDF_MAX_CHARS), "", true) else PdfRead(result, "", false)
    }

    /** A literal string's escapes: octal codes, \( \) \\ and the line breaks. */
    private fun unescape(s: String): String = Regex("\\\\([0-7]{1,3})").replace(s) { o -> o.groupValues[1].toInt(8).toChar().toString() }
        .replace(Regex("\\\\([()\\\\])"), "$1").replace("\\n", "\n").replace("\\r", "")

    /** A hex string's text through the glyph map (2-byte codes when the map has them, else 1-byte); with no map, the bytes are the letters. */
    private fun decodeHex(hexIn: String, glyphs: Map<String, String>): String {
        val hex = hexIn.filterNot { it.isWhitespace() }
        if (hex.length < 2) return ""
        if (glyphs.isEmpty()) {
            val sb = StringBuilder()
            var i = 0
            while (i + 1 < hex.length) { sb.append(hex.substring(i, i + 2).toInt(16).toChar()); i += 2 }
            return sb.toString()
        }
        val width = if (glyphs.keys.any { it.length == 4 }) 4 else 2
        val sb = StringBuilder()
        var i = 0
        while (i + width <= hex.length) {
            sb.append(glyphs[hex.substring(i, i + width).uppercase()] ?: "")
            i += width
        }
        return sb.toString()
    }

    /** The glyph map of a ToUnicode stream: <code> <text> pairs (bfchar) and <lo> <hi> <text> ranges (bfrange), into [out]. */
    private fun readToUnicode(s: String, out: MutableMap<String, String>) {
        BF_CHAR_SECTION.findAll(s).forEach { section ->
            BF_CHAR.findAll(section.groupValues[1]).forEach { m ->
                if (out.size < PDF_MAX_GLYPHS) out[m.groupValues[1].uppercase()] = utf16(m.groupValues[2])
            }
        }
        BF_RANGE_SECTION.findAll(s).forEach { section -> readRanges(section.groupValues[1], out) }
    }

    private fun readRanges(s: String, out: MutableMap<String, String>) {
        BF_RANGE.findAll(s).forEach { m ->
            val lo = m.groupValues[1]
            val hi = m.groupValues[2]
            val from = lo.toIntOrNull(16) ?: return@forEach
            val to = hi.toIntOrNull(16) ?: return@forEach
            val target = m.groupValues[3]
            if (target.startsWith("[")) {
                HEX.findAll(target).forEachIndexed { i, h -> if (from + i <= to && out.size < PDF_MAX_GLYPHS) out[code(from + i, lo.length)] = utf16(h.groupValues[1]) }
            } else {
                val base = target.trim('<', '>').toIntOrNull(16) ?: return@forEach
                for (c in from..minOf(to, from + PDF_MAX_GLYPHS)) {
                    if (out.size >= PDF_MAX_GLYPHS) break
                    val text = String(Character.toChars((base + (c - from)).coerceIn(0, 0x10FFFF)))
                    out[code(c, lo.length)] = text
                }
            }
        }
    }

    private fun code(value: Int, width: Int): String = value.toString(16).uppercase().padStart(width, '0')

    /** The text of a UTF-16BE hex string (one byte: a Latin-1 letter). */
    private fun utf16(hex: String): String {
        if (hex.length % 2 == 1) return ""
        if (hex.length == 2) return hex.toInt(16).toChar().toString()
        val bytes = ByteArray(hex.length / 2) { hex.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
        return String(bytes, Charsets.UTF_16BE)
    }

    /** Undoes a PNG predictor (/Predictor 10 to 15, as its /Columns, /Colors, /BitsPerComponent say); other data as it is. */
    private fun unPredict(data: ByteArray, dict: String): ByteArray {
        val predictor = Regex("/Predictor\\s+(\\d+)").find(dict)?.groupValues?.get(1)?.toIntOrNull() ?: 1
        if (predictor < 10) return data
        val columns = Regex("/Columns\\s+(\\d+)").find(dict)?.groupValues?.get(1)?.toIntOrNull() ?: 1
        val colors = Regex("/Colors\\s+(\\d+)").find(dict)?.groupValues?.get(1)?.toIntOrNull() ?: 1
        val bits = Regex("/BitsPerComponent\\s+(\\d+)").find(dict)?.groupValues?.get(1)?.toIntOrNull() ?: 8
        val rowLen = (columns * colors * bits + 7) / 8
        if (rowLen <= 0) return data
        val bpp = maxOf(1, colors * bits / 8)
        val rows = (data.size + rowLen) / (rowLen + 1)
        val out = ByteArray(rows * rowLen)
        var prev = ByteArray(rowLen)
        var src = 0
        for (r in 0 until rows) {
            if (src >= data.size) break
            val filter = data[src++].toInt() and 0xff
            val row = ByteArray(rowLen)
            for (i in 0 until rowLen) {
                val value = if (src < data.size) data[src].toInt() and 0xff else 0
                src++
                val left = if (i >= bpp) row[i - bpp].toInt() and 0xff else 0
                val up = prev[i].toInt() and 0xff
                val upLeft = if (i >= bpp) prev[i - bpp].toInt() and 0xff else 0
                val v = when (filter) {
                    1 -> value + left
                    2 -> value + up
                    3 -> value + (left + up) / 2
                    4 -> value + paeth(left, up, upLeft)
                    else -> value
                }
                row[i] = v.toByte()
            }
            row.copyInto(out, r * rowLen)
            prev = row
        }
        return out
    }

    private fun paeth(a: Int, b: Int, c: Int): Int {
        val p = a + b - c
        val pa = kotlin.math.abs(p - a)
        val pb = kotlin.math.abs(p - b)
        val pc = kotlin.math.abs(p - c)
        return if (pa <= pb && pa <= pc) a else if (pb <= pc) b else c
    }

    /** Inflates a PDF stream, never more than PDF_MAX_INFLATED bytes; what came before a damaged end is kept; null when there is none. */
    private fun inflate(data: ByteArray): ByteArray? {
        val inflater = java.util.zip.Inflater()
        return try {
            inflater.setInput(data)
            val out = ByteArrayOutputStream()
            val buf = ByteArray(32 * 1024)
            try {
                while (!inflater.finished() && out.size() < PDF_MAX_INFLATED) {
                    val n = inflater.inflate(buf)
                    if (n == 0 && (inflater.needsInput() || inflater.needsDictionary())) break
                    out.write(buf, 0, n)
                }
            } catch (e: java.util.zip.DataFormatException) {
                // a damaged end: what came before it stays
            }
            if (out.size() == 0) null else out.toByteArray()
        } catch (e: Throwable) {
            null
        } finally {
            inflater.end()
        }
    }

    /** A file's size in bytes, or -1 when Android doesn't say. */
    private fun sizeOf(uri: Uri): Long = runCatching { contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } }.getOrNull() ?: -1L

    /** (1.12.0) A Word file's words (its document.xml, paragraphs kept), at most DOC characters. */
    private fun docx(uri: Uri): String {
        contentResolver.openInputStream(uri)?.use { input ->
            java.util.zip.ZipInputStream(input).use { zip ->
                while (true) {
                    val e = zip.nextEntry ?: break
                    if (e.name != "word/document.xml") continue
                    val xml = zip.readBytes().toString(Charsets.UTF_8)
                    return xml.replace(Regex("</w:p>"), "\n").replace(Regex("<w:tab/>"), "\t").replace(Regex("<[^>]+>"), "")
                        .replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'")
                        .replace(Regex("\n{3,}"), "\n\n").trim().take(DOC)
                }
            }
        }
        return ""
    }

    /** (1.16.x) A text file's bytes as they are, base64 (at most DOC_BYTES; the rest is said cut): her page decodes them
     * (UTF-8, UTF-16, Latin-1…) and keeps DOC characters (share.js). */
    private fun plainBytes(uri: Uri): Pair<String, Boolean> {
        val bytes = contentResolver.openInputStream(uri)?.use { input ->
            val out = ByteArrayOutputStream()
            val buf = ByteArray(64 * 1024)
            while (out.size() <= DOC_BYTES) {
                val n = input.read(buf)
                if (n < 0) break
                out.write(buf, 0, n)
            }
            out.toByteArray()
        } ?: ByteArray(0)
        val cut = bytes.size > DOC_BYTES
        return Base64.encodeToString(if (cut) bytes.copyOf(DOC_BYTES) else bytes, Base64.NO_WRAP) to cut
    }

    // ---- (1.13.0) an APK, and files she doesn't open ----

    private var apkInfo: android.content.pm.PackageInfo? = null
    private var apkLabel = ""
    private var apkSize = 0L

    /** The facts of an APK (read from the file, never run), for her AI to explain; the copy waits for Android's installer. */
    private fun apkFacts(uri: Uri, name: String): String {
        val dir = java.io.File(cacheDir, "inbox").apply { mkdirs() }
        val f = java.io.File(dir, "in.apk")
        contentResolver.openInputStream(uri)?.use { i -> f.outputStream().use { o -> i.copyTo(o) } } ?: return ""
        apkSize = f.length()
        val pm = packageManager
        val info = pm.getPackageArchiveInfo(f.path, android.content.pm.PackageManager.GET_PERMISSIONS) ?: return ""
        info.applicationInfo?.let { it.sourceDir = f.path; it.publicSourceDir = f.path }
        apkInfo = info
        apkLabel = info.applicationInfo?.loadLabel(pm)?.toString()?.takeIf { it.isNotBlank() } ?: info.packageName
        val perms = info.requestedPermissions?.toList().orEmpty()
        val notable = mapOf(
            "READ_SMS" to "reads your texts", "SEND_SMS" to "sends texts", "RECEIVE_SMS" to "receives texts",
            "READ_CONTACTS" to "reads your contacts", "READ_CALL_LOG" to "reads your call log", "RECORD_AUDIO" to "uses the microphone",
            "CAMERA" to "uses the camera", "ACCESS_FINE_LOCATION" to "knows your exact location", "BIND_ACCESSIBILITY_SERVICE" to "controls the screen (accessibility)",
            "SYSTEM_ALERT_WINDOW" to "draws over other apps", "BIND_DEVICE_ADMIN" to "device administrator", "REQUEST_INSTALL_PACKAGES" to "installs other apps",
            "BIND_NOTIFICATION_LISTENER_SERVICE" to "reads your notifications", "MANAGE_EXTERNAL_STORAGE" to "all your files",
        )
        val flagged = notable.filterKeys { k -> perms.any { it.endsWith(".$k") || it == k } }.values
        val installed = runCatching { pm.getPackageInfo(info.packageName, 0).versionName }.getOrNull()
        return buildString {
            append("An APK file: $name (${android.text.format.Formatter.formatShortFileSize(this@ShareActivity, apkSize)}).\n")
            append("App name: $apkLabel. Package: ${info.packageName}. Version: ${info.versionName ?: "?"}.\n")
            append(if (installed != null) "It is already installed on this phone (version $installed): this would update it.\n" else "It is not installed on this phone yet.\n")
            append("It asks for ${perms.size} permissions")
            if (flagged.isNotEmpty()) append(", among them: ${flagged.joinToString("; ")}") else append(", none of the delicate ones")
            append(".\nAndroid's installer screen is about to open for the person to confirm; she cannot install anything on her own.")
        }
    }

    /** What a file she doesn't read looks like: its name, type, size and, for a zip, what's inside. */
    private fun fileFacts(uri: Uri, name: String, type: String): String {
        val size = contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.SIZE), null, null, null)?.use { c -> if (c.moveToFirst() && !c.isNull(0)) c.getLong(0) else null }
        val inside = if (type == "application/zip" || name.endsWith(".zip", true)) runCatching {
            contentResolver.openInputStream(uri)?.use { raw ->
                java.util.zip.ZipInputStream(raw).use { z ->
                    val names = ArrayList<String>()
                    var n = 0
                    while (names.size < 40) { val e = z.nextEntry ?: break; n++; names.add(e.name) }
                    names.joinToString(", ")
                }
            }
        }.getOrNull().orEmpty() else ""
        return buildString {
            append("A file: $name. Type: ${type.ifBlank { "unknown" }}.")
            if (size != null) append(" Size: ${android.text.format.Formatter.formatShortFileSize(this@ShareActivity, size)}.")
            if (inside.isNotBlank()) append("\nInside it (first entries): $inside.")
        }
    }

    /** Android's installer for the APK just read, if the phone lets Capri hand it over; the person always taps the final yes. */
    private fun askInstall() {
        val v = apkInfo?.versionName ?: "?"
        val n = apkInfo?.requestedPermissions?.size ?: 0
        android.app.AlertDialog.Builder(this)
            .setTitle(getString(R.string.share_apk_title, apkLabel))
            .setMessage(getString(R.string.share_apk_body, v, n, android.text.format.Formatter.formatShortFileSize(this, apkSize)))
            .setPositiveButton(R.string.share_apk_install) { _, _ ->
                if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
                    Toast.makeText(this, R.string.share_apk_allow, Toast.LENGTH_LONG).show()
                    runCatching { startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) }
                } else {
                    runCatching {
                        startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(ApkProvider.inbox(this), "application/vnd.android.package-archive")
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                    }.onFailure { Diag.add("W", "apk installer: ${it.message}") }
                }
                finish()
            }
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }

    /**
     * (1.12.0) A sound file for her AI (base64 + format). (1.13.3) Only a small MP3 or WAV goes as it is; any other song
     * (M4A, FLAC, OGG, a long MP3) is decoded here and goes as a short WAV of its middle, so every format and size works.
     */
    private fun sound(uri: Uri, type: String, name: String): Pair<String, String>? {
        val ext = name.substringAfterLast('.', "").lowercase()
        val size = runCatching { contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } }.getOrNull() ?: -1L
        val plain = ext == "mp3" || ext == "wav" || type.contains("mpeg") || type.contains("wav")
        if (plain && size in 1..SOUND.toLong()) {
            val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
            if (bytes != null && bytes.size <= SOUND) {
                return Base64.encodeToString(bytes, Base64.NO_WRAP) to (if (type.contains("wav") || ext == "wav") "wav" else "mp3")
            }
        }
        val wav = runCatching { wavOf(uri) }.onFailure { Diag.add("W", "share: sound ${it.message}") }.getOrNull()
        return wav?.let { Base64.encodeToString(it, Base64.NO_WRAP) to "wav" }
    }

    /** A song decoded to 16 kHz mono 16-bit WAV: up to 75 s, from its middle when it is long (or from its start: fromStart, a video). Null if Android can't read it. */
    private fun wavOf(uri: Uri, fromStart: Boolean = false, seconds: Int = 75): ByteArray? {
        val extractor = android.media.MediaExtractor()
        var codec: android.media.MediaCodec? = null
        try {
            extractor.setDataSource(this, uri, null)
            val track = (0 until extractor.trackCount).firstOrNull {
                extractor.getTrackFormat(it).getString(android.media.MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: return null
            extractor.selectTrack(track)
            val format = extractor.getTrackFormat(track)
            val mime = format.getString(android.media.MediaFormat.KEY_MIME) ?: return null
            val micros = if (format.containsKey(android.media.MediaFormat.KEY_DURATION)) format.getLong(android.media.MediaFormat.KEY_DURATION) else 0L
            if (!fromStart && micros > 110_000_000L) extractor.seekTo(minOf(micros / 2 - 37_500_000L, micros - 80_000_000L).coerceAtLeast(0), android.media.MediaExtractor.SEEK_TO_CLOSEST_SYNC)
            codec = android.media.MediaCodec.createDecoderByType(mime)
            codec.configure(format, null, null, 0)
            codec.start()
            var rate = format.getInteger(android.media.MediaFormat.KEY_SAMPLE_RATE)
            var channels = format.getInteger(android.media.MediaFormat.KEY_CHANNEL_COUNT).coerceAtLeast(1)
            var mono = ShortArray(rate * seconds)
            var count = 0
            val info = android.media.MediaCodec.BufferInfo()
            var inputDone = false
            var outputDone = false
            val end = System.currentTimeMillis() + 60_000
            while (!outputDone && count < mono.size && System.currentTimeMillis() < end) {
                if (!inputDone) {
                    val i = codec.dequeueInputBuffer(10_000)
                    if (i >= 0) {
                        val buf = codec.getInputBuffer(i)!!
                        val n = extractor.readSampleData(buf, 0)
                        if (n < 0) { codec.queueInputBuffer(i, 0, 0, 0, android.media.MediaCodec.BUFFER_FLAG_END_OF_STREAM); inputDone = true }
                        else { codec.queueInputBuffer(i, 0, n, extractor.sampleTime, 0); extractor.advance() }
                    }
                }
                val o = codec.dequeueOutputBuffer(info, 10_000)
                if (o == android.media.MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    val f = codec.outputFormat
                    if (f.containsKey(android.media.MediaFormat.KEY_SAMPLE_RATE)) rate = f.getInteger(android.media.MediaFormat.KEY_SAMPLE_RATE)
                    if (f.containsKey(android.media.MediaFormat.KEY_CHANNEL_COUNT)) channels = f.getInteger(android.media.MediaFormat.KEY_CHANNEL_COUNT).coerceAtLeast(1)
                    if (mono.size < rate * seconds) mono = mono.copyOf(rate * seconds)
                } else if (o >= 0) {
                    val raw = codec.getOutputBuffer(o)!!
                    (raw as java.nio.Buffer).position(info.offset)
                    val out = raw.order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                    val frames = info.size / 2 / channels
                    var f = 0
                    while (f < frames && count < mono.size) {
                        var sum = 0
                        for (c in 0 until channels) sum += out.get(f * channels + c).toInt()
                        mono[count++] = (sum / channels).toShort()
                        f++
                    }
                    if (info.flags and android.media.MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
                    codec.releaseOutputBuffer(o, false)
                }
            }
            if (count < rate) return null
            // down to 16 kHz: each new sample is the average of the old ones it covers
            val target = 16_000
            val n = (count.toLong() * target / rate).toInt()
            val pcm = java.nio.ByteBuffer.allocate(44 + n * 2).order(java.nio.ByteOrder.LITTLE_ENDIAN)
            pcm.put("RIFF".toByteArray()).putInt(36 + n * 2).put("WAVE".toByteArray())
                .put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(1).putInt(target).putInt(target * 2).putShort(2).putShort(16)
                .put("data".toByteArray()).putInt(n * 2)
            for (k in 0 until n) {
                val from = (k.toLong() * rate / target).toInt()
                val to = ((k + 1).toLong() * rate / target).toInt().coerceIn(from + 1, count)
                var sum = 0L
                for (m in from until to) sum += mono[m]
                pcm.putShort((sum / (to - from)).toShort())
            }
            return pcm.array()
        } finally {
            runCatching { codec?.stop() }
            runCatching { codec?.release() }
            runCatching { extractor.release() }
        }
    }

    private fun fit(bmp: Bitmap, max: Int): Bitmap {
        val k = max.toFloat() / maxOf(bmp.width, bmp.height)
        return if (k >= 1f) bmp else Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt().coerceAtLeast(1), (bmp.height * k).toInt().coerceAtLeast(1), true)
    }

    private fun jpeg(bmp: Bitmap): String {
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 80, out)
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    companion object {
        private const val MAX = 1280
        private const val RECEIPT_MAX = 2200
        private const val FRAME = 640
        private const val GAP = 8
        private const val PAGE = 900
        // (1.16.x) what a file or a shared text gives her: 200 000 characters (LongText, share.js says when it is cut)
        private const val DOC = 200_000
        private const val DOC_BYTES = 800_000 // a text file's bytes as they are (her page decodes them: UTF-8, UTF-16, Latin-1)
        private const val TEXT_MAX = 200_000 // a text shared from another app
        private const val PDF_MAX_STREAMS = 400
        private const val PDF_MAX_BYTES = 30_000_000
        private const val PDF_MAX_INFLATED = 8_000_000
        private const val PDF_MAX_CHARS = 200_000
        private const val PDF_MAX_GLYPHS = 200_000
        private const val SOUND = 4_000_000

        private val BT_ET = Regex("\\bBT\\b[\\s\\S]*?\\bET\\b")
        // [(Hel)-20(lo)] TJ  and  (Hello) Tj  or  <0048> Tj (group 1 and 2)
        private val TEXT_SHOW = Regex("\\[((?:\\\\.|[^\\]])*)\\]\\s*TJ|(\\((?:\\\\.|[^\\\\()])*\\)|<[0-9A-Fa-f\\s]*>)\\s*Tj")
        // one string inside them: a literal (group 1, its inside) or a hex string (group 2)
        private val STRING_IN = Regex("\\(((?:\\\\.|[^\\\\()])*)\\)|<([0-9A-Fa-f\\s]*)>")
        private val BF_CHAR_SECTION = Regex("beginbfchar([\\s\\S]*?)endbfchar")
        private val BF_RANGE_SECTION = Regex("beginbfrange([\\s\\S]*?)endbfrange")
        private val BF_CHAR = Regex("<([0-9A-Fa-f]+)>\\s*<([0-9A-Fa-f]+)>")
        private val BF_RANGE = Regex("<([0-9A-Fa-f]+)>\\s*<([0-9A-Fa-f]+)>\\s*(<[0-9A-Fa-f]+>|\\[[^\\]]*\\])")
        private val HEX = Regex("<([0-9A-Fa-f]+)>")
        private val TEXT_FILE = Regex(
            ".*\\.(txt|md|markdown|csv|tsv|json|mcmeta|mcfunction|lang|srt|vtt|log|java|kt|kts|gradle|js|mjs|ts|py|yml|yaml|xml|html|htm|css|scss|toml|ini|cfg|conf|properties|sh|bat|c|h|cpp|hpp|cs|go|rs|rb|php|swift|dart|lua|sql)$",
            RegexOption.IGNORE_CASE,
        )

        const val EXTRA_APP_CHAT = "capri.appChat"

        /** What was shared, until her page takes it (share:take): { kind, text, image? } */
        @Volatile var pending: JSONObject? = null

        fun take(): JSONObject? = pending.also { pending = null }
    }
}
