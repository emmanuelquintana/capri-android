package io.github.emmanuelquintana.capri.ears2

/** Evento que produce [VadGate] al procesar un fotograma. */
sealed class VadEvent {
    /** Empieza una intervención de voz. */
    object SpeechStart : VadEvent()

    /** Termina la intervención; [speechMs] es la duración de la voz, sin el silencio final. */
    data class SpeechEnd(val speechMs: Int) : VadEvent()

    /** No hay cambio de estado. */
    object None : VadEvent()
}

/**
 * Detector de actividad de voz con histéresis, alimentado con la probabilidad de voz de cada
 * fotograma. Pasa a voz cuando la probabilidad está por encima de [startThreshold] durante
 * [minSpeechMs] seguidos, y termina cuando está por debajo de [endThreshold] durante [endSilenceMs]
 * seguidos. Entre los dos umbrales mantiene el estado actual.
 */
class VadGate(
    private val startThreshold: Float = 0.5f,
    private val endThreshold: Float = 0.35f,
    private val minSpeechMs: Int = 120,
    private var endSilenceMs: Int = 700,
    private val frameMs: Int = 32,
) {
    private var inSpeech = false
    /** Milisegundos seguidos por encima del umbral de inicio, mientras todavía no hay voz. */
    private var candidateMs = 0
    /** Milisegundos de voz de la intervención actual (los fotogramas que no son silencio). */
    private var speechMs = 0
    /** Milisegundos seguidos por debajo del umbral de fin. */
    private var silenceMs = 0

    /** Procesa un fotograma con probabilidad de voz [probability] y devuelve el evento resultante. */
    fun feed(probability: Float): VadEvent =
        if (inSpeech) feedSpeech(probability) else feedIdle(probability)

    /** Vuelve al estado inicial, sin voz. */
    fun reset() {
        inSpeech = false
        candidateMs = 0
        speechMs = 0
        silenceMs = 0
    }

    /** Cambia cuánto silencio seguido hace falta para terminar una intervención. */
    fun setEndSilenceMs(ms: Int) {
        endSilenceMs = ms.coerceAtLeast(0)
    }

    private fun feedIdle(probability: Float): VadEvent {
        if (probability < startThreshold) {
            candidateMs = 0
            return VadEvent.None
        }
        candidateMs += frameMs
        if (candidateMs < minSpeechMs) return VadEvent.None
        inSpeech = true
        speechMs = candidateMs
        silenceMs = 0
        candidateMs = 0
        return VadEvent.SpeechStart
    }

    private fun feedSpeech(probability: Float): VadEvent {
        if (probability >= endThreshold) {
            silenceMs = 0
            speechMs += frameMs
            return VadEvent.None
        }
        silenceMs += frameMs
        if (silenceMs < endSilenceMs) return VadEvent.None
        val ended = VadEvent.SpeechEnd(speechMs)
        reset()
        return ended
    }
}
