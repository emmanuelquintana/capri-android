package io.github.emmanuelquintana.capri.ears2

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.Context
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import io.github.emmanuelquintana.capri.AudioRoutes
import io.github.emmanuelquintana.capri.MicBoost
import io.github.emmanuelquintana.capri.CapriService
import io.github.emmanuelquintana.capri.Diag
import io.github.emmanuelquintana.capri.Ears
import io.github.emmanuelquintana.capri.MicGuard
import io.github.emmanuelquintana.capri.RecognitionGate
import io.github.emmanuelquintana.capri.SecondOpinion
import io.github.emmanuelquintana.capri.Store
import io.github.emmanuelquintana.capri.VoiceId
import io.github.emmanuelquintana.capri.WakeWord
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit

/**
 * Oído pasivo v2: captura continua del micrófono, VAD (Silero), palabra clave ("oye capri") con un
 * keyword spotter, y reconocimiento de la petición completa con Parakeet (o Vosk si Parakeet no está).
 *
 * Tres hilos: la captura solo lee el micrófono y deja los fotogramas en una cola (nunca espera a la
 * inferencia); el cerebro toma fotogramas, decide cuándo empieza y acaba una petición; y los motores
 * transcriben en su propio pool ([SessionManager]). La segunda opinión del servidor requiere autorización aparte.
 *
 * Si no está lista (paquetes de modelos sin bajar, otro idioma, voz personal activa, o un fallo), [start]
 * devuelve false y Ears sigue con el oído v1 (WakeWord).
 */
