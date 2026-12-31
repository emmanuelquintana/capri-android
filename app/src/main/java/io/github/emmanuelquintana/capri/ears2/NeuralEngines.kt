package io.github.emmanuelquintana.capri.ears2

import android.content.Context
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineStream
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import io.github.emmanuelquintana.capri.Diag
import io.github.emmanuelquintana.capri.WakeWord
import org.json.JSONObject
import java.io.File

/** Frecuencia que usan los modelos de sherpa-onnx de este paquete. */
private const val TARGET_RATE = 16000

/**
 * Ejecuta [block]. Si lanza (también los errores de las librerías nativas, que son Error y no
 * Exception), anota el nombre de la excepción en Diag y devuelve [fallback]: nada escapa de la API.
 * Nunca se registra texto transcrito.
 */
private inline fun <T> guarded(what: String, fallback: T, block: () -> T): T =
    try {
        block()
    } catch (e: Throwable) {
        Diag.add("W", "$what: ${e.javaClass.simpleName}")
        fallback
    }

/**
 * Detector de voz (Silero VAD con sherpa-onnx). Todos los métodos son seguros entre hilos: el
 * detector nativo se usa siempre bajo [lock].
 */
class SherpaVad(context: Context) {
    private val lock = Any()
    private var vad: Vad? = null

    init {
        check(ModelPacks.installed(context, ModelPacks.Id.SILERO)) { "Falta el modelo de voz (silero VAD)" }
        vad = Vad(
            config = VadModelConfig(
                sileroVadModelConfig = SileroVadModelConfig(
                    model = ModelPacks.path(context, ModelPacks.Id.SILERO, "silero_vad.onnx"),
                    threshold = 0.5f,
                    minSilenceDuration = 0.3f,
                    minSpeechDuration = 0.1f,
                    windowSize = 512,
                ),
                sampleRate = TARGET_RATE,
                numThreads = 1,
                provider = "cpu",
            ),
        )
    }

    /** Alimenta el detector y vacía los segmentos ya listos, para que la memoria no crezca. */
    fun accept(samples: FloatArray) {
        synchronized(lock) {
            val v = vad ?: return
            guarded("VAD", Unit) {
                v.acceptWaveform(samples)
                while (!v.empty()) v.pop()
            }
        }
    }

    /** true mientras el detector oye voz. */
    val speaking: Boolean
        get() = synchronized(lock) {
            val v = vad ?: return@synchronized false
            guarded("VAD", false) { v.isSpeechDetected() }
        }

    fun reset() {
        synchronized(lock) {
            val v = vad ?: return
            guarded("VAD reset", Unit) { v.reset() }
        }
    }

    fun release() {
        synchronized(lock) {
            vad?.release()
            vad = null
        }
    }
}

/**
 * Detector de la palabra de activación ("oye capri") con un modelo de keyword spotting de
 * sherpa-onnx. Copia la lista de palabras de los assets a los archivos de la app y mantiene un
 * único stream. Seguro entre hilos.
 */
class SherpaNameSpotter(context: Context, lang: String = "es") {
    private val lock = Any()
    private val pack = if (lang == "en") ModelPacks.Id.KWS_EN else ModelPacks.Id.KWS_ES
    private val keywordsAsset = if (lang == "en") "keywords-en.txt" else "keywords-es.txt"
    private val keywordsFile = File(context.filesDir, "ears2/$keywordsAsset")
    private var spotter: KeywordSpotter? = null
    private var stream: OnlineStream? = null

    init {
        check(ModelPacks.installed(context, pack)) { "Falta el modelo de nombre (kws $lang)" }
        copyKeywordsAsset(context)
        val kws = KeywordSpotter(
            config = KeywordSpotterConfig(
                featConfig = FeatureConfig(sampleRate = TARGET_RATE, featureDim = 80),
                modelConfig = OnlineModelConfig(
                    transducer = OnlineTransducerModelConfig(
                        encoder = ModelPacks.path(context, pack, "encoder.int8.onnx"),
                        decoder = ModelPacks.path(context, pack, "decoder.int8.onnx"),
                        joiner = ModelPacks.path(context, pack, "joiner.int8.onnx"),
                    ),
                    tokens = ModelPacks.path(context, pack, "tokens.txt"),
                    numThreads = 1,
                    provider = "cpu",
                ),
                keywordsFile = keywordsFile.absolutePath,
                keywordsScore = 2.0f,
                keywordsThreshold = 0.05f,
            ),
        )
        spotter = kws
        stream = kws.createStream()
    }

