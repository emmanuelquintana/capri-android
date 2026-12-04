package io.github.emmanuelquintana.capri

import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/** A single producer keeps capture nonblocking; missing sequence numbers mark a discontinuity. */
internal class AudioFrameQueue(capacity: Int, private val onDrop: () -> Unit = {}) {
    data class Frame(val sequence: Long, val samples: ShortArray)

    private val queue = ArrayBlockingQueue<Frame>(capacity)
    private val sequence = AtomicLong()
    private val lost = AtomicLong()

    /** The caller transfers ownership of the array; it must not be reused after this call. */
    fun offer(samples: ShortArray) {
        val frame = Frame(sequence.incrementAndGet(), samples)
        if (!queue.offer(frame)) {
            // Keep current audio rather than letting an overloaded decoder run permanently behind.
            lost.incrementAndGet()
            onDrop()
            queue.poll()
            queue.offer(frame)
        }
    }

    fun poll(timeoutMs: Long): Frame? = queue.poll(timeoutMs, TimeUnit.MILLISECONDS)
    fun dropped(): Long = lost.get()
}
