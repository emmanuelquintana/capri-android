package io.github.emmanuelquintana.capri.ears2

/** Whisper puede etiquetar el silencio como música o transcribir créditos. */
internal object WhisperFilter {
    private val tags = Regex("""\[[^]]*]|\([^)]*\)|[♫♪]""")
    private val credits = Regex("""(?i)^(?:thanks? (?:you )?for watching|thank you for watching|gracias por ver (?:el|este) video|subtítulos por .*)[.! ]*$""")

    fun clean(raw: String): String {
        val text = tags.replace(raw, " ").trim()
        if (text.none { it.isLetterOrDigit() } || credits.matches(text)) return ""
        return text
    }
}