class WakeWordV2(
    private val context: Context,
    private val isAwake: () -> Boolean,
    private val onHeard: (String) -> Unit,
) : PassiveEars {

    private val main = Handler(Looper.getMainLooper())
    @Volatile private var running = false
    @Volatile private var gen = 0
    private val recognitionGate = RecognitionGate()
    @Volatile private var failedAt = 0L
    @Volatile private var lastKickAt = 0L
    @Volatile private var voiceKickAt = 0L
    @Volatile private var capThread: Thread? = null
    @Volatile private var brainThread: Thread? = null
    /** Sesiones de la pasada en curso, para cancelarlas desde [stop] sin esperar al hilo. */
    @Volatile private var sessions: Requests? = null
    /** El hilo que suelta los motores tras [release]: la pasada siguiente espera a que acabe antes de usarlos. */
    @Volatile private var releaser: Thread? = null

    /** Se rompió una librería nativa aquí: este oído ya no se intenta más. */
    @Volatile override var broken = false
        private set

    @Volatile override var echoCancellation = false
        private set

    override val on: Boolean get() = running

    @Volatile override var second: SecondOpinion? = null
    @Volatile override var onAlts: ((List<String>) -> Unit)? = null

    /** Escuchando, en [lang], si los paquetes están listos. False: lo hace el oído v1. */
    override fun start(lang: String): Boolean {
        // (1.14) el oído neuronal es opcional: sin activarlo en Ajustes, el v1 escucha (sin descargar nada)
        if (!Ears2.wanted(context)) return false
        if (running) return true
        if (!Ears2.langSupported(lang) || broken) return false
        // (acaba de fallar, el micrófono ocupado en otro lado: el v1 un rato, sin bucle de reinicios)
        if (System.currentTimeMillis() - failedAt < FAILED_BACKOFF_MS) return false
        // la voz personal (VoiceId) necesita sus dos paquetes (español y huella de voz): sin ellos, el v1 toma el relevo
        if (VoiceId.enabled(context) && !Voiceprint(context).isReady()) {
            kickVoiceModels()
            return false
        }
        if (!Ears2.ready(context, lang)) {
            kickPacks(lang)
            return false
        }
        running = true
        val beforeCap = capThread
        val beforeBrain = brainThread
        val beforeRelease = releaser
        val mine = ++gen
        val frames = ArrayBlockingQueue<AudioFrame>(QUEUE_FRAMES)
        val buffer = CircularAudioBuffer(RATE * BUFFER_SECONDS)
        capThread = Thread({
            runCatching { beforeCap?.join(1500) } // (the one before let go of the mic first)
            if (mine == gen) captureLoop(mine, frames, buffer)
        }, "capri-ears2-cap").apply { start() }
        brainThread = Thread({
            runCatching { beforeBrain?.join(1500) }
            runCatching { beforeRelease?.join(4000) } // (un release en curso suelta los motores: que acabe antes)
            if (mine == gen) brainLoop(mine, frames, buffer, lang)
        }, "capri-ears2-brain").apply { start() }
        // (los motores tardan en cargarse: se calientan ya, en paralelo a que el oído empiece a oír)
        EngineCache.warm(context)
        return true
    }

    override fun stop() {
        running = false
        recognitionGate.cancel()
        second?.cancel()
        sessions?.cancel()
    }

    /** Sus hilos terminaron: el micrófono está libre para el reconocedor del teléfono. */
    override fun idle(): Boolean = capThread?.isAlive != true && brainThread?.isAlive != true

    /** Alguien más necesita el micrófono (llamada, nota de voz, otra app grabando). Igual que en v1. */
    override fun othersNeedMic(): Boolean {
        val audio = context.getSystemService(AudioManager::class.java) ?: return false
        if (audio.mode != AudioManager.MODE_NORMAL || MicGuard.busy(context)) return true
        if (Build.VERSION.SDK_INT < 29) {
            val mine = if (capThread?.isAlive == true) 1 else 0
            return runCatching { audio.activeRecordingConfigurations.size > mine }.getOrDefault(false)
        }
        return false
    }

    /**
     * Libera el oído por completo (pantalla apagada, etc.): para los hilos, espera a que terminen y entonces suelta
     * también los motores compartidos ([EngineCache]). [stop] no los suelta: entre pasadas se reutilizan.
     */
    override fun release() {
        stop()
        val threads = listOfNotNull(capThread, brainThread)
        val t = Thread {
            val end = System.currentTimeMillis() + 3000
            threads.forEach { th -> runCatching { th.join(maxOf(1L, end - System.currentTimeMillis())) } }
            EngineCache.releaseAll()
        }
        releaser = t
        t.start()
    }

    /**
     * Descarga los paquetes que faltan, como mucho una vez cada 10 minutos, solo en Wi-Fi (o red no medida).
     * Solo se llama con el oído activado (start() lo comprueba antes).
     */
    private fun kickPacks(lang: String) {
        val now = System.currentTimeMillis()
        if (now - lastKickAt < PACK_RETRY_MS) return
        lastKickAt = now
        Diag.add("I", "ears2: downloading the models (SILERO, KWS $lang, ${Ears2.selected(context)})")
        // al terminar (bien o mal) se reinicia el oído: si ya están todos, pasa al v2
        Ears2.download(context, anyNetwork = false, lang = lang) { CapriService.current?.ears?.restartPassive() }
    }

    /** Los paquetes de la voz personal que faltan, como mucho una vez cada 10 minutos, solo en Wi-Fi (o red no medida). */
    private fun kickVoiceModels() {
        val now = System.currentTimeMillis()
        if (now - voiceKickAt < PACK_RETRY_MS) return
        voiceKickAt = now
        Diag.add("I", "ears2: downloading the voice models (only my voice)")
        // (uno detrás de otro: Models.fetch solo baja uno a la vez)
        WakeWord.Models.fetch(context, "es", anyNetwork = false) { why ->
            if (why == null) WakeWord.Models.fetch(context, VoiceId.MODEL, anyNetwork = false)
        }
    }

    private class AudioFrame(val pcm: ShortArray, val end: Long)

    /** Hilo de captura: el micrófono, igual que en v1, y cada fotograma al buffer y a la cola. Nunca espera. */
    @SuppressLint("MissingPermission")
    private fun captureLoop(mine: Int, frames: ArrayBlockingQueue<AudioFrame>, buffer: CircularAudioBuffer) {
        var mic: AudioRecord? = null
        var echo: AcousticEchoCanceler? = null
        var noise: NoiseSuppressor? = null
        var gain: AutomaticGainControl? = null
        try {
            val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            // (1.13.0, 1.13.4) el origen de llamada solo en una conversación; si no, el de reconocimiento de voz
            val cleaning = Ears.conversation
            val rec = AudioRecord(
                AudioRoutes.source(context, cleaning),
                RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, RATE / 5 * 2) * 2,
            ).also { mic = it }
            check(rec.state == AudioRecord.STATE_INITIALIZED) { "mic" }
            AudioRoutes.preferHeadset(context, rec)
            // la cancelación de eco del sistema solo se cuenta si de verdad quedó activa
            if (cleaning && AcousticEchoCanceler.isAvailable()) {
                echo = runCatching { AcousticEchoCanceler.create(rec.audioSessionId) }.getOrNull()
                echoCancellation = runCatching { echo?.enabled = true; echo?.enabled == true }.getOrDefault(false)
            }
            if (cleaning && NoiseSuppressor.isAvailable()) {
                noise = runCatching { NoiseSuppressor.create(rec.audioSessionId)?.also { it.enabled = true } }.getOrNull()
            }
            // (1.14.0) las voces bajas de lejos: la ganancia automática las sube antes de oírlas
            if (AutomaticGainControl.isAvailable()) {
                gain = runCatching { AutomaticGainControl.create(rec.audioSessionId)?.also { it.enabled = true } }.getOrNull()
            }
            if (cleaning) MicGuard.noteOwnCapture() // (1.17.3) el teléfono puede pasar a «comunicación» ahora: es suyo, no una llamada
            rec.startRecording()
            Diag.add("I", "ears2: listening")

            val buf = ShortArray(FRAME) // 512 muestras = 32 ms
            val boost = MicBoost(frameMs = FRAME_MS) // (1.16) un micrófono de audífonos muy bajo se sube antes de oírlo
            var reads = 0
            var silent = 0 // fotogramas seguidos a cero
            var silencedSaid = false
            while (running && mine == gen) {
                var n = 0
                while (n < FRAME && running && mine == gen) {
                    val read = rec.read(buf, n, FRAME - n)
                    if (read <= 0) error("mic $read")
                    n += read
                }
                if (n < FRAME) break
                boost.apply(buf, n)
                // cada ~320 ms: una llamada o otra app grabando, y se suelta el micrófono (como en v1)
                if (++reads % 10 == 0 && othersNeedMic()) {
                    Diag.add("I", "ears2: the mic is needed elsewhere (a call or another app), passive ears pause")
                    if (mine == gen) {
                        running = false
                        main.post { onHeard("") }
                    }
                    break
                }
                // solo ceros durante 8 s: Android no da sonido (otra app tiene el micrófono)
                var loud = false
                for (i in 0 until n) if (buf[i].toInt() != 0) { loud = true; break }
                if (loud && silent >= SILENT_FRAMES && Ears.status == "silenced") Ears.status = "listening"
                silent = if (loud) 0 else silent + 1
                if (silent == SILENT_FRAMES && !silencedSaid) {
                    silencedSaid = true
                    Diag.add("W", "ears2: the mic gives only silence (another app has it, or open the app once so Android lets her service use it)")
                    Ears.status = "silenced"
                    // (1.16, Redmi 10C) el origen de siempre solo dio silencio: ahora el origen de micrófono simple
                    if (AudioRoutes.noteSilence(context, cleaning)) {
                        Diag.add("W", "ears2: trying the plain microphone source")
                        if (mine == gen) main.post { CapriService.current?.ears?.restartPassive() }
                        break
                    }
                }

                buffer.write(buf, n)
                // la cola guarda copias; si está llena se pierde el fotograma más viejo, nunca se bloquea
                val frame = AudioFrame(buf.copyOf(), buffer.totalWritten())
                if (!frames.offer(frame)) {
                    frames.poll()
                    frames.offer(frame)
                }
            }
        } catch (t: Throwable) {
            fail(mine, t)
        } finally {
            echoCancellation = false
            runCatching { echo?.release() }
            runCatching { noise?.release() }
            runCatching { gain?.release() }
            runCatching { mic?.stop() }
            runCatching { mic?.release() }
            AudioRoutes.closeHeadsetLink(context)
        }
    }

    /**
     * Hilo del cerebro: toma fotogramas, alimenta el VAD y (en reposo) el spotter, y decide cuándo hay una
     * petición completa. El VAD y el spotter se cierran aquí, al terminar; los motores son de [EngineCache] y se
     * reutilizan entre pasadas.
     */
    private fun brainLoop(mine: Int, frames: ArrayBlockingQueue<AudioFrame>, buffer: CircularAudioBuffer, lang: String) {
        var vad: SherpaVad? = null
        var spotter: SherpaNameSpotter? = null
        var req: Requests? = null
        try {
            val v = SherpaVad(context).also { vad = it }
            val spot = SherpaNameSpotter(context, lang).also { spotter = it }
            val r = buildRequests().also { req = it; sessions = it }
            val audio = context.getSystemService(AudioManager::class.java)
            val tracker = UtteranceTracker(frameMs = FRAME_MS)
            tracker.setEndSilenceMs(endSilenceMs())
            var frameNo = 0L
            var wasAwake = false
            var othersPlaying = false
            var lastHitAt = 0L
            var previousEnd = 0L
            var turnStart = 0L
            val samples = FloatArray(FRAME)
            while (running && mine == gen) {
                val packet = frames.poll(200, TimeUnit.MILLISECONDS) ?: continue
                val frame = packet.pcm
                if (packet.end != previousEnd + FRAME) {
                    // An overloaded detector must not join two unrelated utterances.
                    tracker.reset()
                    v.reset()
                    spot.reset()
                    turnStart = packet.end - FRAME
                }
                previousEnd = packet.end
                val tick = frameNo++
                if (tick % 320 == 0L) {
                    tracker.setEndSilenceMs(endSilenceMs()) // cada ~10 s, por si cambió el ritmo
                    EngineCache.touch() // (el oído sigue en uso: los motores no se sueltan por inactividad)
                }
                // cada ~640 ms: con música sonando el VAD oye "voz" sin parar, así que la captura corta antes
                if (tick % 20 == 0L) {
                    val music = audio?.isMusicActive == true
                    if (music != othersPlaying) {
                        othersPlaying = music
                        tracker.setMaxUtteranceMs(if (music) MUSIC_MAX_UTTERANCE_MS else MAX_UTTERANCE_MS)
                    }
                }
                for (i in frame.indices) samples[i] = frame[i] / 32768f
                v.accept(samples)
                val awake = isAwake()
                // en reposo el spotter oye; despierta no hace falta (ahorra CPU), y al volver a reposo empieza limpio
                if (!awake && wasAwake) spot.reset()
                wasAwake = awake
                val keyword = if (awake) null else spot.accept(samples)
                if (keyword != null) {
                    val now = SystemClock.elapsedRealtime()
                    if (now - lastHitAt >= HIT_LOG_MS) {
                        lastHitAt = now
                        Diag.add("I", "ears2: wake hit $keyword")
                    }
                }
                val cmd = tracker.feed(v.speaking, keyword, awake)
                if (cmd is UtteranceTracker.Cmd.Capture) {
                    val pcm = buffer.utterance(turnStart, packet.end, cmd.framesAgo, FRAME)
                    turnStart = packet.end
                    if (pcm.isNotEmpty()) ask(r, cmd, pcm, mine, lang)
                }
            }
        } catch (t: Throwable) {
            fail(mine, t)
        } finally {
            // (los motores no se sueltan aquí: cargarlos de nuevo cuesta segundos cada vez que Capri habla)
            req?.cancel()
            if (sessions === req) sessions = null
            runCatching { vad?.release() }
            runCatching { spotter?.release() }
            frames.clear()
        }
    }

    /**
     * Las sesiones de una pasada. La principal es Parakeet si está instalado, si no Vosk. El respaldo es Vosk, y solo
     * existe si la principal es Parakeet y Vosk está listo: se usa cuando Parakeet no da texto.
     */
    private fun buildRequests(): Requests {
        val pk = EngineCache.neural(context)
        val vs = EngineCache.vosk(context)
        return if (pk.isReady()) {
            Requests(SessionManager(listOf(pk)), if (vs.isReady()) SessionManager(listOf(vs)) else null)
        } else {
            Requests(SessionManager(listOf(vs)), null)
        }
    }

    /** Pide el reconocimiento del audio que empieza [cmd].framesAgo fotogramas antes del último procesado. */
    private fun ask(
        req: Requests,
        cmd: UtteranceTracker.Cmd.Capture,
        pcm: ShortArray,
        mine: Int,
        lang: String,
    ) {
        val captureAt = SystemClock.elapsedRealtime()
        val keyword = cmd.keyword
        Diag.add("I", "ears2: capture ${pcm.size * 1000L / RATE} ms keyword=${keyword ?: "-"}")
        val primary = req.primary
        // una petición nueva deja sin efecto la de respaldo que pudiera seguir corriendo
        req.fallback?.cancel()
        second?.cancel()
        val id = primary.begin()
        primary.recognize(id, pcm, RATE, lang) { sid, result ->
            val fallback = req.fallback
            if (result?.usable == true || fallback == null || !primary.isCurrent(sid)) {
                answered(primary, sid, mine, result, keyword, pcm, captureAt)
            } else {
                // la principal no dio texto: Vosk lo intenta. Su resultado se controla por la sesión de la principal.
                val fid = fallback.begin()
                fallback.recognize(fid, pcm, RATE, lang) { _, fresult ->
                    answered(primary, sid, mine, fresult, keyword, pcm, captureAt)
                }
            }
        }
    }

    /**
     * Resultado de un motor (hilo del pool). Sin texto no se avisa nada: "" significa que el oído se rompió.
     * Nunca se registra lo transcrito.
     */
    private fun answered(
        sess: SessionManager,
        sid: Long,
        mine: Int,
        result: AsrResult?,
        keyword: String?,
        pcm: ShortArray,
        captureAt: Long,
    ) {
        if (result == null || !result.usable) {
            Diag.add("I", "ears2: nothing understood")
            return
        }
        val text = result.text.trim()
        Diag.add(
            "I",
            "ears2: understood by ${result.engineId} decode ${result.elapsedMs} ms, " +
                "${SystemClock.elapsedRealtime() - captureAt} ms since the end of speech",
        )
        val named = Ears.namedIn(text)
        val heard = when {
            keyword == null || named -> text
            // "oye_capri", "hey_capri"…: la palabra clave trae su nombre aunque el texto no lo diga
            keyword != "capri" -> "Capri, $text"
            else -> {
                Diag.add("I", "ears2: false wake dropped")
                return
            }
        }
        if (!running || mine != gen || !sess.isCurrent(sid)) return
        // (solo mi voz, VoiceId.kt) la misma regla que WakeWord.mine(): sin su nombre, ni conversación, ni enseñanza, todo pasa;
        // si no, la huella de esta petición tiene que ser la mía
        if (VoiceId.enabled(context) && (Ears.namedIn(heard) || isAwake() || VoiceId.enrolling(context))) {
            val othersPlaying = context.getSystemService(AudioManager::class.java)?.isMusicActive == true
            val ms = pcm.size * 1000L / RATE
            val print = EngineCache.voiceprint(context).of(pcm, RATE)
            val isMyVoice = VoiceId.accept(context, print, ms, othersPlaying)
            if (!isMyVoice) {
                Diag.add("I", "ears2: not my voice, dropped")
                return
            }
        }
        val token = recognitionGate.begin(named || keyword != null, isAwake()) ?: return
        fun current() = running && mine == gen && recognitionGate.isCurrent(token) && sess.isCurrent(sid)
        val refinement = second
        if (refinement == null || Ears.onlyName(heard) ||
            (!io.github.emmanuelquintana.capri.LocalVoiceApi.active(context) &&
             !io.github.emmanuelquintana.capri.CloudEar.ready(context))) {
            main.post { if (current()) onHeard(heard) }
            return
        }
        val bytes = java.nio.ByteBuffer.allocate(pcm.size * 2).order(java.nio.ByteOrder.LITTLE_ENDIAN)
        bytes.asShortBuffer().put(pcm)
        main.post {
            if (current()) refinement.ask(bytes.array(), heard, neural = true,
                verifiedName = named && keyword != null, current = ::current) { alts ->
                if (current()) onAlts?.invoke(alts) ?: onHeard(alts.first())
            }
        }
    }

    /** Un fallo: el oído se apaga, el v1 toma el relevo (onHeard("") lo avisa al hilo principal). */
    private fun fail(mine: Int, t: Throwable) {
        Diag.add("W", "ears2: passive listening failed (${t.message ?: t.javaClass.simpleName}), the old way")
        failedAt = System.currentTimeMillis()
        if (t is UnsatisfiedLinkError || t is NoClassDefFoundError) broken = true
        if (mine == gen) {
            running = false
            main.post { onHeard("") }
        }
    }

    /** Pausa de fin de petición según el ritmo que eligió el usuario. */
    private fun endSilenceMs(): Int = when (Store(context).configString("voicePace")) {
        "slow" -> 1000
        "fast" -> 550
        else -> 750
    }

    /** Sesiones de una pasada: la principal, y el respaldo de Vosk si lo hay. [cancel] anula ambas. */
    private class Requests(val primary: SessionManager, val fallback: SessionManager?) {
        fun cancel() {
            primary.cancel()
            fallback?.cancel()
        }
    }

    companion object {
        private const val RATE = 16_000
        private const val FRAME = 512          // muestras por fotograma
        private const val FRAME_MS = 32        // lo mismo en milisegundos
        private const val BUFFER_SECONDS = 30  // audio que se guarda para poder pedir un poco de antes
        private const val QUEUE_FRAMES = 96    // 3 s de fotogramas esperando al cerebro
        private const val SILENT_FRAMES = 250  // 8 s de ceros
        private const val FAILED_BACKOFF_MS = 30_000L
        private const val PACK_RETRY_MS = 600_000L
        private const val MAX_UTTERANCE_MS = 14_000   // tope de una petición (sin música)
        private const val MUSIC_MAX_UTTERANCE_MS = 6_000 // tope con música sonando
        private const val HIT_LOG_MS = 2_000L         // como mucho un aviso de palabra clave cada 2 s

        /**
         * Un oído v2 si el teléfono lo soporta (la activación se mira en [start], así que cambiarla en Ajustes
         * no obliga a reiniciar el servicio); null si el teléfono no puede, y entonces solo hay v1.
         */
        fun create(context: Context, isAwake: () -> Boolean, onHeard: (String) -> Unit): PassiveEars? =
            if (Ears2.supported()) WakeWordV2(context, isAwake, onHeard) else null
    }
}

