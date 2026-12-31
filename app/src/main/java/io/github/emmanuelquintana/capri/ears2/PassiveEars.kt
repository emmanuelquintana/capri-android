package io.github.emmanuelquintana.capri.ears2

import io.github.emmanuelquintana.capri.SecondOpinion

/**
 * Los oídos pasivos de Ears: escuchan en segundo plano a la espera de su nombre. Los implementa WakeWord
 * (Vosk) y, si está disponible, el oído V2.
 */
interface PassiveEars {
    val on: Boolean
    val broken: Boolean
    val echoCancellation: Boolean
    var second: SecondOpinion?
    var onAlts: ((List<String>) -> Unit)?
    fun start(lang: String): Boolean
    fun stop()
    fun idle(): Boolean
    fun othersNeedMic(): Boolean
    fun release()
}

/**
 * Elige entre el oído V1 ([v1], siempre) y el V2 ([v2], opcional). Al arrancar prueba primero el V2; si no
 * arranca, usa el V1. Un V2 roto nunca impide que el V1 escuche.
 */
class PassiveEarsRouter(private val v1: PassiveEars, private val v2: PassiveEars?) : PassiveEars {
    @Volatile private var active = v1

    override val on: Boolean get() = active.on
    override val broken: Boolean get() = v1.broken
    override val echoCancellation: Boolean get() = active.echoCancellation

    override var second: SecondOpinion?
        get() = v1.second
        set(value) {
            v1.second = value
            v2?.second = value
        }

    override var onAlts: ((List<String>) -> Unit)?
        get() = v1.onAlts
        set(value) {
            v1.onAlts = value
            v2?.onAlts = value
        }

    override fun start(lang: String): Boolean {
        // Playback callbacks can ask to start again during a pending request.
        if (active.on) return true
        if (v2 != null && v2.start(lang)) {
            active = v2
            return true
        }
        active = v1
        return v1.start(lang)
    }

    override fun stop() {
        v1.stop()
        v2?.stop()
    }

    override fun idle(): Boolean = v1.idle() && (v2?.idle() ?: true)

    override fun othersNeedMic(): Boolean = active.othersNeedMic()

    override fun release() {
        v1.release()
        v2?.release()
    }
}
