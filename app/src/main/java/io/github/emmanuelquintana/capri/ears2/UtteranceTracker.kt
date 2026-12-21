package io.github.emmanuelquintana.capri.ears2

/**
 * Decide cuándo una petición hablada está completa, con una llamada a [feed] por cada fotograma de audio
 * (de [frameMs] ms). Es Kotlin puro, sin Android, para poder probarlo en la JVM.
 *
 * Dos modos, según [feed] reciba `awake`:
 * - Despierto (una conversación en curso, o acaban de oír su nombre): cada tramo de voz de al menos
 *   [minSpeechMs] seguido de silencio de [endSilenceMs] produce un [Cmd.Capture] sin palabra clave. Los
 *   tramos más cortos se descartan en silencio.
 * - En reposo: sólo se arma con una palabra clave (la primera que llegue en reposo). Desde ahí espera a que
 *   termine el tramo de voz (silencio de [endSilenceMs] después de haber oído voz) y produce un
 *   [Cmd.Capture] con esa palabra. Si en 3 s no llega voz, se rinde sin producir nada. Si el tramo supera
 *   [maxUtteranceMs] desde su inicio, corta ahí.
 *
 * El audio que se pide empieza [preRollMs] antes del inicio del tramo (redondeado a fotogramas).
 */
class UtteranceTracker(
    private val frameMs: Int = 32,
    private val preRollMs: Int = 1500,
    private val minSpeechMs: Int = 200,
    private var maxUtteranceMs: Int = 14000,
    endSilenceMs: Int = 700,
) {
    sealed class Cmd {
        /** Nada que hacer en este fotograma. */
        object None : Cmd()

        /**
         * Audio listo para transcribir.
         *
         * [framesAgo] es el número de fotogramas hacia atrás, contando desde el fotograma actual (el último
         * que se pasó a [feed]), en el que empieza el audio a transcribir. Vale 0 si el audio empieza en el
         * propio fotograma actual, y el audio llega hasta el fotograma actual incluido. Nunca supera el
         * número de fotogramas recibidos desde el inicio o desde el último [reset], menos uno, porque el
         * principio se recorta en el primer fotograma recibido.
         *
         * [keyword] es la palabra clave que armó la captura, o null en modo despierto.
         */
        data class Capture(val framesAgo: Int, val keyword: String?) : Cmd()
    }

    /** Tramo de voz que acaba de cerrarse: fotograma de inicio y milisegundos de voz (sin el silencio final). */
    private data class Run(val start: Long, val speechMs: Int)

    private var endSilence = endSilenceMs
    private val preRollFrames = preRollMs / frameMs
    /** Desde cuántos fotogramas antes de una palabra clave en reposo empieza la captura (unos 2 s). */
    private val keywordLookbackFrames = (2000 / frameMs).toLong()

    /** Índice del siguiente fotograma que llegará a [feed]. */
    private var nextFrame = 0L
    /** Fotograma en que empieza el tramo de voz en curso; -1 si no hay tramo. */
    private var runStart = -1L
    /** Milisegundos de voz del tramo en curso. */
    private var speechMs = 0
    /** Milisegundos de silencio seguidos, desde el último fotograma de voz (con tope para no desbordar). */
    private var silentMs = 0

    /** Hay una palabra clave armada, esperando a que termine la voz. */
    private var armed = false
    private var armedKeyword: String? = null
    /** Fotograma desde el que cuenta la captura: inicio del tramo de voz, o unos 2 s antes de la palabra. */
    private var armStart = 0L
    /** Fotograma en que se armó, para contar los 3 s de espera sin voz. */
    private var armFrame = 0L
    /** Desde que se armó ha llegado al menos un fotograma de voz. */
    private var speechSinceArm = false

    /** Cambia el silencio que termina una petición (p. ej. según lo que diga el usuario). */
    fun setEndSilenceMs(ms: Int) {
        endSilence = ms
    }

    /**
     * Cambia el tope de duración de una captura (14 s por defecto). Con música sonando el VAD oye "voz" sin parar,
     * así que el oído lo baja (p. ej. a 6 s) para que la petición no se quede esperando hasta el tope.
     */
    fun setMaxUtteranceMs(ms: Int) {
        maxUtteranceMs = ms
    }

    /**
     * Procesa un fotograma de audio. [speech] dice si el fotograma tiene voz; [keyword] es la palabra clave
     * oída en este fotograma, o null; [awake] dice si la conversación está despierta.
     */
    fun feed(speech: Boolean, keyword: String?, awake: Boolean): Cmd {
        val now = nextFrame++
        val closed = updateSpeechRun(now, speech)
        if (armed) return stepArmed(now, speech)
        if (keyword != null && !awake) {
            // A keyword can arrive during trailing silence or on the very frame closing the run.
            if (closed != null && closed.speechMs >= minSpeechMs)
                return Cmd.Capture(framesAgo(now, closed.start), keyword)
            arm(now, keyword, speech || (runStart >= 0 && speechMs >= minSpeechMs))
            return Cmd.None
        }
        if (awake && closed != null && closed.speechMs >= minSpeechMs) {
            return Cmd.Capture(framesAgo(now, closed.start), null)
        }
        // despierta y hablando sin parar: se corta igual que con palabra clave (si no, nunca se contestaría)
        if (awake && runStart >= 0 && (now - runStart) * frameMs >= maxUtteranceMs) {
            val cmd = Cmd.Capture(framesAgo(now, runStart), null)
            clearPending()
            return cmd
        }
        return Cmd.None
    }

    /** Vuelve al estado inicial: sin tramo de voz, sin palabra armada. */
    fun reset() {
        nextFrame = 0L
        clearPending()
    }

    /** Quita el tramo de voz en curso y la palabra armada; el contador de fotogramas sigue. */
    private fun clearPending() {
        runStart = -1L
        speechMs = 0
        silentMs = 0
        disarm()
    }

    /** Lleva la cuenta del tramo de voz con el fotograma [now]. Devuelve el tramo si acaba de cerrarse. */
    private fun updateSpeechRun(now: Long, speech: Boolean): Run? {
        if (speech) {
            if (runStart < 0) runStart = now
            speechMs += frameMs
            silentMs = 0
            return null
        }
        silentMs = minOf(silentMs + frameMs, SILENCE_CAP_MS)
        if (runStart >= 0 && silentMs >= endSilence) {
            val run = Run(runStart, speechMs)
            runStart = -1L
            speechMs = 0
            return run
        }
        return null
    }

    private fun arm(now: Long, keyword: String, speech: Boolean) {
        armed = true
        armedKeyword = keyword
        armStart = if (runStart >= 0) runStart else now - keywordLookbackFrames
        armFrame = now
        speechSinceArm = speech
    }

    /** Un fotograma con una palabra armada: dice si ya hay captura, o si se rinde. */
    private fun stepArmed(now: Long, speech: Boolean): Cmd {
        if (speech) speechSinceArm = true
        val speechEnded = speechSinceArm && silentMs >= endSilence
        val tooLong = (now - armStart) * frameMs >= maxUtteranceMs
        if (speechEnded || (tooLong && speechSinceArm)) {
            val cmd = Cmd.Capture(framesAgo(now, armStart), armedKeyword)
            clearPending()
            return cmd
        }
        if (!speechSinceArm && (now - armFrame) * frameMs >= GIVE_UP_MS) disarm()
        return Cmd.None
    }

    private fun disarm() {
        armed = false
        armedKeyword = null
    }

    /** Fotogramas hacia atrás, desde [now], en que empieza el audio de un tramo que empezó en [start]. */
    private fun framesAgo(now: Long, start: Long): Int {
        val begin = maxOf(0L, start - preRollFrames)
        return (now - begin).toInt()
    }

    private companion object {
        /** Sin voz durante este tiempo tras armar una palabra clave, se rinde. */
        const val GIVE_UP_MS = 3000L
        /** Tope del contador de silencio: basta para cualquier [endSilence] razonable y evita desbordes. */
        const val SILENCE_CAP_MS = 3_600_000
    }
}
