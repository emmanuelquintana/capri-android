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
            .joinToString("\n").trim().take(2000)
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
                uri != null && (type.startsWith("text/") && type != "text/plain" || name.matches(Regex(".*\\.(txt|md|csv|json|srt)$", RegexOption.IGNORE_CASE))) -> "doc"
                // (1.12.0, community: "que Capri pueda escuchar canciones y reconocer sus títulos") a song or a voice note
                uri != null && (type.startsWith("audio/") || name.matches(Regex(".*\\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|wma|amr|3gp|mka|weba)$", RegexOption.IGNORE_CASE))) -> "audio"
                // (1.13.0, community: "que Capri te ayude a instalar apks y archivos… un resumen de cada archivo") an APK:
                // what it is, and Android's installer if you want it; any other file: what it seems to be
                uri != null && (type == "application/vnd.android.package-archive" || name.endsWith(".apk", true)) -> "apk"
                uri != null && !type.startsWith("text/") -> "file"
                else -> "text"
            }
            var words = ""
            var audio: Pair<String, String>? = null
            var clip: String? = null // (1.14.0) a video's sound, as a WAV (its first 75 s)
            val image = runCatching {
                when (kind) {
                    "video" -> { clip = videoSound(uri!!); frames(uri!!) }
                    "image" -> picture(uri!!)
                    // Keep the rendered preview for image-only PDFs, and extract text locally
                    // when it is present. Extraction is paginated and bounded so a large PDF
                    // cannot block the app or consume unbounded memory.
                    "pdf" -> { words = pdfText(uri!!); pages(uri!!) }
                    "doc" -> { words = if (name.endsWith(".docx", true) || type.contains("wordprocessingml")) docx(uri!!) else plain(uri!!); null }
                    "audio" -> { audio = sound(uri!!, type, name); null }
                    "apk" -> { words = apkFacts(uri!!, name); null }
                    "file" -> { words = fileFacts(uri!!, name, type); null }
                    else -> null
                }
            }.onFailure { Diag.add("W", "share: ${it.message}") }.getOrNull()
            if (kind == "pdf" && words.isNotBlank()) {
                pending = JSONObject().put("kind", "pdf").put("text", text).put("name", name).put("doc", words).apply {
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
            if ((kind == "doc" || kind == "apk" || kind == "file") && words.isNotBlank() || kind == "audio" && audio != null) {
                pending = JSONObject().put("kind", kind).put("text", text).put("name", name).apply {
                    if (app != null) put("app", app)
                    if (kind == "doc" || kind == "apk" || kind == "file") put("doc", words)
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
            if (image == null && clip == null && text.isEmpty()) {
                runOnUiThread {
                    Toast.makeText(this, R.string.share_failed, Toast.LENGTH_LONG).show()
                    finish()
                }
                return@make
            }
            pending = JSONObject().put("kind", if (image == null && clip == null) "text" else kind).put("text", text).put("name", name).apply {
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
    private fun picture(uri: Uri): String? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= MAX) sample *= 2
        val bmp = contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        return jpeg(fit(bmp, MAX))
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

    /** Pulls the readable text out of a PDF on the device: it walks the file's streams (inflating the
     * compressed ones, a bounded amount) and reads the plain text operators (Tj/TJ). A PDF that keeps its
     * letters as glyph codes, or only holds pictures, gives back "" and goes through the preview path. */
    private fun pdfText(uri: Uri): String {
        val raw = runCatching {
            contentResolver.openInputStream(uri)?.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(64 * 1024)
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    out.write(buf, 0, n)
                    if (out.size() > PDF_MAX_BYTES) return ""
                }
                out.toByteArray()
            }
        }.getOrNull() ?: return ""
        val source = raw.toString(Charsets.ISO_8859_1)
        val text = StringBuilder()
        val strings = Regex("\\((?:\\\\.|[^\\\\()])*\\)")
        var cursor = 0
        var streams = 0
        while (streams < PDF_MAX_STREAMS && text.length < PDF_MAX_CHARS) {
            val at = source.indexOf("stream", cursor)
            if (at < 0) break
            if (at >= 3 && source.startsWith("end", at - 3)) { cursor = at + 6; continue }
            var start = at + 6
            if (start < source.length && source[start] == '\r') start++
            if (start < source.length && source[start] == '\n') start++
            val end = source.indexOf("endstream", start)
            if (end < 0) break
            val head = source.substring(maxOf(0, at - 400), at)
            cursor = end + 9
            val dict = head.substringAfterLast("<<", head)
            val bytes = raw.copyOfRange(start, end)
            val content = when {
                dict.contains("/FlateDecode") -> inflate(bytes) ?: continue
                dict.contains("/Filter") -> continue
                else -> bytes
            }
            val page = content.toString(Charsets.ISO_8859_1)
            if (!page.contains("BT") || !page.contains("ET")) continue
            streams++
            // [(Hel)-20(lo)] TJ  and  (Hello) Tj
            Regex("\\[((?:\\\\.|[^\\]])*)\\]\\s*TJ|(\\((?:\\\\.|[^\\\\()])*\\))\\s*Tj").findAll(page).forEach { m ->
                val chunk = m.groupValues[1].ifEmpty { m.groupValues[2] }
                val line = StringBuilder()
                strings.findAll(chunk).forEach { part ->
                    line.append(Regex("\\\\([0-7]{3})").replace(part.value.substring(1, part.value.length - 1)) { o -> o.groupValues[1].toInt(8).toChar().toString() }
                        .replace(Regex("\\\\([()\\\\])"), "$1").replace("\\n", "\n").replace("\\r", ""))
                }
                if (line.isNotBlank()) text.append(line).append(' ')
            }
        }
        // glyph-code PDFs leave strings of control characters: not words
        val result = text.toString().replace(Regex("[ \\t]+"), " ").trim()
        val letters = result.count { it.isLetter() }
        if (result.length < 20 || letters * 2 < result.length) return ""
        return if (result.length > PDF_MAX_CHARS) result.take(PDF_MAX_CHARS) + "\n[PDF: se alcanzó el límite de texto]" else result
    }

    /** Inflates a PDF stream, never more than PDF_MAX_INFLATED bytes; null when it is not valid data. */
    private fun inflate(data: ByteArray): ByteArray? = runCatching {
        val inflater = java.util.zip.Inflater()
        try {
            inflater.setInput(data)
            val out = ByteArrayOutputStream()
            val buf = ByteArray(32 * 1024)
            while (!inflater.finished() && out.size() < PDF_MAX_INFLATED) {
                val n = inflater.inflate(buf)
                if (n == 0 && (inflater.needsInput() || inflater.needsDictionary())) break
                out.write(buf, 0, n)
            }
            out.toByteArray()
        } finally { inflater.end() }
    }.getOrNull()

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

    private fun plain(uri: Uri): String = contentResolver.openInputStream(uri)?.use { it.readBytes().take(DOC * 3).toByteArray().toString(Charsets.UTF_8) }?.trim()?.take(DOC) ?: ""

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
    private fun wavOf(uri: Uri, fromStart: Boolean = false): ByteArray? {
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
            var mono = ShortArray(rate * 75)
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
                    if (mono.size < rate * 75) mono = mono.copyOf(rate * 75)
                } else if (o >= 0) {
                    val raw = codec.getOutputBuffer(o)!!
                    raw.position(info.offset)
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
        private const val FRAME = 640
        private const val GAP = 8
        private const val PAGE = 900
        private const val DOC = 12_000
        private const val PDF_MAX_STREAMS = 60
        private const val PDF_MAX_BYTES = 30_000_000
        private const val PDF_MAX_INFLATED = 2_000_000
        private const val PDF_MAX_CHARS = 80_000
        private const val SOUND = 4_000_000

        const val EXTRA_APP_CHAT = "capri.appChat"

        /** What was shared, until her page takes it (share:take): { kind, text, image? } */
        @Volatile var pending: JSONObject? = null

        fun take(): JSONObject? = pending.also { pending = null }
    }
}
