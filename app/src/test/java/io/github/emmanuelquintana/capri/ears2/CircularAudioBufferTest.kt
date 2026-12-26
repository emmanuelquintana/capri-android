package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.*
import org.junit.Test

class CircularAudioBufferTest {

    private fun shorts(vararg values: Int) = ShortArray(values.size) { values[it].toShort() }

    @Test fun utteranceDoesNotReplayThePreviousOrderOrReadTheNextOne() {
        val buf = CircularAudioBuffer(8)
        buf.write(shorts(1, 2, 3, 4, 5, 6, 7, 8), 8)
        assertArrayEquals(shorts(3, 4, 5, 6), buf.utterance(2, 6, 8, 2))
        assertArrayEquals(shorts(5, 6), buf.utterance(2, 6, 0, 2))
        buf.write(shorts(9, 10, 11, 12), 4)
        assertTrue(buf.utterance(2, 6, 8, 2).isEmpty())
    }

    @Test fun wrapAroundKeepsOnlyTheNewestSamples() {
        val buf = CircularAudioBuffer(4)
        buf.write(shorts(1, 2, 3), 3)
        buf.write(shorts(4, 5, 6), 3)
        assertEquals(6L, buf.totalWritten())
        assertArrayEquals(shorts(3, 4, 5, 6), buf.readRange(0, 6))
    }

    @Test fun writeLargerThanCapacityKeepsTheTail() {
        val buf = CircularAudioBuffer(3)
        buf.write(shorts(1, 2, 3, 4, 5), 5)
        assertEquals(5L, buf.totalWritten())
        assertArrayEquals(shorts(3, 4, 5), buf.readRange(0, 5))
    }

    @Test fun writeClampsLenAndNeverThrows() {
        val buf = CircularAudioBuffer(4)
        buf.write(shorts(1, 2), 10)
        buf.write(shorts(3, 4, 5), -1)
        buf.write(shorts(6, 7, 8), 2)
        assertEquals(4L, buf.totalWritten())
        assertArrayEquals(shorts(1, 2, 6, 7), buf.readRange(0, 10))
    }

    @Test fun readRangeReturnsOnlyWhatIsStillHeld() {
        val buf = CircularAudioBuffer(4)
        buf.write(shorts(1, 2, 3, 4, 5, 6), 6) // retenidas: muestras 2..5 (valores 3, 4, 5, 6)
        assertArrayEquals(shorts(), buf.readRange(0, 2))
        assertArrayEquals(shorts(3), buf.readRange(0, 3))
        assertArrayEquals(shorts(5, 6), buf.readRange(4, 100))
        assertArrayEquals(shorts(), buf.readRange(6, 6))
    }

    @Test fun lastMillisReturnsTheTailAtTheGivenRate() {
        val buf = CircularAudioBuffer(10)
        buf.write(ShortArray(10) { (it + 1).toShort() }, 10)
        assertArrayEquals(shorts(8, 9, 10), buf.lastMillis(3, 1000))
        assertArrayEquals(shorts(), buf.lastMillis(0, 1000))
    }

    @Test fun lastMillisDefaultsTo16kHzAndClampsToHeldAudio() {
        val buf = CircularAudioBuffer(32_000)
        buf.write(ShortArray(32_000) { (it % 1000).toShort() }, 32_000)
        val last = buf.lastMillis(500)
        assertEquals(8_000, last.size)
        assertEquals(999.toShort(), last.last())
        assertEquals(32_000, buf.lastMillis(5_000).size)
    }
}
