package io.github.emmanuelquintana.capri

/**
 * (1.18) «Capri en tu reloj»: her answer as a notification the watch can show. Pure Kotlin (no Android here),
 * so it can be tested on the JVM.
 *
 * - Markdown marks go: headings' «#», a bullet's leading «- », and the * _ ` marks.
 * - Line breaks and runs of spaces become one space.
 * - Longer than max: cut after the last sentence end (. ! ? …) that fits, else at the last space and «…».
 */
object WatchText {
    private val HEADING = Regex("^\\s*#{1,6}\\s*")
    private val BULLET = Regex("^\\s*-\\s+")
    private val MARKS = Regex("[*_`]")
    private val SPACES = Regex("\\s+")
    private const val ELLIPSIS = '…'
    private const val SENTENCE_ENDS = ".!?…"

    fun shorten(text: String, max: Int = 300): String {
        if (text.isBlank()) return ""
        val flat = text.lines()
            .map { it.replace(HEADING, "").replace(BULLET, "") }
            .joinToString(" ")
            .replace(MARKS, "")
            .replace(SPACES, " ")
            .trim()
        if (flat.length <= max) return flat
        if (max <= 1) return ELLIPSIS.toString()

        // the last sentence end that fits, when a space (or the end) follows it: «3.5» is not a sentence end
        val head = flat.substring(0, max)
        val end = head.indexOfLast { SENTENCE_ENDS.indexOf(it) >= 0 }
        if (end >= 0 && (end + 1 >= flat.length || flat[end + 1] == ' ')) return flat.substring(0, end + 1)

        // else the last word that fits, with room for the ellipsis
        val room = flat.substring(0, max - 1)
        val space = room.lastIndexOf(' ')
        return if (space > 0) room.substring(0, space).trimEnd() + ELLIPSIS else room + ELLIPSIS
    }
}