    /**
     * Alimenta el detector con [samples] (16 kHz). Devuelve la palabra detectada (p. ej. "oye_capri")
     * o null si no hubo ninguna. Tras detectar, el stream se reinicia.
     */
    fun accept(samples: FloatArray): String? = synchronized(lock) {
        val sp = spotter ?: return@synchronized null
        val st = stream ?: return@synchronized null
        guarded<String?>("KWS", null) {
            st.acceptWaveform(samples, TARGET_RATE)
            while (sp.isReady(st)) sp.decode(st)
            val keyword = sp.getResult(st).keyword.trim()
            if (keyword.isEmpty()) {
                null
            } else {
                sp.reset(st)
                keyword
            }
        }
    }

    /** Descarta lo oído hasta ahora creando un stream nuevo. */
    fun reset() {
        synchronized(lock) {
            val sp = spotter ?: return
            stream?.release()
            stream = null
            stream = guarded<OnlineStream?>("KWS reset", null) { sp.createStream() }
        }
    }

    fun release() {
        synchronized(lock) {
            stream?.release()
            stream = null
            spotter?.release()
            spotter = null
        }
    }

    /** Copia la lista de palabras del asset a filesDir cuando falta o cambió de tamaño. */
    private fun copyKeywordsAsset(context: Context) {
        val bytes = context.assets.open("ears2/$keywordsAsset").use { it.readBytes() }
        keywordsFile.parentFile?.mkdirs()
        if (!keywordsFile.exists() || keywordsFile.length() != bytes.size.toLong()) {
            keywordsFile.writeBytes(bytes)
        }
    }
}

/**
 * Motor Whisper Base o Parakeet TDT v3 (multilingüe) con sherpa-onnx, en modo offline. El reconocedor se crea la
 * primera vez que hace falta y las transcripciones se hacen de una en una.
 */
class NeuralRecognizer(private val context: Context, val pack: ModelPacks.Id, val language: String) : AsrEngine {
    private val whisper = pack == ModelPacks.Id.WHISPER
    override val id: String = if (whisper) "whisper-base-int8" else "parakeet-v3"

    private val lock = Any()
    private var recognizer: OfflineRecognizer? = null

    override fun isReady(): Boolean = ModelPacks.installed(context, pack)

    override fun transcribe(pcm: ShortArray, rate: Int, lang: String, cancelled: () -> Boolean): AsrResult {
        val t0 = System.nanoTime()
        fun done(text: String) = AsrResult(
            text = text,
            confidence = if (text.isBlank()) 0f else 0.9f,
            engineId = id,
            elapsedMs = (System.nanoTime() - t0) / 1_000_000,
        )

        if (cancelled() || pcm.isEmpty() || rate <= 0 || !isReady()) return done("")

        val text = synchronized(lock) {
            if (cancelled()) return@synchronized ""
            guarded(id, "") {
                val rec = recognizerLocked()
                val samples = toFloat16k(pcm, rate)
                if (cancelled()) return@guarded ""
                val stream = rec.createStream()
                try {
                    stream.acceptWaveform(samples, TARGET_RATE)
                    rec.decode(stream)
                    rec.getResult(stream).text.trim().let { if (whisper) WhisperFilter.clean(it) else it }
                } finally {
                    stream.release()
                }
            }
        }
        return done(text)
    }

    /**
     * Crea el reconocedor por adelantado (lo que más tarda) si el paquete está instalado. Los errores se anotan
     * en Diag y no se propagan: si falla, la primera petición lo intentará de nuevo.
     */
    fun warm() {
        if (!isReady()) return
        synchronized(lock) {
            try {
                recognizerLocked()
            } catch (e: Throwable) {
                Diag.add("W", "$id warm: ${e.javaClass.simpleName}")
            }
        }
    }

    fun release() {
        synchronized(lock) {
            recognizer?.release()
            recognizer = null
        }
    }

