package io.github.emmanuelquintana.capri

import kotlin.math.abs

/**
 * (1.18, «toma notas de la clase / de la reunión») The pure part of MeetingRecorder: where a window of the sound is cut, and
 * when a session ends by itself. No Android in here, so it is tested on the JVM (MeetingCoreTest). The sound is only ever
 * in RAM: these functions look at it, they never keep it.
 */
object MeetingCore {
    const val RATE = 16_000
    /** A window is at most 25 s: what the offline ears take at once (VoiceNote.WINDOW). */
    const val WINDOW = 25 * RATE
    /** The cut is the quietest moment of the last 3 s of a full window (VoiceNote.BACK). */
    const val BACK = 3 * RATE
    /** The quietest place is looked for in 20 ms frames (VoiceNote.quietest). */
    const val FRAME = 320
    /** A last piece shorter than this is not worth writing down. */
    const val MIN_PIECE = RATE
    const val LIMIT_SECONDS = 3 * 60 * 60L
    const val SILENCE_SECONDS = 15 * 60L
    const val BATTERY_STOP = 5

    /** Where to cut a full window of [n] samples: the quietest 20 ms in its last 3 s. Always inside [n - BACK, n). */
    fun cutAt(pcm: ShortArray, n: Int): Int = quietest(pcm, (n - BACK).coerceAtLeast(0), n)

    /** The middle of the quietest 20 ms frame in [a, b). [b] when the range holds no whole frame. */
    fun quietest(pcm: ShortArray, a: Int, b: Int): Int {
        var best = b
        var bestLevel = Long.MAX_VALUE
        var i = a.coerceAtLeast(0)
        while (i + FRAME <= b) {
            var sum = 0L
            for (k in 0 until FRAME) sum += abs(pcm[i + k].toInt())
            if (sum < bestLevel) {
                bestLevel = sum
                best = i + FRAME / 2
            }
            i += FRAME
        }
        return best
    }

    /**
     * Why the session ends by itself, or null: the 3 hours, 15 minutes of silence in a row, or the battery at 5 % or less.
     * [battery] is -1 when Android does not say. [elapsedSeconds] counts the whole session, paused time included.
     */
    fun endReason(elapsedSeconds: Long, silentSeconds: Long, battery: Int): String? = when {
        elapsedSeconds >= LIMIT_SECONDS -> "limit"
        silentSeconds >= SILENCE_SECONDS -> "silence"
        battery in 0..BATTERY_STOP -> "battery"
        else -> null
    }
}
