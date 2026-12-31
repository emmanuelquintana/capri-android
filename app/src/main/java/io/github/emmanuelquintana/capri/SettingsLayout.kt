package io.github.emmanuelquintana.capri

/**
 * (1.17) Which settings rows the main menu of Ajustes shows, and in what order. The keys are the groups' keys
 * (see the groups in MainActivity). Nothing is removed: the rows of [advanced] sit under the folded «Avanzado»
 * card, and search and the guided tour still reach them.
 */
object SettingsLayout {
    /** The sections shown first: each inner list is one card, under its heading (voice, AI, screen, phone). */
    val common: List<List<String>> = listOf(
        listOf("voice", "lockscreen"),
        listOf("ai"),
        listOf("her", "screen"),
        listOf("perms")
    )

    /** The rows under the folded «Avanzado» card, in this order. */
    val advanced: List<String> = listOf("persona", "modes", "phone", "player", "news", "home", "watch")

    /** Ayuda: the setup guides and the report. */
    val help: List<String> = listOf("guides", "report")
}
