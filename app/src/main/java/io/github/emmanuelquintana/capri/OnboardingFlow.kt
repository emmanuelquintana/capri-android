package io.github.emmanuelquintana.capri

/**
 * (1.17) The order of her welcome, as page numbers: 0 boot, 1 name, 2 her AI, 3 her voice (Fish), 4 permissions,
 * 5 size, 6 ready. The line you meet is [flow]: the free AI works with no key, so the AI page is off the line. It is
 * reached only from the ready page («Poner mi propia IA o clave», [aiDetour]) or opened alone from Ajustes (EXTRA_ONLY).
 * Pure Kotlin, no Android: OnboardingFlowTest checks it.
 */
object OnboardingFlow {
    /** The pages in the order you meet them: boot, name, size, voice, permissions, ready. */
    val flow = intArrayOf(0, 1, 5, 3, 4, 6)

    /** The page after [i] in the line. A page that is not in the line goes to the next number. */
    fun after(i: Int): Int {
        val k = flow.indexOf(i)
        return if (k >= 0 && k + 1 < flow.size) flow[k + 1] else i + 1
    }

    /** The page before [i] (Back). The AI page goes back to the ready page when it was opened from there, else to the name page. -1 before the first page. */
    fun before(i: Int, aiDetour: Boolean = false): Int {
        if (i == 2) return if (aiDetour) 6 else 1
        val k = flow.indexOf(i)
        return when {
            k > 0 -> flow[k - 1]
            k == 0 -> -1
            else -> i - 1
        }
    }

    /** Where the AI page leads once her AI is set (or skipped): back to the ready page if it was opened from there, else on to her voice. */
    fun afterAi(aiDetour: Boolean): Int = if (aiDetour) 6 else 3

    /**
     * The place of page [i] in the steps bar (0 = the first segment). A page off the line (the AI page) sits after the
     * page before it in the line; opened from the ready page it sits at the last segment.
     */
    fun position(i: Int, aiDetour: Boolean = false): Int {
        if (i == 2 && aiDetour) return flow.size - 1
        val k = flow.indexOf(i)
        if (k >= 0) return k
        return flow.indexOfLast { it < i }.coerceAtLeast(0)
    }
}
