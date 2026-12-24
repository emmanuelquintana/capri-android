package io.github.emmanuelquintana.capri

import android.content.Context
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Future
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * (1.14.0, Emma: "hazlo ultra preciso") What you said right after her name, written by a Whisper model in the cloud with
 * YOUR key (Groq's is free: whisper-large-v3-turbo; OpenAI's also works). Far more accurate than the small offline model,
 * and it doesn't depend on Android 13 or on the phone's speech app. Off until you turn it on in Ajustes de voz, because
 * the sound of that one request leaves the phone for that service (only after her name, never the passive listening).
 * Any failure, a missing key, a slow answer or a limit reached: nothing is lost, SecondOpinion goes on the way it did.
 */
object CloudEar {
    private const val PREF = "cloudEars"
    // (1.16.8) per provider: until when it rests (after a limit, a refused key or a failure); pick() skips it until then
    private val rests = ConcurrentHashMap<String, Long>()
    @Volatile var lastError = ""
        private set

    // A single worker keeps cancelled requests from multiplying expensive network work.
    private val worker = ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS, LinkedBlockingQueue()) { r ->
        Thread(r, "capri-cloud-ear").apply { isDaemon = true }
    }

    class Request internal constructor() {
        private val cancelled = AtomicBoolean(false)
        private val lock = Any()
        private var future: Future<*>? = null
        private var connection: HttpURLConnection? = null

        internal fun cancelled() = cancelled.get()
        internal fun attach(f: Future<*>) = synchronized(lock) {
            future = f
            if (cancelled()) f.cancel(true)
        }
        internal fun attach(c: HttpURLConnection): Boolean = synchronized(lock) {
            if (cancelled()) false else { connection = c; true }
        }
        internal fun detached(c: HttpURLConnection) = synchronized(lock) {
            if (connection === c) connection = null
        }
        fun cancel() {
            if (!cancelled.compareAndSet(false, true)) return
            val conn = synchronized(lock) {
                future?.cancel(true)
                connection.also { connection = null }
            }
            // disconnect may block in a network implementation: never block the UI thread on it.
            if (conn != null) Thread({ runCatching { conn.disconnect() } }, "capri-cloud-cancel").start()
            worker.purge()
        }
    }

    private class Service(val provider: String, val model: String)
    // (1.16.8) Mistral (voxtral) and Gemini (free key) join; when one is resting, the next one in the list is used
    private val SERVICES = listOf(
        Service("groq", "whisper-large-v3-turbo"),
        Service("openai", "gpt-4o-mini-transcribe"),
        Service("mistral", "voxtral-mini-latest"),
        Service("gemini", "gemini-2.5-flash-lite"),
    )

    fun enabled(context: Context) = Store(context).configFlag(PREF, false)

    private fun pick(context: Context): Pair<Service, String>? {
        val store = Store(context)
        val keys = runCatching { JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys") }.getOrNull() ?: return null
        val now = System.currentTimeMillis()
        for (s in SERVICES) {
            if ((rests[s.provider] ?: 0L) > now) continue // (1.16.8) resting after a limit or a failure
            val sealed = keys.optString(s.provider)
            if (sealed.isEmpty()) continue
            val key = runCatching { store.open(sealed) }.getOrDefault("").split(Regex("[\\s,;]+")).firstOrNull { it.isNotBlank() } ?: continue
            return s to key
        }
        return null
    }

    /**
     * (1.17.0, «resumir notas de voz») A whole voice note someone shared with her ([pcm]: 16 kHz, 16-bit mono, up to five minutes),
     * written by the service of YOUR key that [ready] picks. Only when you turned cloud ears on (the sound of this note then leaves
     * the phone for that service); never otherwise. Returns the text and the service's name, or null (off, no key, no voice, a limit
     * or a failure: the caller goes on another way). Not on the main thread; waits for the answer (up to 90 s).
     */
    fun transcribeNote(context: Context, pcm: ByteArray, tag: String): Pair<String, String>? {
        if (!enabled(context)) return null
        val app = context.applicationContext
        val picked = pick(app) ?: return null
        if (!hasSpeech(pcm)) return null
        val text = runCatching { run(app, pcm, tag, emptyList(), Request(), long = true) }
            .onFailure { lastError = it.message ?: it.javaClass.simpleName; Diag.add("W", "voice note: cloud transcription failed ($lastError)") }
            .getOrNull()
        return text?.takeIf { it.isNotBlank() }?.let { it to picked.first.provider }
    }

    /** On, a key for a service that transcribes, and not resting after a limit. */
    fun ready(context: Context) = enabled(context) && pick(context) != null

    /** Which service she would use now (for the settings screen), or "". */
    fun service(context: Context): String = pick(context)?.first?.provider ?: ""

    /** Writes [pcm] (16 kHz, 16-bit mono) in the cloud; [done] gets the text or null. Not on the main thread. */
    fun transcribe(context: Context, pcm: ByteArray, tag: String, hints: List<String>, done: (String?) -> Unit): Request {
        val request = Request()
        val app = context.applicationContext
        // (1.13.4, community: "alarma alarma alarma…" with nobody talking) no voice in it, nothing goes up: Whisper writes
        // sentences of its own on noise and breathing
        if (!hasSpeech(pcm)) {
            skipped++
            Diag.add("I", "ears: cloud skipped, no voice in the sound ($skipped discarded so far)")
            done(null)
            return request
        }
        val future = worker.submit {
            if (request.cancelled()) return@submit
            val result = runCatching { run(app, pcm, tag, hints, request) }.onFailure {
                if (!request.cancelled()) {
                    lastError = it.message ?: it.javaClass.simpleName
                    Diag.add("W", "ears: cloud transcription failed ($lastError)")
                }
            }.getOrNull()
            if (!request.cancelled()) done(result)
        }
        request.attach(future)
        return request
    }

    private fun run(context: Context, pcm: ByteArray, tag: String, hints: List<String>, request: Request, long: Boolean = false): String? {
        val (service, key) = pick(context) ?: return null
        try {
            return if (service.provider == "gemini") runGemini(key, tag, pcm, hints, request, long)
            else runWhisper(service, key, tag, pcm, hints, request, long)
        } catch (e: Exception) {
            // (1.16.8) any other failure (not a cancel) rests this service 30 s, so a broken one doesn't delay every command
            if (!request.cancelled()) rest(service.provider, 30_000)
            throw e
        }
    }

    /** (1.16.8) Rests [provider] for [ms]: pick() skips it until then. A longer rest already set is kept. */
    private fun rest(provider: String, ms: Long) {
        rests.merge(provider, System.currentTimeMillis() + ms) { a, b -> maxOf(a, b) }
    }

    /** (1.16.8) Rests the provider and throws [why] (the message goes to lastError and Diag). */
    private fun failed(provider: String, ms: Long, why: String): Nothing {
        rest(provider, ms)
        error(why)
    }

    /** Whisper-style multipart request (Groq, OpenAI, Mistral). */
    private fun runWhisper(service: Service, key: String, tag: String, pcm: ByteArray, hints: List<String>, request: Request, long: Boolean = false): String? {
        val base = CapriSettings.KEYED.first { it.id == service.provider }.url
        val boundary = "capri" + System.nanoTime()
        val body = ByteArrayOutputStream()
        fun field(name: String, value: String) {
            body.write("--$boundary\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray())
        }
        // (1.16.8) Mistral's endpoint may reject the extra fields: only model, language and file go to it
        val mistral = service.provider == "mistral"
        field("model", service.model)
        if (!long) field("language", tag.substringBefore('-').lowercase()) // (a shared note may be in any language: the service tells)
        if (!mistral) field("temperature", "0")
        // (1.13.4) Groq says how sure it is that there was no speech in each part: those are dropped (OpenAI's model doesn't)
        val verbose = service.provider == "groq"
        if (!mistral) field("response_format", if (verbose) "verbose_json" else "json")
        // her name and requests as people really say them: Whisper reads this as what came before, and the bench
        // (tools/ci/asr_bench.py) halves its mistakes with it (a bare list of words made it write the list back)
        if (!mistral && !long) field("prompt", prompt(tag)) // (a long voice note is not a command: no «Oye Capri» before it)
        body.write("--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"said.wav\"\r\nContent-Type: audio/wav\r\n\r\n".toByteArray())
        body.write(wav(pcm))
        body.write("\r\n--$boundary--\r\n".toByteArray())
        val conn = (URL("$base/audio/transcriptions").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = if (long) 10_000 else 4_000
            readTimeout = if (long) 90_000 else 6_000
            setRequestProperty("Authorization", "Bearer $key")
            setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            setFixedLengthStreamingMode(body.size())
        }
        if (!request.attach(conn)) { conn.disconnect(); return null }
        try {
            if (request.cancelled()) return null
            conn.outputStream.use { it.write(body.toByteArray()) }
            if (request.cancelled()) return null
            val code = conn.responseCode
            if (code == 429) failed(service.provider, 60_000, "limit reached, resting 60 s")
            if (code == 401 || code == 403) failed(service.provider, 10 * 60_000, "key refused ($code)")
            if (code != 200) failed(service.provider, 30_000, "HTTP $code") // (1.16.8) was check(code == 200): now it rests 30 s
            val answer = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
            val text = (if (verbose) answer.optJSONArray("segments")?.let { keep(it) } else null) ?: answer.optString("text").trim()
            lastError = ""
            return clean(text, hints, tag, pcm.size / 2 * 1000L / 16_000).also { if (it == null && text.isNotBlank()) Diag.add("I", "ears: cloud text discarded (no voice, a loop or her own prompt)") }
        } finally { request.detached(conn); conn.disconnect() }
    }

    /**
     * (1.16.8) Gemini (free key): the sound goes in a generateContent request with an instruction to write only what
     * was said. The answer's text parts are the transcript; NOSPEECH or nothing means no voice.
     */
    private fun runGemini(key: String, tag: String, pcm: ByteArray, hints: List<String>, request: Request, long: Boolean = false): String? {
        val lang = tag.substringBefore('-').lowercase()
        val instruction = if (long) "You are a speech-to-text engine. Transcribe exactly what is said, in the language spoken, with no comments, " +
            "no translation and no answer to what is asked. Use short paragraphs. If there is no clear human speech, answer with exactly NOSPEECH."
        else "You are a speech-to-text engine. Transcribe exactly what the person says, in the language with code $lang, " +
            "with no comments, no quotes, no translation and no answer to what they ask. The audio may start with the name Capri. " +
            "If there is no clear human speech, answer with exactly NOSPEECH."
        val json = JSONObject()
            .put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", instruction))))
            .put("contents", JSONArray().put(JSONObject()
                .put("role", "user")
                .put("parts", JSONArray()
                    .put(JSONObject().put("inline_data", JSONObject()
                        .put("mime_type", "audio/wav")
                        .put("data", Base64.encodeToString(wav(pcm), Base64.NO_WRAP))))
                    .put(JSONObject().put("text", "Transcribe.")))))
            .put("generationConfig", JSONObject().put("temperature", 0).put("maxOutputTokens", if (long) 8000 else 300))
        val bytes = json.toString().toByteArray()
        val conn = (URL("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent")
            .openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = if (long) 10_000 else 4_000
            readTimeout = if (long) 90_000 else 9_000
            setRequestProperty("x-goog-api-key", key)
            setRequestProperty("Content-Type", "application/json")
            setFixedLengthStreamingMode(bytes.size)
        }
        if (!request.attach(conn)) { conn.disconnect(); return null }
        try {
            if (request.cancelled()) return null
            conn.outputStream.use { it.write(bytes) }
            if (request.cancelled()) return null
            val code = conn.responseCode
            if (code == 429) failed("gemini", 60_000, "limit reached, resting 60 s")
            if (code == 401 || code == 403) failed("gemini", 10 * 60_000, "key refused ($code)")
            // (1.16.8) Google answers a wrong key with 400 and "API key not valid": that is a refused key too
            if (code == 400) {
                val err = conn.errorStream?.bufferedReader()?.use { it.readText() } ?: ""
                if (err.contains("API key")) failed("gemini", 10 * 60_000, "key refused (400)")
            }
            if (code != 200) failed("gemini", 30_000, "HTTP $code")
            val answer = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
            val parts = answer.optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content")?.optJSONArray("parts")
            val sb = StringBuilder()
            if (parts != null) for (i in 0 until parts.length()) sb.append(parts.optJSONObject(i)?.optString("text") ?: "")
            val text = sb.toString().trim()
            if (text.isEmpty() || text.contains("NOSPEECH", ignoreCase = true)) return null
            lastError = ""
            return clean(text, hints, tag, pcm.size / 2 * 1000L / 16_000).also { if (it == null) Diag.add("I", "ears: cloud text discarded (no voice, a loop or her own prompt)") }
        } finally { request.detached(conn); conn.disconnect() }
    }

    /** (1.13.4) How many sounds were not sent or not believed (no voice, a loop of one word, her own prompt back). */
    @Volatile var skipped = 0
        private set

    /** Parts of Whisper's answer that really are speech (null when it gave no parts, "" when none is). */
    private fun keep(segments: org.json.JSONArray): String? {
        if (segments.length() == 0) return null
        val out = StringBuilder()
        for (i in 0 until segments.length()) {
            val seg = segments.optJSONObject(i) ?: continue
            val noSpeech = seg.optDouble("no_speech_prob", 0.0)
            val logprob = seg.optDouble("avg_logprob", 0.0)
            val compression = seg.optDouble("compression_ratio", 1.0)
            if (noSpeech > 0.85 || (noSpeech > 0.6 && logprob < -1.0) || logprob < -1.6 || compression > 2.4) continue
            out.append(seg.optString("text").trim()).append(' ')
        }
        return out.toString().trim()
    }

    /**
     * Is there a voice in [pcm] (16 kHz, 16-bit mono)? Frames of 20 ms against the room's own noise: at least 0.4 s of
     * them clearly above it, and some of it all together (not one click).
     */
    fun hasSpeech(pcm: ByteArray): Boolean {
        val frame = 320 // 20 ms
        val n = pcm.size / 2 / frame
        if (n < 20) return false
        val level = DoubleArray(n)
        val bb = java.nio.ByteBuffer.wrap(pcm).order(java.nio.ByteOrder.LITTLE_ENDIAN)
        for (f in 0 until n) {
            var sum = 0.0
            for (i in 0 until frame) sum += kotlin.math.abs(bb.getShort((f * frame + i) * 2).toInt())
            level[f] = sum / frame
        }
        val floor = level.sorted()[n / 5] // the quietest fifth is the room
        val limit = maxOf(floor * 2.0, 80.0) // (1.13.7: quiet voices count too; it was 2.5 and 110)
        var voiced = 0
        var run = 0
        var bestRun = 0
        for (v in level) {
            if (v > limit) { voiced++; run++; if (run > bestRun) bestRun = run } else run = 0
        }
        return voiced >= 20 && bestRun >= 8 // 0.4 s above the noise, 0.16 s in one piece
    }

    /**
     * What "came before", in each language. (1.13.4) Only her name: the old prompt held whole commands ("apaga la linterna",
     * "pon una alarma") and Whisper wrote them back when it heard nothing, so Capri ran orders nobody gave.
     */
    fun prompt(tag: String): String = when (tag.substringBefore('-').lowercase()) {
        "es" -> "Oye Capri."
        "fr" -> "Hé Capri."
        "pt" -> "Ei Capri."
        "de" -> "Hey Capri."
        "it" -> "Ehi Capri."
        "ru" -> "Эй, Капри."
        "vi" -> "Này Capri."
        "ja" -> "ねえ、カプリ。"
        else -> "Hey Capri."
    }

    /**
     * Whisper writes things on near-silence ("Subtitles by…", the prompt itself, one word over and over): those are not
     * what was said. [ms] is how long the sound was (0: unknown).
     */
    fun clean(text: String, hints: List<String>, tag: String = "", ms: Long = 0): String? {
        if (text.isBlank()) return null
        val plain = text.lowercase().replace(Regex("[^\\p{L}\\p{N} ]"), "").trim()
        if (plain.isEmpty()) return null
        if (HALLUCINATION.containsMatchIn(plain)) return null
        val prompt = (hints + prompt(tag)).joinToString(" ").lowercase().replace(Regex("[^\\p{L}\\p{N} ]"), "")
        if (plain.length > 45 && prompt.contains(plain)) return null // it only gave the prompt back
        if (plain == prompt.trim() || plain == prompt(tag).lowercase().replace(Regex("[^\\p{L}\\p{N} ]"), "").trim()) { skipped++; return null }
        val words = plain.split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (looping(words)) { skipped++; return null }
        // far more words than anyone says in that time (about 6 a second at the most)
        if (ms > 0 && words.size > 4 && words.size > ms / 1000.0 * 6 + 3) { skipped++; return null }
        return text
    }

    /** The same word 3 times or more, or the same group of words twice or more, one right after the other. */
    fun looping(words: List<String>): Boolean {
        val n = words.size
        if (n < 2) return false
        for (block in 1..n / 2) {
            if (n % block != 0) continue
            val times = n / block
            if (times < (if (block == 1) 3 else 2)) continue
            val first = words.subList(0, block)
            if ((1 until times).all { t -> words.subList(t * block, (t + 1) * block) == first }) return true
        }
        // mostly one word ("alarma alarma alarma alarma y")
        return n >= 4 && words.groupingBy { it }.eachCount().values.max() * 10 >= n * 7
    }

    private val HALLUCINATION = Regex("subt[ií]tulos|amara\\.org|gracias por ver|thanks for watching|thank you for watching|subtitles by|sous-titr|legendas pela|субтитр|ご視聴ありがとう|danke fürs zuschauen|untertitel|sottotitoli|cảm ơn các bạn đã")

    internal fun wav(pcm: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        fun le(v: Int, n: Int) { for (i in 0 until n) out.write((v shr (8 * i)) and 0xff) }
        out.write("RIFF".toByteArray()); le(36 + pcm.size, 4); out.write("WAVEfmt ".toByteArray()); le(16, 4); le(1, 2); le(1, 2)
        le(16_000, 4); le(32_000, 4); le(2, 2); le(16, 2); out.write("data".toByteArray()); le(pcm.size, 4); out.write(pcm)
        return out.toByteArray()
    }
}