/** Si el oído v2 se usa en este teléfono, y con qué nivel de motor. */
object Ears2 {

    /** El teléfono puede: Android 8 o superior, y una arquitectura con motores (no x86 de 32 bits). */
    fun supported(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return Build.SUPPORTED_ABIS.any { it == "arm64-v8a" || it == "armeabi-v7a" || it == "x86_64" }
    }

    /** Nunca cambia el permiso del micrófono ni una decisión anterior. */
    fun wanted(context: Context): Boolean {
        if (!supported() || appLang(context) == null) return false
        val prefs = context.getSharedPreferences("app", Context.MODE_PRIVATE)
        val defaultOn = !prefs.getBoolean("ears2Never", false) &&
            prefs.getLong("ears2AskAfter", 0L) <= System.currentTimeMillis()
        return Store(context).configFlag("ears2", defaultOn)
    }

    /** El nivel de motor: la configuración "ears2Tier" si la hay, si no según memoria y arquitectura. */
    fun tier(context: Context): EngineTier {
        val info = ActivityManager.MemoryInfo()
        context.getSystemService(ActivityManager::class.java)?.getMemoryInfo(info)
        val ramMb = (info.totalMem / (1024L * 1024L)).toInt()
        val forced = when (Store(context).configString("ears2Tier")) {
            "light" -> EngineTier.LIGHT
            "medium" -> EngineTier.MEDIUM
            "max" -> EngineTier.MAX
            else -> null
        }
        return TierSelector.pick(ramMb, Build.SUPPORTED_64_BIT_ABIS.isNotEmpty(), Build.VERSION.SDK_INT, forced)
    }

