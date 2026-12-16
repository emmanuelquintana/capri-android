package io.github.emmanuelquintana.capri

/**
 * (1.16.0) The feeling her voice can carry: JS sends `tone` with a voice:say (scared, sad, happy, excited, bored,
 * calm, angry, whisper). Fish Audio reads the bracket cue at the start of each sentence; the speed is a small change
 * on top of your own voice speed. Anything else, or empty, means no tone: no cue, speed 1.0.
 */
object Tone {
    private val cues = mapOf(
        "scared" to "[scared] ",
        "sad" to "[sad] ",
        "happy" to "[happy] ",
        "excited" to "[excited] ",
        "bored" to "[bored] ",
        "calm" to "[calm] ",
        "angry" to "[angry] ",
        "whisper" to "[whispering] "
    )

    private val speeds = mapOf(
        "scared" to 0.92,
        "sad" to 0.88,
        "bored" to 0.9,
        "happy" to 1.06,
        "excited" to 1.1,
        "whisper" to 0.95,
        "angry" to 1.04,
        "calm" to 0.95
    )

    /** The Fish S2 cue for [tone] (with its trailing space), or "" when there is none. */
    fun cue(tone: String): String = cues[tone.trim().lowercase()] ?: ""

    /** The speed multiplier for [tone]; 1.0 when there is none. */
    fun speed(tone: String): Double = speeds[tone.trim().lowercase()] ?: 1.0
}
