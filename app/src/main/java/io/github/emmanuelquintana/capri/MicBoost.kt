package io.github.emmanuelquintana.capri

import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * (1.16, community: "el micrófono de los audífonos casi no se detecta, el del altavoz sí") a headset's microphone (wired or
 * Bluetooth) arrives several times quieter than the phone's own, so her listeners never reached their own thresholds.
 * This only ever turns a too-quiet voice UP, slowly, towards a level her listeners were tuned for: when the voice is already
 * loud enough the gain stays at 1, a drop in level is followed at once (no clipping), and silence / room noise never raises it.
 * Not thread-safe: one instance per capture loop.
 */
class MicBoost(private val maxGain: Double = 8.0, private val frameMs: Int = 100) {
    /** The gain in use now (1.0 = untouched). */
    var gain = 1.0
        private set

    // the loudest recent speech (RMS), forgotten slowly (about 4 s per halving) so a change of mic or distance is followed
    private var envelope = 0.0
    // room noise: it follows the quietest sound, so only what stands out from it counts as a voice
    private var floor = 40.0

    /** Raises [buf] (first [n] samples) in place. Returns the RMS of the sound as it arrived (before the gain). */
    fun apply(buf: ShortArray, n: Int): Double {
        if (n <= 0) return 0.0
        var sq = 0.0
        for (i in 0 until n) { val s = buf[i].toDouble(); sq += s * s }
        val rms = sqrt(sq / n)
        val voice = rms > max(floor * 2.5, MIN_VOICE)
        floor += (rms - floor) * (if (rms < floor) 0.3 else 0.01)
        floor = max(floor, 1.0)
        envelope *= DECAY.pow(frameMs / 100.0)
        if (voice) envelope = max(envelope, rms)
        if (envelope < MIN_VOICE) {
            // nobody spoke for a while: the gain learned stays (forgotten over minutes), so the FIRST words after a quiet
            // moment ("Oye Capri") are already raised, not only what comes after them
            gain = max(1.0, gain * HOLD_DECAY.pow(frameMs / 100.0))
        } else {
            val want = min(maxGain, max(1.0, TARGET_RMS / envelope))
            // louder: down at once; quieter: up slowly (about x1.5 per second)
            gain = if (want < gain) want else min(want, gain * RISE.pow(frameMs / 100.0))
        }
        if (gain > 1.01) {
            for (i in 0 until n) {
                val v = (buf[i] * gain).toInt()
                buf[i] = (if (v > Short.MAX_VALUE) Short.MAX_VALUE.toInt() else if (v < Short.MIN_VALUE) Short.MIN_VALUE.toInt() else v).toShort()
            }
        }
        return rms
    }

    private fun Double.pow(e: Double) = Math.pow(this, e)

    companion object {
        /** The speech level (RMS, 16-bit) her listeners work best with. */
        const val TARGET_RMS = 2200.0
        /** Under this RMS nothing is taken for a voice. */
        const val MIN_VOICE = 60.0
        private const val DECAY = 0.983 // per 100 ms
        private const val RISE = 1.04 // per 100 ms
        private const val HOLD_DECAY = 0.9995 // per 100 ms of silence: half-life of about 2 minutes
    }
}
