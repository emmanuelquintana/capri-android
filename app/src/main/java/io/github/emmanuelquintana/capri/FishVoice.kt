package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.Semaphore
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * (1.12.0, Emma: "que utilice una api como cuando vas a elegir una ia pero con fish audio para que hable en tiempo
 * real con cada mensaje suyo") Her voice in the cloud, from Fish Audio, with your own key (it stays on this phone,
 * sealed, and never goes to your account's copy). Her answer is sent sentence by sentence as her AI writes it, and
 * each one is heard as it arrives (about half a second to the first sound). Without internet, or if your key is out
 * of credit, she goes back to her voice on the phone. Same events as her neural voice (CapriNeural), so her page,
 * her chat's meter and her ears treat it the same.
 */
object FishVoice {
    const val ID = "fish"
    private const val API = "https://api.fish.audio/v1/tts"
    private const val RATE = 24_000
    private const val PREFS = "fish"

    /** Capri's own voice on Fish Audio (Emma's), per language; empty until it exists. */
    private val CAPRI = mapOf("es" to "0a56e85c27c6490caf07bf61d2a229f0", "en" to "92028b1fbc0348d09ad2d1f4132638b5",
        "pt" to "ef34c7a806b943a8bca49860c4549b4e", "ja" to "55a74aa0ae2e4f248633a34351c0b192")

    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor(Threads.factory)
    private val generation = AtomicLong(0)
    @Volatile private var track: AudioTrack? = null
    private val active = java.util.concurrent.ConcurrentHashMap.newKeySet<HttpURLConnection>()
    private val fetcher = Executors.newCachedThreadPool(Threads.factory)
    @Volatile private var feedQueue: LinkedBlockingQueue<String>? = null
    @Volatile private var feedTicket = 0L
    private const val END_OF_ANSWER = "\u0000end"
    @Volatile var lastError = ""

    private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /**
     * (1.13.0, Emma: "implementa lo de ElevenLabs") the cloud service behind this voice: Fish Audio (hers, with Capri's own
     * voice) or ElevenLabs (your own key and the ID of a voice from your account). Same events, same wiring: both are "fish".
     */
    const val ELEVEN = "eleven"
    private const val ELEVEN_API = "https://api.elevenlabs.io/v1"
    private const val ELEVEN_MODEL = "eleven_flash_v2_5"
    @Volatile private var providerNow = "fish"
    fun provider(c: Context): String = (if (prefs(c).getString("provider", null) == ELEVEN) ELEVEN else "fish").also { providerNow = it }
    fun setProvider(c: Context, p: String) { prefs(c).edit().putString("provider", if (p == ELEVEN) ELEVEN else "fish").apply(); Account.changed(c); providerNow = if (p == ELEVEN) ELEVEN else "fish"; restUntil = 0L }
    private fun keyName(c: Context) = if (provider(c) == ELEVEN) "elevenKey" else "key"

    fun key(c: Context): String = prefs(c).getString(keyName(c), null)?.let { Store(c).open(it) }.orEmpty()
    fun hasKey(c: Context) = !prefs(c).getString(keyName(c), null).isNullOrEmpty()
    fun on(c: Context) = hasKey(c) && prefs(c).getBoolean("on", true)
    fun setOn(c: Context, on: Boolean) { prefs(c).edit().putBoolean("on", on).apply(); Account.changed(c) }
    /** Your key (and voice) of the service in use; the other service's stay. */
    fun forget(c: Context) {
        val e = provider(c) == ELEVEN
        prefs(c).edit().remove(if (e) "elevenKey" else "key").also { if (e) it.remove("elevenVoice") else it.remove("voice") }.apply()
    }

    /** The voice you pasted (any Fish Audio voice), else hers. */
    /** (1.12.0, Emma) which of Fish's models she speaks with: the free one unless you pick another. */
    const val FREE = "s2.1-pro-free"
    val MODELS = listOf(FREE, "s2.1-pro")
    @Volatile private var modelNow = FREE
    fun model(c: Context): String = (prefs(c).getString("model", null)?.takeIf { it in MODELS } ?: FREE).also { modelNow = it }
    fun setModel(c: Context, m: String) { prefs(c).edit().putString("model", m).apply(); Account.changed(c); modelNow = m }

    private fun voiceName(c: Context) = if (provider(c) == ELEVEN) "elevenVoice" else "voice"
    fun customVoice(c: Context) = prefs(c).getString(voiceName(c), null).orEmpty()
    fun setCustomVoice(c: Context, id: String) { prefs(c).edit().putString(voiceName(c), id.trim()).apply(); Account.changed(c) }
    fun voiceFor(c: Context, lang: String): String =
        customVoice(c).ifEmpty { if (provider(c) == ELEVEN) "" else CAPRI[lang.substringBefore('-')].orEmpty().ifEmpty { CAPRI["en"].orEmpty().ifEmpty { CAPRI["es"].orEmpty() } } }
    fun hasCapri(lang: String) = CAPRI[lang.substringBefore('-')].orEmpty().isNotEmpty()

    /** Ready to answer in [lang] now: a key, a voice, switched on, and internet (and it didn't just fail). */
    fun usable(c: Context, lang: String): Boolean =
        provider(c).isNotEmpty() && model(c).isNotEmpty() && on(c) && voiceFor(c, lang).isNotEmpty() && android.os.SystemClock.elapsedRealtime() >= restUntil && online(c)

    /** After a failure her other voice answers a while: 10 minutes for a key or credit problem, 1 for the network. */
    @Volatile private var restUntil = 0L

    /** Why [usable] is false now, for her log. */
    fun whyNot(c: Context, lang: String): String = when {
        !hasKey(c) -> "no key"
        !on(c) -> "off"
        voiceFor(c, lang).isEmpty() -> "no voice for $lang"
        android.os.SystemClock.elapsedRealtime() < restUntil -> "resting after ${lastError.ifEmpty { "an error" }}"
        !online(c) -> "offline"
        else -> "ok"
    }
    fun rest(why: String) {
        restUntil = android.os.SystemClock.elapsedRealtime() + if (why == "fish:key" || why == "fish:credit") 600_000L else 15_000L // (1.13.7: was 60 s of the phone's voice after one blip)
    }

    private fun online(c: Context): Boolean = runCatching {
        val cm = c.getSystemService(ConnectivityManager::class.java) ?: return true
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }.getOrDefault(true)

    /**
     * Your key checked with a tiny real sentence (Fish has no free "who am I"), then kept sealed. Null when it works,
     * else why ("badkey", "credit", or the error). Network: not on the main thread.
     */
    fun setKey(c: Context, key: String): String? {
        val k = key.trim()
        model(c)
        if (provider(c) == ELEVEN) return setElevenKey(c, k)
        if (k.length < 16) return "badkey"
        val code = runCatching {
            val h = open(k, JSONObject().put("text", "Hola.").put("format", "pcm").put("sample_rate", RATE))
            try { h.responseCode.also { if (it == 200) h.inputStream.use { s -> s.read(ByteArray(256)) } } } finally { h.disconnect() }
        }.getOrElse { Diag.add("W", "voice $ID: key check: $it"); return it.message ?: "offline" }
        if (code != 200) Diag.add("W", "voice $ID: key check HTTP $code")
        return when (code) {
            200 -> {
                val sealed = runCatching { Store(c).seal(k) }.getOrElse { return it.message ?: "Keystore" }
                prefs(c).edit().putString("key", sealed).putBoolean("on", true).apply()
                restUntil = 0L
                Diag.add("I", "voice $ID: key saved")
                null
            }
            401, 403 -> "badkey"
            402 -> "credit"
            else -> "HTTP $code"
        }
    }

    /**
     * (1.17.0, «prueba mi configuración») Your saved key tried again, nothing kept: one word to Fish («Hola.», a few cents at most),
     * ElevenLabs by asking who the key is (free). "none" with no key, "ok", "badkey", "credit", or the error. Network: not on the main thread.
     */
    fun testKey(c: Context): String {
        if (!hasKey(c)) return "none"
        val k = key(c)
        if (k.isEmpty()) return "badkey"
        model(c)
        if (provider(c) == ELEVEN) {
            val (code, body) = runCatching {
                val h = URL("$ELEVEN_API/user").openConnection() as HttpURLConnection
                h.connectTimeout = 10_000; h.readTimeout = 15_000
                h.setRequestProperty("xi-api-key", k)
                h.setRequestProperty("User-Agent", "Capri-Android")
                try { h.responseCode to (if (h.responseCode == 200) "" else h.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()) } finally { h.disconnect() }
            }.getOrElse { return it.message ?: "offline" }
            return if (code == 200 || (code == 401 && body.contains("missing_permissions"))) "ok" else if (code == 401 || code == 403) "badkey" else "HTTP $code"
        }
        val code = runCatching {
            val h = open(k, JSONObject().put("text", "Hola.").put("format", "pcm").put("sample_rate", RATE))
            try { h.responseCode.also { if (it == 200) h.inputStream.use { s -> s.read(ByteArray(256)) } } } finally { h.disconnect() }
        }.getOrElse { return it.message ?: "offline" }
        return when (code) { 200 -> "ok"; 401, 403 -> "badkey"; 402 -> "credit"; else -> "HTTP $code" }
    }

    /** ElevenLabs: the key is checked asking who it is (a key without that permission still counts when it says so). */
    private fun setElevenKey(c: Context, k: String): String? {
        if (k.length < 16) return "badkey"
        val (code, body) = runCatching {
            val h = URL("$ELEVEN_API/user").openConnection() as HttpURLConnection
            h.connectTimeout = 10_000; h.readTimeout = 15_000
            h.setRequestProperty("xi-api-key", k)
            h.setRequestProperty("User-Agent", "Capri-Android")
            try { h.responseCode to (if (h.responseCode == 200) "" else h.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()) } finally { h.disconnect() }
        }.getOrElse { Diag.add("W", "voice $ID: key check: $it"); return it.message ?: "offline" }
        if (code != 200) Diag.add("W", "voice $ID: eleven key check HTTP $code")
        val ok = code == 200 || (code == 401 && body.contains("missing_permissions"))
        if (!ok) return if (code == 401 || code == 403) "badkey" else "HTTP $code"
        val sealed = runCatching { Store(c).seal(k) }.getOrElse { return it.message ?: "Keystore" }
        prefs(c).edit().putString("elevenKey", sealed).putBoolean("on", true).apply()
        restUntil = 0L
        Diag.add("I", "voice $ID: eleven key saved")
        return null
    }

    /** What Fish said with an error ({"message": …, "status": …}), short, for her log. */
    private fun said(h: HttpURLConnection): String = runCatching {
        val t = h.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
        runCatching { JSONObject(t).optString("message") }.getOrNull()?.ifEmpty { null } ?: t.take(160).ifEmpty { "no reason given" }
    }.getOrDefault("no reason given")

    private fun open(key: String, body: JSONObject, eleven: String = ""): HttpURLConnection {
        val h = URL(if (eleven.isNotEmpty()) "$ELEVEN_API/text-to-speech/${java.net.URLEncoder.encode(eleven, "UTF-8")}/stream?output_format=pcm_24000" else API)
            .openConnection() as HttpURLConnection
        h.requestMethod = "POST"
        h.doOutput = true
        h.connectTimeout = 10_000
        h.readTimeout = 20_000
        if (eleven.isNotEmpty()) h.setRequestProperty("xi-api-key", key) else h.setRequestProperty("Authorization", "Bearer $key")
        h.setRequestProperty("Content-Type", "application/json")
        if (eleven.isEmpty()) h.setRequestProperty("model", modelNow)
        h.setRequestProperty("User-Agent", "Capri-Android")
        h.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        return h
    }

    /** More of the answer being said (streaming), as her AI writes it; [last]: that was all. */
    fun feed(text: String, last: Boolean): Boolean {
        val q = feedQueue ?: return false
        if (feedTicket != generation.get()) return false
        if (text.isNotBlank()) q.put(text)
        if (last) q.put(END_OF_ANSWER)
        return true
    }

    fun cancel() {
        generation.incrementAndGet()
        active.forEach { runCatching { it.disconnect() } }
        active.clear()
        stopTrack()
    }

    private fun stopTrack() {
        val t = track
        track = null
        if (t != null) runCatching { t.pause(); t.flush(); t.stop(); t.release() }
    }

    /**
     * Her answer [text] in her cloud voice. Events as CapriNeural's: VOICE_PREPARING, VOICE_READY (first sound
     * on its way), VOICE_STARTED, VOICE_PROGRESS, VOICE_FINISHED; VOICE_UNAVAILABLE (why: "fish:key",
     * "fish:credit", "fish:net") before any sound, so another voice can say it instead.
     * (1.16.0) [tone]: her feeling for this answer (Tone.kt); "" = none. Fish gets its cue in the HTTP body only.
     */
    fun speak(context: Context, id: String, text: String, lang: String, events: CapriNeural.Events, streaming: Boolean = false, tone: String = "") {
        val app = context.applicationContext
        cancel()
        val ticket = generation.get()
        val incoming = LinkedBlockingQueue<String>()
        feedTicket = ticket
        feedQueue = if (streaming) incoming else null
        val emit: (String, JSONObject) -> Unit = { state, extra -> main.post { if (ticket == generation.get() || state == "VOICE_CANCELLED") events.on(state, extra.put("source", ID)) } }
        val live = { ticket == generation.get() }
        worker.execute {
            if (!live()) return@execute
            val key = key(app)
            val voice = voiceFor(app, lang)
            val eleven = provider(app) == ELEVEN
            if (key.isEmpty() || voice.isEmpty()) return@execute emit("VOICE_UNAVAILABLE", JSONObject().put("why", "fish:key"))
            emit("VOICE_PREPARING", JSONObject().put("pct", 0))
            val store = Store(app)
            // (1.16.0) the tone's little speed change on top of your own speed (Tone.speed is 1.0 without one)
            val speed = (store.configNumber("voiceRate", 1.0) * Tone.speed(tone)).coerceIn(0.5, 2.0)
            // (1.16.0) the Fish S2 cue ("[sad] ") goes at the start of each sentence sent; not in the bubble, history or clips
            val cue = if (eleven) "" else Tone.cue(tone)
            val sentences = java.util.concurrent.CopyOnWriteArrayList(CapriNeural.split(text))
            var ended = !streaming
            val more: () -> Boolean = more@{
                var waited = 0
                while (!ended && live()) {
                    val piece = incoming.poll(250, TimeUnit.MILLISECONDS)
                    if (piece == null) { if (++waited > 120) ended = true; continue }
                    waited = 0
                    if (piece == END_OF_ANSWER) { ended = true; break }
                    val added = CapriNeural.split(piece, shortFirst = false).filter { it.isNotBlank() }
                    if (added.isEmpty()) continue
                    sentences += added
                    return@more true
                }
                false
            }
            val minBuffer = AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val t = AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)/* (1.12.0, Emma: "en las grabaciones no se escucha") the assistant usage is left out of screen recordings */
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STREAM)
                .setBufferSizeInBytes(maxOf(minBuffer, RATE)) // (half a second)
                .build()
            t.setVolume(store.configNumber("voiceClipVolume", 1.0).toFloat().coerceIn(0f, 1f))
            AudioRoutes.preferOutput(t)
            if (!live()) { t.release(); return@execute }
            track = t
            var frames = 0L
            var started = false
            // (1.13.0, Emma: "tarda en decir la siguiente frase") the next sentences are asked for while the
            // current one is still sounding: a second thread makes the requests (up to two ahead, on a kept-alive
            // connection) and this one only plays what is ready, so there is no wait between one sentence and the next.
            val ready = LinkedBlockingQueue<Any>()
            val ahead = Semaphore(2)
            val total = AtomicInteger(0)
            val askedAt = android.os.SystemClock.elapsedRealtime()
            fetcher.execute {
                var n = -1
                try {
                    while (live()) {
                        n++
                        if (n > sentences.lastIndex && !more()) break
                        if (!live()) break
                        while (live() && !ahead.tryAcquire(200, TimeUnit.MILLISECONDS)) { /* the player is behind */ }
                        if (!live()) break
                        val sentence = sentences[n]
                        val body = if (eleven) JSONObject().put("text", sentence).put("model_id", ELEVEN_MODEL)
                            .put("voice_settings", JSONObject().put("speed", speed.coerceIn(0.7, 1.2)))
                        else JSONObject().put("text", cue + sentence).put("reference_id", voice).put("format", "pcm")
                            .put("sample_rate", RATE).put("latency", "balanced").put("normalize", true)
                            .put("language", if (lang.startsWith("es")) "es-MX" else lang)
                            .put("prosody", JSONObject().put("speed", speed))
                        val voiceId = if (eleven) voice else ""
                        // (1.12.0, Emma: "¿por qué falló Fish?") Fish says to retry 429 (too many at once on your account)
                        // and 5xx (its servers busy) with a growing wait: twice, 1 s then 2 s, before her other voice
                        // (1.13.7, community: "se corta", "por un momento se le cambió la voz") a dropped connection on ONE sentence
                        // (a timeout, a reset) is tried again twice before the answer is given up; before, it ended the whole answer
                        // and her cloud voice rested, so the next answers came in the phone's voice
                        var attempt = 0
                        // (1.18.2, community: «dice cosas que no están en el texto») audio far longer than this sentence can take
                        // has words of its own in it: asked again once (a few cents at most, about one more second) and the shortest take is the one she says
                        var again = false
                        var longTries = 0
                        var shortest: ByteArray? = null
                        while (true) {
                            try {
                        var h = open(key, body, voiceId)
                            active.add(h)
                            var tries = 0
                            while (live() && tries < 2 && h.responseCode.let { it == 429 || it >= 500 }) {
                                Diag.add("W", "voice $ID: HTTP ${h.responseCode} (${said(h)}), again in ${1 shl tries} s")
                                active.remove(h); h.disconnect()
                                Thread.sleep(1000L shl tries)
                                tries++
                                h = open(key, body, voiceId)
                                active.add(h)
                            }
                            var ok = false
                            try {
                                val code = h.responseCode
                                if (code != 200) {
                                    val why = when (code) { 401, 403 -> "fish:key"; 402 -> "fish:credit"; 429 -> "fish:busy"; in 500..599 -> "fish:down"; else -> "fish:HTTP $code" }
                                    lastError = why
                                    Diag.add("W", "voice $ID: $why (HTTP $code: ${said(h)})")
                                    rest(why)
                                    ready.put(Failed(why, null))
                                    return@execute
                                }
                                // Fish returns raw 24 kHz PCM16. Buffer one sentence so malformed or clipped audio can
                                // be rejected before it is heard, including odd tails.
                                var bytes = h.inputStream.use { VoiceAudioGuard.readPcm16(it, RATE * 2 * 60, live) }
                                ok = bytes != null // (read to its end: the connection goes back to the pool, no new handshake)
                                if (bytes == null) return@execute
                                again = false
                                if (!eleven && VoiceAudioGuard.runsLong(bytes, sentence, speed, RATE)) {
                                    val keep = shortest
                                    if (keep == null || bytes.size < keep.size) shortest = bytes
                                    if (++longTries <= 1) {
                                        Diag.add("W", "voice $ID: sentence ${n + 1} came out too long (${bytes.size / 2 * 1000L / RATE} ms for ${sentence.length} letters), asking again")
                                        again = true
                                    } else bytes = shortest!!
                                }
                                if (!again) {
                                    if (n == 0) Diag.add("I", "voice $ID: first sentence ready in ${android.os.SystemClock.elapsedRealtime() - askedAt} ms (${sentence.length} letters)")
                                    total.set(sentences.size + if (ended) 0 else 1)
                                    ready.put(bytes)
                                }
                            } finally {
                                active.remove(h)
                                if (!ok) h.disconnect()
                            }
                                    if (again) continue
                                    break
                            } catch (e: java.io.IOException) {
                                if (!live() || ++attempt > 2) throw e
                                Diag.add("W", "voice $ID: sentence ${n + 1} again (${e.message ?: e.javaClass.simpleName})")
                                Thread.sleep(600L * attempt)
                            }
                        }
                    }
                    ready.put(Finished)
                } catch (e: Throwable) {
                    if (live()) ready.put(Failed(if (e is IllegalArgumentException) "fish:audio" else "fish:net", e))
                }
            }
            try {
                var played = 0
                while (true) {
                    val item = ready.poll(250, TimeUnit.MILLISECONDS)
                    if (!live()) break
                    if (item == null) continue
                    if (item === Finished) break
                    if (item is Failed) {
                        if (item.error == null) {
                            if (!started) { stopTrack(); return@execute emit("VOICE_UNAVAILABLE", JSONObject().put("why", item.why)) }
                            break
                        }
                        throw item.error
                    }
                    val bytes = item as ByteArray
                    ahead.release()
                    if (!started) {
                        started = true
                        emit("VOICE_READY", JSONObject().put("pct", 0))
                        t.play()
                        watch(t, ticket, emit)
                    }
                    var off = 0
                    while (off < bytes.size && live()) {
                        val w = t.write(bytes, off, bytes.size - off, AudioTrack.WRITE_BLOCKING)
                        check(w > 0 && w % 2 == 0) { "fish:write" }
                        off += w
                    }
                    frames += off / 2
                    played++
                    val size = maxOf(total.get(), played + 1)
                    emit("VOICE_PROGRESS", JSONObject().put("generating", true).put("pct", (played * 100 / size).coerceIn(0, 99)))
                }
                if (!live()) return@execute
                if (!started) { stopTrack(); return@execute emit("VOICE_UNAVAILABLE", JSONObject().put("why", "fish:noaudio")) }
                // the end: a little silence, so the last word isn't clipped
                val pad = ShortArray(RATE * 3 / 10)
                t.write(pad, 0, pad.size, AudioTrack.WRITE_BLOCKING)
                frames += pad.size
                emit("VOICE_PROGRESS", JSONObject().put("generating", false).put("pct", 100))
                done(t, ticket, frames, emit)
            } catch (e: Throwable) {
                if (!live()) return@execute
                val why = if (e is IllegalArgumentException) "fish:audio" else "fish:net"
                lastError = "$why (${e.message ?: e.javaClass.simpleName})"
                Diag.add("W", "voice $ID: $lastError")
                rest(why)
                if (!started) { stopTrack(); emit("VOICE_UNAVAILABLE", JSONObject().put("why", why)) }
                else { stopTrack(); emit("VOICE_ERROR", JSONObject().put("error", lastError)) }
            }
        }
    }

    private class Failed(val why: String, val error: Throwable?)
    private object Finished

    /**
     * (1.13.0) The connection to the voice service opened ahead (as soon as you send her a message), so the first
     * sentence doesn't pay the secure handshake (a few hundred milliseconds). Read to its end, it stays in the pool.
     */
    fun warm(c: Context) {
        val app = c.applicationContext
        if (!on(app) || android.os.SystemClock.elapsedRealtime() < restUntil) return
        val now = android.os.SystemClock.elapsedRealtime()
        if (now - warmedAt < 20_000) return
        warmedAt = now
        val eleven = provider(app) == ELEVEN
        fetcher.execute {
            runCatching {
                val h = URL(if (eleven) "$ELEVEN_API/models" else "https://api.fish.audio/").openConnection() as HttpURLConnection
                h.connectTimeout = 5_000; h.readTimeout = 5_000
                h.setRequestProperty("User-Agent", "Capri-Android")
                try { h.responseCode; (h.errorStream ?: h.inputStream)?.use { s -> val b = ByteArray(2048); while (s.read(b) >= 0) { } } } finally { /* no disconnect: it stays pooled */ }
            }
        }
    }
    @Volatile private var warmedAt = 0L

    private fun watch(t: AudioTrack, ticket: Long, emit: (String, JSONObject) -> Unit) {
        var started = false
        var last = 0L
        val tick = object : Runnable {
            override fun run() {
                if (ticket != generation.get() || track !== t) return
                val pos = runCatching { t.playbackHeadPosition.toLong() and 0xffffffffL }.getOrDefault(0L)
                if (!started && pos > 0) { started = true; emit("VOICE_STARTED", JSONObject()) }
                if (started && pos - last >= RATE / 2) { last = pos; emit("VOICE_PROGRESS", JSONObject().put("ms", pos * 1000 / RATE)) }
                main.postDelayed(this, if (started) 100L else 50L)
            }
        }
        main.post(tick)
    }

    /** All of it written: finished once the speaker played the last frame (or it stopped moving). */
    private fun done(t: AudioTrack, ticket: Long, frames: Long, emit: (String, JSONObject) -> Unit) {
        var lastPos = -1L
        var still = 0
        val tick = object : Runnable {
            override fun run() {
                if (ticket != generation.get() || track !== t) return
                val pos = runCatching { t.playbackHeadPosition.toLong() and 0xffffffffL }.getOrDefault(frames)
                still = if (pos == lastPos) still + 1 else 0
                lastPos = pos
                if (pos >= frames || still > 30) {
                    stopTrack()
                    emit("VOICE_FINISHED", JSONObject().put("ms", pos * 1000 / RATE))
                    return
                }
                main.postDelayed(this, 50)
            }
        }
        main.post(tick)
    }
}