    /** Idiomas del oído neuronal: español e inglés (Parakeet entiende los dos; cada idioma trae su propio detector de nombre). */
    fun langSupported(lang: String): Boolean = lang == "es" || lang == "en"

    /** El idioma del oído para este teléfono: el de la app si es español o inglés; si no, null (sigue el oído v1). */
    fun appLang(context: Context): String? =
        io.github.emmanuelquintana.capri.Lang.get(context).let {
            if (it == "auto") java.util.Locale.getDefault().language else it.substringBefore('-')
        }.takeIf { langSupported(it) }

    private fun kws(lang: String) = if (lang == "en") ModelPacks.Id.KWS_EN else ModelPacks.Id.KWS_ES

    private fun settings(context: Context) = context.getSharedPreferences("app", Context.MODE_PRIVATE)

    fun selected(context: Context): ModelPacks.Id {
        val choice = settings(context).getString("assistantAsr", null)
        return if (choice == "whisper") ModelPacks.Id.WHISPER else ModelPacks.Id.PARAKEET
    }

    fun select(context: Context, whisper: Boolean) {
        settings(context).edit().putString("assistantAsr", if (whisper) "whisper" else "parakeet").apply()
    }

    private fun packs(context: Context, lang: String) = listOf(ModelPacks.Id.SILERO, kws(lang), selected(context))

