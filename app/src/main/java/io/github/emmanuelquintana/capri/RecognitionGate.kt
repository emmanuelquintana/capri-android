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
}
