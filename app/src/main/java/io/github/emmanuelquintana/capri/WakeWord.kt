package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.ConnectivityManager
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream

/**
 * (1.12.0, Emma: "lo del micrófono se activa a cada rato y suena, debe funcionar parecido a «Hey Google» u «Oye
 * Siri», que escuche pasivamente") Her passive ears.
 *
 * Until now she listened with Android's speech recognizer, which only listens a few seconds at a time on most
 * phones: it was switched on and off again all day, with its beep and the mic icon blinking. Now a small speech
 * model runs on the phone itself (Vosk, offline, about 40 MB per language, downloaded once): one steady stream
 * from the microphone, no beeps, nothing leaves the phone, and she only reacts to her name. What you ask her
 * after it goes on as before (Ears.kt). Without the model (not downloaded yet, or a phone it can't run on) her
 * ears work the old way.
 */
class WakeWord(private val context: Context, private val isAwake: () -> Boolean, private val neuralAllowed: () -> Boolean = { true }, private val onHeard: (String) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var running = false
    @Volatile private var gen = 0
    private val recognitionGate = RecognitionGate()
    @Volatile private var neuralCurrent: MoonshineEars.Stream? = null
    @Volatile private var failedAt = 0L
    private var thread: Thread? = null
    @Volatile private var model: org.vosk.Model? = null
    @Volatile private var modelLang = ""
    @Volatile private var speakers: org.vosk.SpeakerModel? = null // (1.12.0) only your voice (VoiceId.kt)
    /** It couldn't run here (its library or its model failed): her ears go the old way. */
    @Volatile var broken = false
        private set

    @Volatile var echoCancellation = false
        private set
    val on get() = running

    /** Listening, in [lang] ("es", "en"…), if its model is here. False: the old way. */
    fun start(lang: String): Boolean {
        if (running) return true
        if (broken || !Models.installed(context, lang)) return false
        // (it just failed, the mic busy elsewhere: the old way for a while, not a restart loop)
        if (System.currentTimeMillis() - failedAt < 30_000) return false
        running = true
        val before = thread
        val mine = ++gen
        thread = Thread({
            runCatching { before?.join(1500) } // (the one before let go of the mic first)
            if (mine == gen) loop(lang, mine)
        }, "capri-wake").apply { start() }
        return true
    }

    fun stop() {
        running = false
        recognitionGate.cancel()
        pauseNeural()
        second?.cancel()
    }

    /** Avoid analyzing Capri's own voice; native work already in flight may finish before it exits. */
    fun pauseNeural() { neuralCurrent?.cancel() }

    /** Its thread is gone: the mic is free for the phone's recognizer (else "error 5", the mic still held). */
    fun idle() = thread?.isAlive != true

    /** (1.12.0, Emma: "no quiero quejas de nuevo sobre el micrófono") someone else needs the mic: a call, a voice
     *  note, another app recording. Below Android 10 two apps can't record at once (theirs would fail), so hers lets go. */
    fun othersNeedMic(): Boolean {
        val audio = context.getSystemService(android.media.AudioManager::class.java) ?: return false
        if (audio.mode != android.media.AudioManager.MODE_NORMAL || MicGuard.busy(context)) return true
        if (android.os.Build.VERSION.SDK_INT < 29) {
            val mine = if (thread?.isAlive == true) 1 else 0
            return runCatching { audio.activeRecordingConfigurations.size > mine }.getOrDefault(false)
        }
        return false
    }

    /** Its model out of memory (her ears off for a while, the screen off). */
    fun release() {
        stop()
        val t = thread
        Thread {
            runCatching { t?.join(3000) }
            synchronized(this) {
                if (running) return@Thread // (listening again meanwhile: it stays)
                val m = model
                model = null
                modelLang = ""
                runCatching { m?.close() }
                runCatching { speakers?.close() }
                speakers = null
            }
        }.start()
    }

    @SuppressLint("MissingPermission")
    /** (1.14.0) the phone's own recognizer, for a second, better writing of what was heard (see SecondOpinion). */
    @Volatile var second: SecondOpinion? = null
    @Volatile var onAlts: ((List<String>) -> Unit)? = null

    private fun loop(lang: String, mine: Int) {
        var rec: org.vosk.Recognizer? = null
        var spot: org.vosk.Recognizer? = null
        var mic: AudioRecord? = null
        var captureThread: Thread? = null
        var neural: MoonshineEars.Stream? = null
        var echo: android.media.audiofx.AcousticEchoCanceler? = null
        var noise: android.media.audiofx.NoiseSuppressor? = null
        var gain: android.media.audiofx.AutomaticGainControl? = null
        try {
            VoiceId.migrate(context)
            rec = synchronized(this) {
                if (model == null || modelLang != lang) {
                    runCatching { model?.close() }
                    runCatching { org.vosk.LibVosk.setLogLevel(org.vosk.LogLevel.WARNINGS) }
                    model = org.vosk.Model(Models.dir(context, lang).absolutePath)
                    modelLang = lang
                }
                // (1.12.0) a second listener that only knows her name: the small Spanish model often writes
                // "Oye Capri" as "oye pri", "y" or "boyacá" (tools/ci/wake_test.py: 4 of 12), the one that only
                // knows her name hears it 12 of 12. The request itself still comes from the first one.
                spot = SPOT[lang]?.let { g ->
                    runCatching { org.vosk.Recognizer(model, RATE.toFloat(), g).also { it.setWords(true) } }
                        .onFailure { Diag.add("W", "ears: name listener off (${it.message ?: it.javaClass.simpleName})") }.getOrNull()
                }
                org.vosk.Recognizer(model, RATE.toFloat()).also { r ->
                    r.setWords(true)
                    // (1.12.0) only your voice: each result also brings a voiceprint of who said it
                    if (VoiceId.enabled(context) && Models.installed(context, VoiceId.MODEL)) runCatching {
                        if (speakers == null) speakers = org.vosk.SpeakerModel(Models.dir(context, VoiceId.MODEL).absolutePath)
                        r.setSpeakerModel(speakers)
                    }.onFailure { Diag.add("W", "ears: voiceprints off (${it.message ?: it.javaClass.simpleName})") }
                }
            }
            val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            // (1.13.0) in a conversation the "communication" source: the phone treats it as a call, with its own echo
            // and noise cleaning tuned for hearing you while her voice plays.
            // (1.13.4, community: "con Capri activa no se oyen otras apps ni los stickers de WhatsApp") ONLY then. It used to
            // switch to it whenever any app played sound, and on many phones a communication capture lowers or mutes what
            // other apps play. Other apps' sound is handled by her name + your voiceprint, not by changing the audio mode.
            val cleaning = Ears.conversation
            mic = AudioRecord(if (cleaning) MediaRecorder.AudioSource.VOICE_COMMUNICATION else MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, maxOf(min, RATE / 5 * 2) * 2)
            check(mic.state == AudioRecord.STATE_INITIALIZED) { "mic" }
            AudioRoutes.preferHeadset(context, mic)
            // Optional system echo cancellation for a user-started conversation. A device may
            // advertise an effect but provide poor cancellation, so it is never treated as proof.
            if (cleaning && android.media.audiofx.AcousticEchoCanceler.isAvailable()) {
                echo = runCatching { android.media.audiofx.AcousticEchoCanceler.create(mic.audioSessionId) }.getOrNull()
                echoCancellation = runCatching { echo?.enabled = true; echo?.enabled == true }.getOrDefault(false)
            }
            if (cleaning && android.media.audiofx.NoiseSuppressor.isAvailable()) {
                noise = runCatching { android.media.audiofx.NoiseSuppressor.create(mic.audioSessionId)?.also { it.enabled = true } }.getOrNull()
            }
            // (1.14.0) quiet voices from across the table: the phone's automatic gain brings them up before they are heard
            if (android.media.audiofx.AutomaticGainControl.isAvailable()) runCatching { gain = android.media.audiofx.AutomaticGainControl.create(mic.audioSessionId)?.also { it.enabled = true } }
            mic.startRecording()
            othersPlaying = context.getSystemService(android.media.AudioManager::class.java)?.isMusicActive == true
            val directBuf = ShortArray(RATE / 10) // 100 ms
            // The experimental path has one reader and a bounded handoff. Vosk must not
            // make AudioRecord wait while it decodes; an overloaded decoder drops old frames.
            val queue = if (Store(context).configFlag("moonshineEars", false) && MoonshineEars.supported(context)) AudioFrameQueue(8) {
                // Atomic invalidation is immediate; closing the old recognizer/network runs on main.
                recognitionGate.cancel()
                second?.cancelDeferred()
            } else null
            val captureError = java.util.concurrent.atomic.AtomicInteger()
            if (queue != null) {
                val source = requireNotNull(mic)
                captureThread = Thread({
                    try {
                        while (running && mine == gen) {
                            val samples = ShortArray(RATE / 10)
                            val n = source.read(samples, 0, samples.size)
                            if (n < 0) { captureError.set(n); break }
                            if (n > 0) queue.offer(if (n == samples.size) samples else samples.copyOf(n))
                        }
                    } catch (_: Throwable) { captureError.set(-1) }
                }, "capri-ears-capture").apply { start() }
            }
            val endPause = when (Store(context).configString("voicePace")) {
                "slow" -> 24
                "fast" -> 13
                else -> 18
            }
            // (1.14.0, Emma: "los comandos tardan") a request that already has her name and three words or more is complete enough
            // that the end is called sooner than for a name alone or a half sentence (the phone's/cloud's second pass fixes the words)
            // (1.13.4, community: "se come media frase") not so quick any more: somebody thinking in the middle of a request
            // (1.2 s of quiet) must not lose the rest of it
            val quickPause = when (Store(context).configString("voicePace")) { "slow" -> 20; "fast" -> 14; else -> 16 }
            val fragments = StringBuilder()
            var start = 0L
            var recognizedName = false
            var reads = 0
            // (1.13.4) whose voice it is is decided ONCE, for the whole utterance, from every part's voiceprint: a part that
            // fails on its own (short, noisy) used to be dropped and the request came out cut in the middle
            val prints = ArrayList<DoubleArray>()
            fun collect(said: JSONObject) {
                val text = withVerb(withName(said, spot), said)
                if (text.isBlank()) return
                said.optJSONArray("spk")?.let { a -> if (a.length() >= 32) prints.add(DoubleArray(a.length()) { a.optDouble(it) }) }
                if (fragments.isNotEmpty()) fragments.append(' ')
                fragments.append(text)
            }
            val utt = java.io.ByteArrayOutputStream()
            var acknowledgedDrops = 0L
            fun addPcm(b: ShortArray, n: Int) {
                if (utt.size() > RATE * 2 * 20) return // (20 s at most)
                val bytes = ByteArray(n * 2)
                java.nio.ByteBuffer.wrap(bytes).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(b, 0, n)
                utt.write(bytes)
            }
            fun deliver() {
                val deliveryDrops = queue?.dropped() ?: 0L
                val stream = neural
                neural = null
                if (neuralCurrent === stream) neuralCurrent = null
                val text = fragments.toString()
                fragments.setLength(0)
                recognizedName = false
                start = 0L
                val pcm = utt.toByteArray()
                utt.reset()
                val voiceprints = ArrayList(prints)
                prints.clear()
                // Capture may overrun while the decoder is processing the current frame.
                // Do not pass a truncated turn to any recognizer or command router.
                if (deliveryDrops != acknowledgedDrops) { stream?.cancel(); recognitionGate.cancel(); second?.cancel(); return }
                fun stillCurrentAudio() = queue == null || queue.dropped() == deliveryDrops
                if (text.isBlank()) { stream?.cancel(); return }
                if (!mine(text, voiceprints, pcm.size / 2 * 1000L / RATE)) { stream?.cancel(); return }
                // Never send ambient speech to a second recognizer: an on-device name or an
                // explicitly active conversation/follow-up must have opened this session first.
                val token = recognitionGate.begin(Ears.namedIn(text), isAwake()) ?: run { stream?.cancel(); return }
                val second = second
                // Stop the previous turn even when the new one consists only of her name.
                second?.cancel()
                // A wake word on its own opens the follow-up immediately; do not wait for another engine.
                if (Ears.onlyName(text)) {
                    stream?.cancel()
                    main.post { if (running && mine == gen && recognitionGate.isCurrent(token) && stillCurrentAudio()) onHeard(text) }
                    return
                }
                // Never wait for neural inference: use a ready hypothesis only if it agrees
                // with the locally validated Vosk transcript. Otherwise keep the old route.
                val neuralText = stream?.finish()
                if (second != null && onAlts != null) main.post {
                    if (running && mine == gen && recognitionGate.isCurrent(token) && stillCurrentAudio()) {
                        // The opt-in neural model uses the same captured audio only after local activation.
                        // Until model-specific intent validation is measured, do not execute a new
                        // command that exists only in its hypothesis; disagreements fall back to Vosk.
                        if (Store(context).configFlag("moonshineEars", false) && NeuralAgreement.fast(text)) {
                            onAlts?.invoke(listOf(text))
                            return@post
                        }
                        if (neuralText != null && NeuralAgreement.same(neuralText, text)) {
                            onAlts?.invoke(listOf(neuralText, text).distinct())
                        } else second.ask(pcm, text) { alts ->
                            if (running && mine == gen && recognitionGate.isCurrent(token) && stillCurrentAudio()) onAlts?.invoke(alts)
                        }
                    }
                } else main.post { if (running && mine == gen && recognitionGate.isCurrent(token) && stillCurrentAudio()) onHeard(text) }
            }
            var silent = 0
            var silencedSaid = false
            // (1.12.0, Emma: "mi cpu estaba al 85") her two listeners only get sound worth hearing: while the room is
            // quiet (under its own noise floor) they rest; the last second before a sound is handed over with it
            var floor = 65.0
            var hush = HANGOVER + 1
            var feeding = false
            val before = ArrayDeque<ShortArray>()
            var lastSequence = 0L
            while (running && mine == gen) {
                val frame = queue?.poll(200)
                if (queue != null && frame == null) {
                    if (captureError.get() != 0) error("mic ${captureError.get()}")
                    continue
                }
                val buf = frame?.samples ?: directBuf
                val n = if (frame != null) buf.size else mic.read(buf, 0, buf.size)
                if (n < 0) error("mic $n")
                if (n == 0) continue
                if (frame != null) {
                    val dropped = queue!!.dropped()
                    if (frame.sequence != lastSequence + 1 || dropped != acknowledgedDrops) {
                        // A discontinuous utterance must never become an invented command.
                        recognitionGate.cancel()
                        second?.cancel()
                        neural?.cancel()
                        if (neuralCurrent === neural) neuralCurrent = null
                        neural = null
                        rec.reset()
                        spot?.reset()
                        fragments.setLength(0)
                        prints.clear()
                        utt.reset()
                        before.clear()
                        start = 0L
                        recognizedName = false
                        feeding = false
                        hush = HANGOVER + 1
                        nameAt = null
                        verbAt = null
                    }
                    acknowledgedDrops = dropped
                    lastSequence = frame.sequence
                }
                // every 2 s: a call or another app recording, and she lets go of the mic (back when it's free)
                // (1.13.4, calls and Android Auto) looked at every 300 ms (was 2 s), and a call that starts also stops her at once (Ears.kt)
                if (++reads % 20 == 0) othersPlaying = context.getSystemService(android.media.AudioManager::class.java)?.isMusicActive == true
                if (reads % 3 == 0 && othersNeedMic()) {
                    Diag.add("I", "ears: the mic is needed elsewhere (a call or another app), passive ears pause")
                    if (mine == gen) { running = false; main.post { onHeard("") } }
                    break
                }
                // (only zeros for 8 s: Android gives her silence, another app has the mic or her service may not use it now)
                var loud = false
                for (i in 0 until n) if (buf[i].toInt() != 0) { loud = true; break }
                if (loud && silent >= 80 && Ears.status == "silenced") Ears.status = "listening"
                silent = if (loud) 0 else silent + 1
                if (silent == 80 && !silencedSaid) {
                    silencedSaid = true
                    Diag.add("W", "ears: the mic gives only silence (another app has it, or open the app once so Android lets her service use it)")
                    Ears.status = "silenced"
                }
                var sum = 0
                for (i in 0 until n) sum += kotlin.math.abs(buf[i].toInt())
                val level = sum.toDouble() / n
                val sound = level > maxOf(floor * 1.8, 70.0)
                floor += (level - floor) * if (sound) 0.001 else 0.04
                hush = if (sound) 0 else hush + 1
                val now = android.os.SystemClock.elapsedRealtime()
                val complete = fragments.isNotEmpty() && Ears.namedIn(fragments.toString()) && fragments.trim().split(Regex("\\s+")).size >= 4
                if (hush > (if (complete) quickPause else endPause) || (start > 0 && now - start > 18_000)) {
                    if (feeding) collect(JSONObject(rec.finalResult))
                    feeding = false
                    deliver()
                    before.addLast(buf.copyOf(n))
                    if (before.size > 10) before.removeFirst()
                    continue
                }
                if (!feeding && hush > HANGOVER) {
                    before.addLast(buf.copyOf(n))
                    if (before.size > 10) before.removeFirst()
                    continue
                }
                if (start == 0L) start = now
                while (before.isNotEmpty()) {
                    val b = before.removeFirst()
                    addPcm(b, b.size)
                    spot?.let { sp -> if (sp.acceptWaveForm(b, b.size)) spotted(JSONObject(sp.result)) }
                    rec.acceptWaveForm(b, b.size)
                }
                feeding = true
                addPcm(buf, n)
                var spotText = ""
                spot?.let { sp ->
                    if (sp.acceptWaveForm(buf, n)) {
                        val result = JSONObject(sp.result)
                        spotted(result)
                        spotText = result.optString("text")
                    } else spotText = JSONObject(sp.partialResult).optString("partial")
                }
                val completed = rec.acceptWaveForm(buf, n)
                val partialText = if (completed) "" else JSONObject(rec.partialResult).optString("partial")
                // Keep the utterance together when either local listener saw a partial name.
                recognizedName = recognizedName || Ears.namedIn(spotText) || Ears.namedIn(partialText)
                if (!neuralAllowed()) {
                    neural?.cancel()
                    if (neuralCurrent === neural) neuralCurrent = null
                    neural = null
                }
                val activeNeural = neural
                if (activeNeural != null) activeNeural.offer(buf.copyOf(n))
                else if (queue != null && (isAwake() || Ears.namedIn(spotText) || Ears.namedIn(partialText))) {
                    // Prefix includes this frame: later frames are offered once, in order.
                    if (running && mine == gen && neuralAllowed()) {
                        neural = MoonshineEars.startStream(context, lang, utt.toByteArray())
                        neuralCurrent = neural
                        if (!running || mine != gen || !neuralAllowed()) { neural?.cancel(); neuralCurrent = null; neural = null }
                    }
                }
                if (completed) {
                    collect(JSONObject(rec.result))
                    // Keep a command together across short decoder segments, including a pause after «Capri».
                    recognizedName = recognizedName || Ears.namedIn(fragments.toString())
                    if (!recognizedName && !isAwake()) deliver()
                }
            }
        } catch (t: Throwable) {
            Diag.add("W", "ears: passive listening failed (${t.message ?: t.javaClass.simpleName}), the old way")
            failedAt = System.currentTimeMillis()
            broken = t is UnsatisfiedLinkError || t is NoClassDefFoundError || t.message?.contains("model", true) == true
            if (mine == gen) {
                running = false
                main.post { onHeard("") }
            } // (her ears go on the old way)
        } finally {
            neural?.cancel()
            if (neuralCurrent === neural) neuralCurrent = null
            echoCancellation = false
            runCatching { echo?.release() }
            runCatching { noise?.release() }
            runCatching { gain?.release() }
            runCatching { mic?.stop() }
            runCatching { captureThread?.join(1000) }
            runCatching { mic?.release() }
            runCatching { rec?.close() }
            runCatching { spot?.close() }
            nameAt = null
        }
    }

    /** When the name listener last heard her name: its start and end in the sound (s), and when. */
    @Volatile private var nameAt: Triple<Double, Double, Long>? = null

    /** The last command verb the name listener heard, with its time in the sound (start, end) and when. */
    @Volatile private var verbAt: Triple<String, Pair<Double, Double>, Long>? = null

    private fun spotted(res: JSONObject) {
        val words = res.optJSONArray("result") ?: return
        for (i in 0 until words.length()) {
            val w = words.optJSONObject(i) ?: continue
            val word = w.optString("word")
            // only the first verb after her name counts (a second one is just as likely a stray)
            if (Ears.namedIn(word)) verbAt = null
            else if (verbAt == null && VERBS.values.any { word in it } && w.optDouble("conf", 0.0) >= SPOT_CONF)
                verbAt = Triple(word, w.optDouble("start") to w.optDouble("end"), System.currentTimeMillis())
            if (Ears.namedIn(w.optString("word")) && w.optDouble("conf", 0.0) >= (if (othersPlaying) SPOT_NAME_CONF_LOUD else SPOT_NAME_CONF))
                nameAt = Triple(w.optDouble("start"), w.optDouble("end"), System.currentTimeMillis())
        }
    }

    /**
     * What was said, with her name in it when the name listener heard it and the first one wrote something else
     * there ("oye pri qué hora es" → "Capri, qué hora es"): the words said over her name, and a "hey" before it, go.
     */
    private fun withName(said: JSONObject, spot: org.vosk.Recognizer?): String {
        val text = said.optString("text").trim()
        if (text.isEmpty() || spot == null || Ears.namedIn(text)) return text.also { nameAt = null }
        runCatching { spotted(JSONObject(spot.finalResult)) } // her name at the very end of what was said
        val at = nameAt?.takeIf { System.currentTimeMillis() - it.third < 15_000 } ?: return text
        nameAt = null
        val words = said.optJSONArray("result")
        val rest = if (words == null || words.length() == 0) text else buildList {
            for (i in 0 until words.length()) {
                val w = words.optJSONObject(i) ?: continue
                val mid = (w.optDouble("start") + w.optDouble("end")) / 2
                // over her name, or a short word just before it ("oye", "hey", "y")
                if (mid >= at.first - 0.15 && mid <= at.second + 0.15) continue
                if (w.optDouble("end") <= at.first + 0.15 && at.first - w.optDouble("end") < 0.6 && w.optString("word").length <= 4) continue
                add(w.optString("word"))
            }
        }.joinToString(" ")
        Diag.add("I", "ears: name heard by the name listener")
        return if (rest.isBlank()) "Capri" else "Capri, $rest"
    }

    /**
     * (1.14.0) The first thing said after her name, when the name listener heard a command verb right there and the big
     * model wrote something else over it ("Capri, maja el volumen" with "baja" heard): the words over the verb's moment
     * become the verb. Only within a second of her name, so a verb in the middle of a sentence changes nothing.
     */
    private fun withVerb(text: String, said: JSONObject): String {
        val v = verbAt?.takeIf { System.currentTimeMillis() - it.third < 15_000 } ?: return text
        val words = said.optJSONArray("result") ?: return text
        if (!Ears.namedIn(text)) return text
        var nameIdx = -1
        for (i in 0 until words.length()) if (Ears.namedIn(words.optJSONObject(i)?.optString("word").orEmpty())) { nameIdx = i; break }
        val next = words.optJSONObject(nameIdx + 1) ?: return text
        if (nameIdx < 0) return text
        val (verb, span) = v.first to v.second
        // the word right after her name, in the very moment of the verb
        val mid = (next.optDouble("start") + next.optDouble("end")) / 2
        if (next.optString("word") == verb || mid < span.first - 0.15 || mid > span.second + 0.15) return text
        verbAt = null
        val out = (0 until words.length()).mapNotNull { i -> words.optJSONObject(i)?.optString("word")?.let { if (i == nameIdx + 1) verb else it } }
        Diag.add("I", "ears: command verb corrected by the name listener")
        return out.joinToString(" ")
    }

    /** Check the enrolled speaker for named commands and every continuous-conversation turn. */
    private fun mine(text: String, prints: List<DoubleArray>, ms: Long): Boolean {
        // (1.13.8) while you teach her your voice, whatever you say counts (any sentence, her name isn't needed)
        if (!Ears.namedIn(text) && !Ears.conversation && !VoiceId.enrolling(context)) return true
        val mean = prints.takeIf { it.isNotEmpty() }?.let { all -> DoubleArray(all[0].size) { i -> all.filter { it.size == all[0].size }.map { it[i] }.average() } }
        return VoiceId.accept(context, mean?.let { m -> org.json.JSONArray().also { a -> m.forEach { a.put(it) } } }, ms, othersPlaying)
    }

    /** Another app is playing sound (a video, a song): her name must then be heard with more confidence. */
    @Volatile private var othersPlaying = false

    /** The small speech models, one per language, from Vosk's own site (Apache 2.0). */
    object Models {
        private const val BASE = "https://alphacephei.com/vosk/models"
        val NAMES = mapOf(
            "es" to "vosk-model-small-es-0.42",
            "en" to "vosk-model-small-en-us-0.15",
            "fr" to "vosk-model-small-fr-0.22",
            "pt" to "vosk-model-small-pt-0.3",
            "ru" to "vosk-model-small-ru-0.22",
            "de" to "vosk-model-small-de-0.15",
            "it" to "vosk-model-small-it-0.22",
            "vi" to "vosk-model-small-vn-0.4",
            "ja" to "vosk-model-small-ja-0.22",
            VoiceId.MODEL to "vosk-model-spk-0.4", // (1.12.0) voiceprints, for "only my voice"
        )

        // SHA-256 of the official Alpha Cephei archives for these exact versions.
        private val SHA256 = mapOf(
            "vosk-model-small-de-0.15" to "b7e53c90b1f0a38456f4cd62b366ecd58803cd97cd42b06438e2c131713d5e43",
            "vosk-model-small-en-us-0.15" to "30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498",
            "vosk-model-small-es-0.42" to "09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f",
            "vosk-model-small-fr-0.22" to "cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad",
            "vosk-model-small-it-0.22" to "9ec65e75861d1c6c2e457cccd932705340dcdf233f5b239f00733b4de0bf3267",
            "vosk-model-small-ja-0.22" to "efa092d280153a77615e9e0c7d7283e93e600de3d19d3bec686c57ef19d52eac",
            "vosk-model-small-pt-0.3" to "6e1ce909032e1afa7a88e68a3d628ecafff302bdf195befab308826c395e93b7",
            "vosk-model-small-ru-0.22" to "961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4",
            "vosk-model-small-vn-0.4" to "efe5c8494212110471a79befc48c79da679e5b1fc52a4ffb500222ff86d622e5",
            "vosk-model-spk-0.4" to "a74d8f51144484813e16af689bb0f916b7a111e2347f467c4933c1166097b5a7",
        )

        fun dir(context: Context, lang: String) = File(context.filesDir, "ears/$lang")
        fun installed(context: Context, lang: String) =
            SHA256[NAMES[lang]]?.let { File(dir(context, lang), ".ok").readTextOrNull()?.trim() == it } == true

        @Volatile var busy = ""      // the language being downloaded
            private set
        @Volatile var progress = -1  // its percentage
            private set
        @Volatile var lastError = ""
            private set

        /** Downloaded now if it isn't here, on Wi-Fi (or any network when [anyNetwork], you asked). */
        @Synchronized
        fun fetch(context: Context, lang: String, anyNetwork: Boolean = false, done: (String?) -> Unit = {}) {
            val app = context.applicationContext
            val name = NAMES[lang] ?: return done("lang")
            val sha256 = SHA256.getValue(name)
            if (installed(app, lang)) return done(null)
            if (busy.isNotEmpty()) return done("busy")
            val cm = app.getSystemService(ConnectivityManager::class.java)
            if (!anyNetwork && (cm == null || cm.isActiveNetworkMetered)) return done("metered")
            busy = lang
            progress = 0
            Thread({
                val dir = dir(app, lang)
                val tmp = File(app.filesDir, "ears/.$lang.part").apply { deleteRecursively() }
                val why = runCatching {
                    tmp.mkdirs()
                    val conn = (URL("$BASE/$name.zip").openConnection() as HttpURLConnection).apply {
                        connectTimeout = 15_000
                        readTimeout = 30_000
                        instanceFollowRedirects = true
                    }
                    val archive = File(tmp, "archive.zip")
                    try {
                        check(conn.responseCode == 200) { "HTTP ${conn.responseCode}" }
                        val limit = 100_000_000L
                        val total = conn.contentLengthLong.takeIf { it > 0 } ?: 50_000_000L
                        check(total <= limit) { "model size" }
                        conn.inputStream.use { input ->
                            archive.outputStream().use { out ->
                                val buf = ByteArray(64 * 1024)
                                var read = 0L
                                while (true) {
                                    val count = input.read(buf)
                                    if (count < 0) break
                                    read += count
                                    check(read <= limit) { "model size" }
                                    out.write(buf, 0, count)
                                    progress = (read * 100 / total).toInt().coerceIn(0, 99)
                                }
                            }
                        }
                    } finally { conn.disconnect() }
                    check(Updater.sha256(archive) == sha256) { "model SHA-256 mismatch" }
                    ZipInputStream(archive.inputStream().buffered()).use { zip ->
                        val root = tmp.canonicalPath + File.separator
                        while (true) {
                            val e = zip.nextEntry ?: break
                            // its first folder (the model's name) dropped; nothing outside the folder
                            val rel = e.name.substringAfter('/', "")
                            if (rel.isEmpty()) continue
                            val out = File(tmp, rel)
                            check(out.canonicalPath.startsWith(root)) { "zip" }
                            if (e.isDirectory) out.mkdirs() else { out.parentFile?.mkdirs(); out.outputStream().use { zip.copyTo(it) } }
                        }
                    }
                    check(File(tmp, "am").isDirectory || File(tmp, "am/final.mdl").isFile || File(tmp, "conf").isDirectory || File(tmp, "mfcc.conf").isFile) { "model" }
                    check(archive.delete()) { "archive cleanup" }
                    File(tmp, ".ok").writeText(sha256)
                    dir.deleteRecursively()
                    dir.parentFile?.mkdirs()
                    check(tmp.renameTo(dir)) { "rename" }
                    Diag.add("I", "ears: passive listening ready in $lang")
                }.exceptionOrNull()?.let { it.message ?: it.javaClass.simpleName }
                if (why != null) {
                    tmp.deleteRecursively()
                    Diag.add("W", "ears: passive model ($lang) not downloaded: $why")
                }
                lastError = why ?: ""
                busy = ""
                progress = -1
                Handler(Looper.getMainLooper()).post { done(why) }
            }, "capri-ears-model").start()
        }

        fun bytes(context: Context): Long = File(context.filesDir, "ears").walkTopDown().filter { it.isFile }.sumOf { it.length() }

        private fun File.readTextOrNull() = runCatching { readText() }.getOrNull()
    }

    companion object {
        private const val SPOT_CONF = 0.9
        // Medido con ruido: a 0.9 el nombre se oye 4/12; a 0.8, 7/12 (con música 12/12 en ambos)
        private const val SPOT_NAME_CONF = 0.8
        // (1.13.4) with a video or a song playing, a voice in it that sounds like her name must be sure of it
        private const val SPOT_NAME_CONF_LOUD = 0.93
        private const val HANGOVER = 12 // reads (1.2 s) of quiet after a sound still heard: her endpoint needs them
        // (1.14.0) her command verbs join her name in the name listener's grammar (tools/ci/wake_test.py: her name stays 12 of 12 and the
        // verbs are heard 4 of 4). A verb in a sentence without a command can also show up, so one only counts right after her name.
        private val VERBS = mapOf(
            "es" to listOf("abre", "reproduce", "pon", "ponme", "llama", "apaga", "enciende", "prende", "busca", "pausa", "sube", "baja"),
            "en" to listOf("open", "play", "call", "turn", "pause", "search"),
        )
        private fun verbs(lang: String) = VERBS[lang].orEmpty().joinToString(", ") { "\"$it\"" }
        // the name listener's words: only those its model knows (vi and ja have no "capri", they keep the first way)
        private val SPOT = mapOf(
            "es" to "[\"oye capri\", \"hey capri\", \"capri\", ${verbs("es")}, \"[unk]\"]",
            "en" to "[\"hey capri\", \"capri\", ${verbs("en")}, \"[unk]\"]",
            "fr" to "[\"capri\", \"[unk]\"]",
            "pt" to "[\"capri\", \"[unk]\"]",
            "de" to "[\"capri\", \"[unk]\"]",
            "it" to "[\"capri\", \"[unk]\"]",
            "ru" to "[\"капри\", \"[unk]\"]",
        )
        private const val RATE = 16_000

    }
}
