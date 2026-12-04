package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class NeuralFrameBufferTest {
    @Test fun finishDrainsAudioAndRejectsNewFrames() {
        val queue = NeuralFrameBuffer(2)
        assertTrue(queue.offer(shortArrayOf(1)))
        queue.finish()
        assertFalse(queue.offer(shortArrayOf(2)))
        assertFalse(queue.shouldStop())
        assertArrayEquals(shortArrayOf(1), queue.poll(0))
        assertTrue(queue.shouldStop())
    }

    @Test fun overloadInvalidatesWholeTurnInsteadOfYieldingTruncatedAudio() {
        val queue = NeuralFrameBuffer(1)
        assertTrue(queue.offer(shortArrayOf(1)))
        assertFalse(queue.offer(shortArrayOf(2)))
        assertTrue(queue.isCancelled())
        assertTrue(queue.shouldStop())
        assertNull(queue.poll(0))
    }
}
