package io.github.emmanuelquintana.capri.ears2

/**
 * Motor de reconocimiento de voz. Las implementaciones deben ser Kotlin/JVM puro: sin android.* ni
 * librerías nativas en este paquete.
 */
interface AsrEngine {
    /** Identificador estable del motor, por ejemplo "vosk-small". */
    val id: String

    /** Indica si el motor puede transcribir ahora mismo (modelo cargado, por ejemplo). */
    fun isReady(): Boolean

    /**
     * Transcribe [pcm] (PCM de 16 bits mono a [rate] Hz) en el idioma [lang].
     * Debe consultar [cancelled] con frecuencia y terminar pronto cuando devuelva true.
     */
    fun transcribe(pcm: ShortArray, rate: Int, lang: String, cancelled: () -> Boolean): AsrResult
}

/** Resultado de un motor. [elapsedMs] es el tiempo que tardó la transcripción. */
data class AsrResult(
    val text: String,
    val confidence: Float,
    val engineId: String,
    val elapsedMs: Long,
) {
    /** Utilizable si trae algún texto no vacío. */
    val usable: Boolean get() = text.isNotBlank()
}
