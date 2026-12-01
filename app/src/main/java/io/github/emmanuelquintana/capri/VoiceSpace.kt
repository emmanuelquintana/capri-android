package io.github.emmanuelquintana.capri

/** Choose a model by disk and memory budgets without deleting or replacing user files. */
internal object VoiceSpace {
    private const val MAX_PACKAGE = 4_000_000_000L
    private const val RESERVE = 512L * 1024 * 1024
    data class Option(val id: String, val bytes: Long, val fitsRam: Boolean, val installed: Boolean)
    fun choose(options: List<Option>, free: Long): Option? {
        val eligible = options.filter { it.fitsRam && it.bytes in 1..MAX_PACKAGE }
        // Prefer the user's already verified installation, without requiring space for a second copy.
        eligible.firstOrNull { it.installed }?.let { return it }
        return eligible.lastOrNull { free >= it.bytes && free - it.bytes >= RESERVE }
    }
}
