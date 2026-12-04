package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class AudioFrameQueueTest {
    @Test fun framesStayOrderedWhenConsumerKeepsUp() {
        val queue = AudioFrameQueue(2)
        queue.offer(shortArrayOf(1))
        queue.offer(shortArrayOf(2))
        assertEquals(1L, queue.poll(0)!!.sequence)
        assertEquals(2L, queue.poll(0)!!.sequence)
        assertNull(queue.poll(0))
    }

    @Test fun overflowKeepsRecentAudioAndMakesLossVisible() {
        var invalidated = 0
        val queue = AudioFrameQueue(2) { invalidated++ }
        queue.offer(shortArrayOf(1))
        queue.offer(shortArrayOf(2))
        queue.offer(shortArrayOf(3))
        assertEquals(1L, queue.dropped())
        assertEquals(1, invalidated)
        assertEquals(2L, queue.poll(0)!!.sequence)
        assertEquals(3L, queue.poll(0)!!.sequence)
    }

    @Test fun fullQueueDoesNotBlockTheAudioProducer() {
        val queue = AudioFrameQueue(1)
        queue.offer(shortArrayOf(1))
        val producer = java.util.concurrent.Executors.newSingleThreadExecutor()
        try {
            producer.submit { queue.offer(shortArrayOf(2)) }.get(1, java.util.concurrent.TimeUnit.SECONDS)
            assertEquals(1L, queue.dropped())
            assertEquals(2L, queue.poll(0)!!.sequence)
        } finally {
            producer.shutdownNow()
        }
    }
}
