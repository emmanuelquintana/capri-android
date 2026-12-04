package io.github.emmanuelquintana.capri

import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** Single producer, single consumer. Overflow invalidates the entire neural turn. */
internal class NeuralFrameBuffer(capacity: Int) {
    private val frames = ArrayBlockingQueue<ShortArray>(capacity)
    private val closed = AtomicBoolean(false)
    private val cancelled = AtomicBoolean(false)

    fun offer(samples: ShortArray): Boolean {
        if (closed.get() || cancelled.get()) return false
        if (frames.offer(samples)) return true
        cancel()
        return false
    }

    fun cancel() { cancelled.set(true); frames.clear() }
    fun finish() { closed.set(true) }
    fun isCancelled(): Boolean = cancelled.get()
    fun shouldStop(): Boolean = cancelled.get() || (closed.get() && frames.isEmpty())
    fun poll(timeoutMs: Long): ShortArray? = frames.poll(timeoutMs, TimeUnit.MILLISECONDS)
}
