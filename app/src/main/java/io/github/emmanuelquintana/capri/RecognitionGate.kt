package io.github.emmanuelquintana.capri

import java.util.concurrent.atomic.AtomicLong

/** Keeps ambient speech local and makes results from superseded utterances inert. */
internal class RecognitionGate {
    private val generation = AtomicLong()

    fun begin(named: Boolean, activeSession: Boolean): Long? {
        if (!named && !activeSession) return null
        return generation.incrementAndGet()
    }

    fun isCurrent(token: Long): Boolean = generation.get() == token

    fun cancel() { generation.incrementAndGet() }

    companion object {
        private val wakePrefix = Regex("(?i)(?:oye|hey|hola|hi|hello|ok|okay|salut|ola)?")
        fun isNameOnly(normalized: String, name: Regex): Boolean {
            val match = name.find(normalized) ?: return false
            val punctuation = charArrayOf(' ', ',', '.', '!', '?', '、', '。', '！', '？', '¿', '¡')
            val before = normalized.substring(0, match.range.first).trim(*punctuation)
            val after = normalized.substring(match.range.last + 1).trim(*punctuation)
            return wakePrefix.matches(before) && after.isEmpty()
        }
    }
}

/** A single platform recognizer session; terminal callbacks consume its token once. */
internal class RecognitionEpoch {
    private var generation = 0L
    private var active = 0L

    @Synchronized fun begin(): Long {
        generation++
        active = generation
        return active
    }

    @Synchronized fun isCurrent(token: Long): Boolean = token != 0L && active == token

    @Synchronized fun finish(token: Long): Boolean {
        if (!isCurrent(token)) return false
        active = 0L
        return true
    }

    @Synchronized fun cancel() { active = 0L }
}
