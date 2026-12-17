package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.sin

class MicBoostTest {
    private fun tone(rms: Double, n: Int = 1600): ShortArray {
        val amp = rms * Math.sqrt(2.0)
        return ShortArray(n) { (amp * sin(it * 0.3)).toInt().toShort() }
    }
    private fun rmsOf(b: ShortArray): Double = Math.sqrt(b.sumOf { it.toDouble() * it } / b.size)

    @Test fun quietVoiceIsRaisedStepByStep() {
        val boost = MicBoost()
        var last = 0.0
        repeat(80) { val b = tone(250.0); boost.apply(b, b.size); last = rmsOf(b) }
        assertTrue("got $last", last > 1200)
        assertTrue(boost.gain > 4.0)
    }

    @Test fun loudVoiceIsLeftAlone() {
        val boost = MicBoost()
        repeat(30) { val b = tone(3500.0); boost.apply(b, b.size) }
        assertEquals(1.0, boost.gain, 0.001)
    }

    @Test fun roomNoiseNeverRaisesTheGain() {
        val boost = MicBoost()
        repeat(100) { val b = tone(30.0); boost.apply(b, b.size) }
        assertEquals(1.0, boost.gain, 0.001)
    }

    @Test fun loudAfterQuietDropsAtOnce() {
        val boost = MicBoost()
        repeat(80) { val b = tone(250.0); boost.apply(b, b.size) }
        val b = tone(6000.0)
        boost.apply(b, b.size)
        assertTrue(boost.gain < 1.5)
    }

    @Test fun neverOverflows() {
        val boost = MicBoost()
        repeat(80) { val b = tone(250.0); boost.apply(b, b.size) }
        val b = ShortArray(1600) { 30000 }
        boost.apply(b, b.size)
        assertTrue(b.all { it in Short.MIN_VALUE..Short.MAX_VALUE })
    }

    @Test fun gainIsHeldThroughSilence() {
        val boost = MicBoost()
        repeat(80) { val b = tone(250.0); boost.apply(b, b.size) }
        val learned = boost.gain
        repeat(400) { val b = tone(5.0); boost.apply(b, b.size) } // 40 s of a quiet room
        assertTrue("held ${boost.gain} of $learned", boost.gain > learned * 0.8)
        val first = tone(250.0)
        boost.apply(first, first.size)
        assertTrue("first words ${rmsOf(first)}", rmsOf(first) > 1000)
    }
}