    /** Están los tres paquetes de [lang]: VAD, palabra clave y reconocimiento. */
    fun ready(context: Context, lang: String = appLang(context) ?: "es"): Boolean = packs(context, lang).all { ModelPacks.installed(context, it) }

    /** Los tres paquetes instalados (lo mismo que [ready]; nombre para Ajustes). */
    fun installedAll(context: Context): Boolean = ready(context)

    /** Hay una descarga en curso (de cualquier paquete). */
    fun busy(): Boolean = ModelPacks.busy.isNotEmpty()

    /** Lo que ocupan los tres paquetes, en MB (para avisar antes de bajarlos). */
    fun sizeMb(context: Context, lang: String = "es"): Int = (ModelPacks.totalBytes(packs(context, lang)) / 1_000_000L).toInt()

    /**
     * Baja, uno detrás de otro, los tres paquetes que falten (los que ya están se saltan). Por defecto solo en
     * Wi-Fi o red no medida; con [anyNetwork] en cualquier red (el botón de Ajustes). Si un paquete falla, la
     * cadena para ahí. [done] se llama al terminar, bien o mal.
     */
    fun download(context: Context, anyNetwork: Boolean, lang: String = appLang(context) ?: "es", done: () -> Unit = {}) {
        val list = packs(context, lang)
        fun step(i: Int) {
            if (i >= list.size) return done()
            val id = list[i]
            ModelPacks.fetch(context, id, anyNetwork) { why ->
                Diag.add(if (why == null) "I" else "W", "ears2: ${id.name} ${why ?: "ready"}")
                if (why == null) step(i + 1) else done()
            }
        }
        step(0)
    }

