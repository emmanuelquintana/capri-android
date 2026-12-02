package io.github.emmanuelquintana.capri

import java.text.Normalizer

/** A conservative text check supplements, but cannot replace, acoustic echo cancellation. */
internal object ConversationEcho {
    private fun words(text: String): List<String> = Normalizer.normalize(text.lowercase(), Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").split(Regex("[^\\p{L}\\p{N}]+"))
        .filter { it.length >= 2 }
    fun mayInterrupt(enabled: Boolean, echoActive: Boolean, elapsedMs: Long, heard: String, spoken: String): Boolean =
        enabled && echoActive && elapsedMs >= 750 && heard.count { it.isLetterOrDigit() } >= 3 && !resemblesOwnVoice(heard, spoken)

    fun resemblesOwnVoice(heard: String, spoken: String): Boolean {
        val input = words(heard)
        if (input.size < 3) return false
        val output = words(spoken).toSet()
        return input.count { it in output } * 5 >= input.size * 4
    }
}