    /** Debe llamarse con [lock] tomado. */
    private fun recognizerLocked(): OfflineRecognizer {
        recognizer?.let { return it }
        val created = OfflineRecognizer(
            config = OfflineRecognizerConfig(
                featConfig = FeatureConfig(sampleRate = TARGET_RATE, featureDim = 80),
                modelConfig = if (whisper) OfflineModelConfig(
                    whisper = com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig(
                        encoder = ModelPacks.path(context, pack, "encoder.int8.onnx"),
                        decoder = ModelPacks.path(context, pack, "decoder.int8.onnx"),
                        language = language, task = "transcribe",
                    ),
                    tokens = ModelPacks.path(context, pack, "tokens.txt"),
                    numThreads = minOf(2, Runtime.getRuntime().availableProcessors()),
                    provider = "cpu", modelType = "whisper",
                ) else OfflineModelConfig(
                    transducer = OfflineTransducerModelConfig(
                        encoder = ModelPacks.path(context, ModelPacks.Id.PARAKEET, "encoder.int8.onnx"),
                        decoder = ModelPacks.path(context, ModelPacks.Id.PARAKEET, "decoder.int8.onnx"),
                        joiner = ModelPacks.path(context, ModelPacks.Id.PARAKEET, "joiner.int8.onnx"),
                    ),
                    tokens = ModelPacks.path(context, ModelPacks.Id.PARAKEET, "tokens.txt"),
                    numThreads = minOf(2, Runtime.getRuntime().availableProcessors()), // (batería: dos hilos bastan para el oído)
                    provider = "cpu",
                    modelType = "nemo_transducer",
                ),
                decodingMethod = "greedy_search",
            ),
        )
        recognizer = created
        return created
    }
}

/** PCM de 16 bits a float en [-1, 1], remuestreado a 16 kHz por interpolación lineal si hace falta. */
private fun toFloat16k(pcm: ShortArray, rate: Int): FloatArray {
    val src = FloatArray(pcm.size) { pcm[it] / 32768f }
    if (rate == TARGET_RATE || src.isEmpty()) return src
    val outLen = (src.size.toLong() * TARGET_RATE / rate).toInt()
    val out = FloatArray(outLen)
    val step = rate.toDouble() / TARGET_RATE
    val last = src.size - 1
    for (i in 0 until outLen) {
        val pos = i * step
        val idx = pos.toInt()
        val frac = (pos - idx).toFloat()
        val a = src[minOf(idx, last)]
        val b = src[minOf(idx + 1, last)]
        out[i] = a + (b - a) * frac
    }
    return out
}

/**
 * Motor Vosk (modelos pequeños de la app). Un Recognizer nuevo por transcripción; los modelos se
 * cachean por idioma. Todo va bajo [lock], así que un release no cierra un modelo en uso.
 */
class VoskEngine(private val context: Context) : AsrEngine {
    override val id: String = "vosk"

    private val lock = Any()
    private val models = HashMap<String, org.vosk.Model>()

    override fun isReady(): Boolean =
        WakeWord.Models.installed(context, "es") || WakeWord.Models.installed(context, "en")

    override fun transcribe(pcm: ShortArray, rate: Int, lang: String, cancelled: () -> Boolean): AsrResult {
        val t0 = System.nanoTime()
        fun done(text: String) = AsrResult(
            text = text,
            confidence = if (text.isBlank()) 0f else 0.5f,
            engineId = id,
            elapsedMs = (System.nanoTime() - t0) / 1_000_000,
        )

        if (cancelled() || pcm.isEmpty() || rate <= 0) return done("")

        val key = lang.substringBefore('-')
        val text = synchronized(lock) {
            val model = modelLocked(key) ?: return@synchronized ""
            guarded("Vosk", "") {
                val rec = org.vosk.Recognizer(model, rate.toFloat())
                try {
                    val chunk = ShortArray(CHUNK)
                    var pos = 0
                    while (pos < pcm.size) {
                        if (cancelled()) return@guarded ""
                        val n = minOf(CHUNK, pcm.size - pos)
                        System.arraycopy(pcm, pos, chunk, 0, n)
                        rec.acceptWaveForm(chunk, n)
                        pos += n
                    }
                    JSONObject(rec.finalResult).optString("text").trim()
                } finally {
                    rec.close()
                }
            }
        }
        return done(text)
    }

    fun release() {
        synchronized(lock) {
            models.values.forEach { m -> runCatching { m.close() } }
            models.clear()
        }
    }

    /** Debe llamarse con [lock] tomado. Devuelve null si el modelo de ese idioma no está instalado. */
    private fun modelLocked(key: String): org.vosk.Model? {
        models[key]?.let { return it }
        if (!WakeWord.Models.installed(context, key)) return null
        val created = guarded<org.vosk.Model?>("Vosk: no se pudo abrir el modelo $key", null) {
            org.vosk.Model(WakeWord.Models.dir(context, key).absolutePath)
        } ?: return null
        models[key] = created
        return created
    }

    private companion object {
        const val CHUNK = 4000
    }
}