    /**
     * (1.17) Voice on in one go: neural ears wanted, best engine for this phone, every missing pack (VAD, keyword,
     * recognizer) downloaded on any network. [done] gets true when the three packs are ready, false otherwise.
     * The app's own voice pack (Vosk, for the fallback ears) is fetched too, fire-and-forget.
     */
    fun enableAll(context: Context, done: (ok: Boolean) -> Unit) {
        io.github.emmanuelquintana.capri.CapriSettings.set(context, "ears2", true)
        settings(context).edit().remove("ears2Never").remove("ears2AskAfter").apply()
        if (settings(context).getString("assistantAsr", null) == null) {
            select(context, whisper = Recommended.forDevice(context).asr == ModelPacks.Id.WHISPER)
        }
        // fallback for phones where the neural ears fail: the app language's Vosk model, if it is not there yet
        val lang = io.github.emmanuelquintana.capri.Lang.get(context).let {
            if (it == "auto") java.util.Locale.getDefault().language else it.substringBefore('-')
        }
        if (lang in WakeWord.Models.NAMES && !WakeWord.Models.installed(context, lang)) {
            WakeWord.Models.fetch(context, lang, anyNetwork = true)
        }
        if (ready(context)) return done(true)
        download(context, anyNetwork = true, done = { done(ready(context)) })
    }
}
