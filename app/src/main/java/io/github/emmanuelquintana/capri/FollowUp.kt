package io.github.emmanuelquintana.capri

/**
 * (1.18) Conversación seguida: after she answers, by voice, a request you made by voice, her ears stay awake for a
 * short window, so what you say next needs no «Capri». One accepted turn per window; nothing loops by itself.
 * Pure Kotlin (no Android), tested on the JVM (FollowUpTest).
 */
object FollowUp {
    /** A window opened by a barge-in CHANGE is never shorter than this, whatever the setting says. */
    const val CHANGE_MIN_MS = 8_000L

    /** Extra time when her last words were a question: she is waiting for you. */
    const val QUESTION_MS = 4_000L

    /** The utterance that goes in the window: at least this many letters, at most this many words. */
    const val MIN_LETTERS = 3
    const val MAX_WORDS = 14

    /** How long the window lasts after her voice finishes, from the setting (`followUp`). Missing or unknown: normal. 0 = off. */
    fun windowMs(setting: String?, lastSpoken: String): Long {
        val base = when (setting) {
            "off" -> return 0L
            "short" -> 5_000L
            "long" -> 12_000L
            else -> 8_000L
        }
        return base + if ('?' in lastSpoken) QUESTION_MS else 0L
    }

    /**
     * The window after an answer her voice has just finished saying: 0 when it does not open. Only for a voice answer to a
     * request made by voice, and never in a live call, with the screen off, or in the gamer or saving mode.
     */
    fun answerMs(setting: String?, lastSpoken: String, answer: Boolean, askedByVoice: Boolean,
                 live: Boolean, screenOn: Boolean, restricted: Boolean): Long {
        if (!answer || !askedByVoice || live || !screenOn || restricted) return 0L
        return windowMs(setting, lastSpoken)
    }

    /** The window after a barge-in CHANGE: at least [CHANGE_MIN_MS], longer when the setting asks for it; 0 in a live call, screen off, or restricted. */
    fun changeMs(setting: String?, lastSpoken: String, live: Boolean, screenOn: Boolean, restricted: Boolean): Long {
        if (live || !screenOn || restricted) return 0L
        return maxOf(CHANGE_MIN_MS, windowMs(setting, lastSpoken))
    }

    /** Words that close the window quietly: thanks, nothing, that's all, ok, no. Whole utterance, at most 4 words. */
    private val DISMISS: Map<String, List<String>> = mapOf(
        "es" to listOf("gracias", "nada", "nada más", "eso es todo", "ya", "ok", "vale", "no", "déjalo así"),
        "en" to listOf("thanks", "thank you", "nothing", "that's all", "ok", "no"),
        "fr" to listOf("merci", "rien", "c'est tout"),
        "pt" to listOf("obrigado", "obrigada", "nada", "só isso"),
        "de" to listOf("danke", "nichts", "das wars"),
        "it" to listOf("grazie", "niente", "basta così"),
        "ru" to listOf("спасибо", "ничего"),
        "vi" to listOf("cảm ơn", "không có gì"),
        "ja" to listOf("ありがとう", "なんでもない"),
    )

    private val DISMISS_ALL: Set<String> = DISMISS.values.flatten().map { BargeIn.normalize(it) }.toSet()

    fun isDismiss(utterance: String): Boolean {
        val text = BargeIn.normalize(utterance)
        return text.isNotEmpty() && text.split(' ').size <= 4 && text in DISMISS_ALL
    }

    /** Text said in the window is a request for her: enough letters, not too long, and not her own voice coming back. */
    fun accepts(heard: String, ownSpoken: String): Boolean {
        if (heard.count { it.isLetter() } < MIN_LETTERS) return false
        if (BargeIn.normalize(heard).split(' ').size > MAX_WORDS) return false
        return !ConversationEcho.resemblesOwnVoice(heard, ownSpoken)
    }
}
