package io.github.emmanuelquintana.capri

import android.content.Context
import android.os.Handler
import android.os.Looper
import ai.moonshine.voice.JNI
import ai.moonshine.voice.Transcriber
import ai.moonshine.voice.TranscriptEvent
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

/** Optional Spanish recognition after local activation. Never opens a microphone or uploads audio. */
object MoonshineEars {
    private const val BASE = "https://download.moonshine.ai/model/tiny-streaming-es/quantized_26_08_24/"
    private val files = listOf(
        Triple("adapter.ort", 1318472L, "2efd97cd2ee7d89578dd1d429a849be9fe37ac81dd9c4e1d31c8a2e7f85d43e6"),
        Triple("cross_kv.ort", 1288120L, "9e268b1b3bb0f9ff79bca6e76055d41298de0a5ba52505ee04907a2642efa3ae"),
        Triple("decoder_kv.ort", 19717336L, "7adf56b982df98e385d71823b9a40cf9296ae3a746efcf03f3d7bb4604032db0"),
        Triple("encoder.ort", 7772792L, "ec9eb43a01fbfe242a2c6a86050cffe4a31050e1c9f084e98560d6c100004505"),
        Triple("frontend.model.ort", 23176L, "9d19434b861de0c1d2aff52556911ae565cf3212ebe6d7f797c76c5c5066c2fc"),
        Triple("frontend.weights.ort", 2093280L, "5e4d5471cd5d984d4b94a603d861539ebf1dc72de11b0cf13f38316725d5ce48"),
        Triple("streaming_config.json", 509L, "d31afd7c2dd5ee9ae3fa232312c5b42cb3e4fe1c6e9c53d885f2bea63023790a"),
        Triple("tokenizer.bin", 102888L, "5fbb7d4314dcb18e03c5f975609e4a4cd572b22b01d2b2accb1b3e6830696f36"),
    )
    private val main = Handler(Looper.getMainLooper())
    private val downloading = AtomicBoolean(false)
    private val working = AtomicBoolean(false)
    private val fileLock = Any()
    private fun root(c: Context) = File(c.filesDir, "ears-v2")
    private fun active(c: Context) = File(root(c), "tiny-es-26-08-24")
    fun supported(c: Context) = File(c.applicationInfo.nativeLibraryDir, "libmoonshine-jni.so").isFile
    fun present(c: Context) = files.all { (n, bytes, _) -> File(active(c), n).let { it.isFile && it.length() == bytes } }
    private fun valid(dir: File) = files.all { (n, bytes, hash) ->
        val f = File(dir, n)
        f.isFile && f.length() == bytes && digest(f) == hash
    }
    private fun digest(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val b = ByteArray(65536)
            while (true) { val n = input.read(b); if (n < 0) break; md.update(b, 0, n) }
        }
        return md.digest().joinToString("") { "%02x".format(it.toInt() and 255) }
    }

    /** Called only from the user's download action. A broken download never replaces a working model. */
    fun install(context: Context, done: (Boolean) -> Unit) {
        val c = context.applicationContext
        if (!supported(c) || !downloading.compareAndSet(false, true)) { done(false); return }
        Thread({
            val ok = try {
                synchronized(fileLock) {
                    val base = root(c).apply { mkdirs() }
                    val dest = active(c)
                    val old = File(base, ".tiny-es-backup")
                    // Recover the verified previous installation if a process died between renames.
                    if (!dest.exists() && old.exists() && valid(old)) check(old.renameTo(dest))
                    if (valid(dest)) true else {
                        val temp = File(base, ".tiny-es-staging").apply { deleteRecursively(); check(mkdirs()) }
                        try {
                            check(base.usableSpace > files.sumOf { it.second } + 8_000_000L) { "space" }
                            for ((name, size, sha) in files) {
                                val conn = URL(BASE + name).openConnection() as HttpURLConnection
                                try {
                                    conn.connectTimeout = 15_000; conn.readTimeout = 30_000
                                    check(conn.responseCode == 200 && conn.url.protocol == "https") { "network" }
                                    val target = File(temp, name)
                                    var count = 0L
                                    conn.inputStream.use { input -> target.outputStream().buffered().use { output ->
                                        val b = ByteArray(65536)
                                        while (true) { val n = input.read(b); if (n < 0) break; count += n; check(count <= size); output.write(b, 0, n) }
                                    } }
                                    check(count == size && digest(target) == sha) { "integrity" }
                                } finally { conn.disconnect() }
                            }
                            check(valid(temp))
                            old.deleteRecursively()
                            val movedOld = dest.exists() && dest.renameTo(old)
                            check(!dest.exists()) { "old model" }
                            if (!temp.renameTo(dest)) { if (movedOld) old.renameTo(dest); error("install") }
                            old.deleteRecursively()
                            true
                        } finally { temp.deleteRecursively() }
                    }
                }
            } catch (_: Throwable) { false }
            downloading.set(false)
            main.post { done(ok) }
        }, "capri-ears-model").start()
    }

    /** A local session fed by Capri's existing capture. Never opens a second microphone. */
    class Stream internal constructor() {
        private val frames = NeuralFrameBuffer(30)
        private val latest = AtomicReference<String?>(null)

        fun offer(samples: ShortArray) {
            // If neural inference cannot keep up, discard its whole hypothesis. Vosk continues.
            frames.offer(samples)
        }

        fun cancel() = frames.cancel()
        fun finish(): String? {
            frames.finish()
            return if (frames.isCancelled()) null else latest.get()
        }

        internal fun run(dir: File) {
            try {
                synchronized(fileLock) {
                    if (frames.isCancelled()) return
                    check(valid(dir)) { "integrity" }
                    val t = Transcriber()
                    try {
                        t.loadFromFiles(dir.absolutePath, JNI.MOONSHINE_MODEL_ARCH_TINY_STREAMING)
                        t.setUpdateInterval(0.5)
                        val lines = linkedMapOf<Long, String>()
                        t.addListener { event ->
                            when (event) {
                                is TranscriptEvent.LineCompleted -> lines[event.line.id] = event.line.text
                                is TranscriptEvent.LineUpdated -> lines[event.line.id] = event.line.text
                            }
                            if (!frames.isCancelled()) latest.set(lines.values.joinToString(" ").trim().takeIf { it.isNotBlank() })
                        }
                        if (frames.isCancelled()) return
                        t.start()
                        while (!frames.isCancelled()) {
                            val samples = frames.poll(200)
                            if (samples == null) {
                                if (frames.shouldStop()) break
                                continue
                            }
                            val floats = FloatArray(samples.size) { samples[it] / 32768f }
                            t.addAudio(floats, 16000)
                        }
                        if (!frames.isCancelled()) t.stop()
                    } finally { t.close() }
                }
            } catch (_: Throwable) {
                cancel()
            } finally {
                working.set(false)
            }
        }
    }

    /** Starts on a local wake candidate or explicit follow-up; inference happens off capture. */
    fun startStream(context: Context, language: String, prefix: ByteArray): Stream? {
        val c = context.applicationContext
        if (language.substringBefore('-') != "es" || !Store(c).configFlag("moonshineEars", false) ||
            !supported(c) || !present(c) || !working.compareAndSet(false, true)) return null
        val stream = Stream()
        // Retain at most two seconds of pre-roll, converting little-endian PCM16 once.
        val start = (prefix.size - 64000).coerceAtLeast(0) and -2
        if (start < prefix.size - 1) {
            val samples = ShortArray((prefix.size - start) / 2) { i ->
                val offset = start + i * 2
                (((prefix[offset + 1].toInt()) shl 8) or (prefix[offset].toInt() and 255)).toShort()
            }
            stream.offer(samples)
        }
        try {
            Thread({ stream.run(active(c)) }, "capri-ears-moonshine").start()
        } catch (_: Throwable) {
            working.set(false)
            stream.cancel()
            return null
        }
        return stream
    }
}
