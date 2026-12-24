package io.github.emmanuelquintana.capri

/**
 * One answer said by the phone's own voice, in pieces that may arrive while her AI is still writing: which utterances
 * ("id#n") are still to be heard, and its end, told once, after the last one and when no more are coming.
 * [first] is the number of its first piece: numbers never repeat, so a late callback of an older answer is ignored.
 */
class PhoneAnswer(val id: String, private val first: Int) {
    /** The number the next piece takes. */
    var next = first
        private set
    private val pending = mutableSetOf<Int>()
    private var closed = false
    private var heard = 0
    private var ended = false

    /** A new piece: its utterance id. */
    fun add(): String {
        pending += next
        return "$id#${next++}"
    }

    fun isFirst(n: Int) = n == first

    /** Whether that utterance is one of this answer's still to be heard. */
    fun has(n: Int) = !ended && n in pending

    /** No more pieces are coming. The end's state, when it's now. */
    fun close(): String? {
        closed = true
        return finish()
    }

    /** That piece was said ([ok]) or failed (the rest goes on). The end's state, when it's now. */
    fun done(n: Int, ok: Boolean = true): String? {
        if (ended || !pending.remove(n)) return null
        if (ok) heard++
        return finish()
    }

    /** Stopped: true the first time (and nothing else of it counts). */
    fun cancel(): Boolean {
        if (ended) return false
        ended = true
        pending.clear()
        return true
    }

    private fun finish(): String? {
        if (ended || !closed || pending.isNotEmpty()) return null
        ended = true
        return if (heard > 0) "VOICE_FINISHED" else "VOICE_ERROR"
    }

    companion object {
        /** The number in an utterance id "id#n" (-1: none). */
        fun number(utterance: String) = utterance.substringAfterLast('#', "").toIntOrNull() ?: -1
    }
}
