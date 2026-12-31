package io.github.emmanuelquintana.capri.ears2

import android.content.Context
import android.os.Handler
import android.os.Looper

/**
 * Motores del oído v2 compartidos por todo el proceso. Cargar Parakeet (650 MB) o un modelo de Vosk cuesta
 * segundos, así que se crean una vez, la primera vez que hacen falta, y se reutilizan entre pasadas del oído
 * (cada vez que Capri habla, el oído se reinicia). Se sueltan con [releaseAll] (la pantalla se apaga) o solos
 * tras [IDLE_RELEASE_MS] sin uso ([touch]). Nada aquí usa la red.
 */
object EngineCache {

    /** Sin uso durante este tiempo, se sueltan los motores. */
    private const val IDLE_RELEASE_MS = 600_000L

    private val main = Handler(Looper.getMainLooper())
    private val lock = Any()
    private var neuralEngine: NeuralRecognizer? = null
    private var voskEngine: VoskEngine? = null
    private var voiceprintEngine: Voiceprint? = null

    /** Suelta todo a los 10 minutos sin [touch]. Se libera en otro hilo: un motor puede estar transcribiendo. */
    private val idleRelease = Runnable { Thread({ releaseAll() }, "capri-ears2-idle").start() }

    /** Marca el uso: retrasa la liberación automática otros 10 minutos. Seguro desde cualquier hilo. */
    fun touch() {
        main.removeCallbacks(idleRelease)
        main.postDelayed(idleRelease, IDLE_RELEASE_MS)
    }

    /** Una instancia por perfil activo. Nunca se crea desde el hilo de captura. */
    fun neural(context: Context): NeuralRecognizer = synchronized(lock) {
        touch()
        val pack = Ears2.selected(context)
        val language = Ears2.appLang(context) ?: "es"
        neuralEngine?.let {
            if (it.pack == pack && it.language == language) return@synchronized it
            it.release()
        }
        NeuralRecognizer(context.applicationContext, pack, language).also { neuralEngine = it }
    }

    /** El motor Vosk del proceso. Sus modelos se cargan la primera vez que transcribe. */
    fun vosk(context: Context): VoskEngine = synchronized(lock) {
        touch()
        voskEngine ?: VoskEngine(context.applicationContext).also { voskEngine = it }
    }

    /** La huella de voz del proceso. Tras [releaseAll] se crea una nueva (la anterior ya no devuelve huellas). */
    fun voiceprint(context: Context): Voiceprint = synchronized(lock) {
        touch()
        voiceprintEngine ?: Voiceprint(context.applicationContext).also { voiceprintEngine = it }
    }

    /**
     * Calienta el modelo elegido en segundo plano (crea el reconocedor, que es lo que tarda) para que la primera petición
     * no espere. Si el paquete no está, no hace nada.
     */
    fun warm(context: Context) {
        val app = context.applicationContext
        Thread({ runCatching { neural(app).warm() } }, "capri-ears2-warm").start()
    }

    /** Suelta y olvida los tres motores. Lo llama el oído al apagarse (pantalla apagada, sin micrófono). */
    fun releaseAll() {
        main.removeCallbacks(idleRelease)
        synchronized(lock) {
            runCatching { neuralEngine?.release() }
            runCatching { voskEngine?.release() }
            runCatching { voiceprintEngine?.release() }
            neuralEngine = null
            voskEngine = null
            voiceprintEngine = null
        }
    }
}
