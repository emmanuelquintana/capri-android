package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.*
import org.junit.Test

class VadGateTest {

    @Test fun speechStartsOnlyAfterMinSpeechIsHeld() {
        val vad = VadGate() // minSpeechMs 120, fotogramas de 32 ms: el cuarto fotograma (128 ms) inicia
        assertEquals(VadEvent.None, vad.feed(0.9f))
        assertEquals(VadEvent.None, vad.feed(0.9f))
        assertEquals(VadEvent.None, vad.feed(0.9f))
        assertEquals(VadEvent.SpeechStart, vad.feed(0.9f))
    }

    @Test fun speechEndsAfterSilenceAndReportsSpeechDuration() {
        val vad = VadGate()
        vad.setEndSilenceMs(64)
        repeat(3) { assertEquals(VadEvent.None, vad.feed(0.9f)) }
        assertEquals(VadEvent.SpeechStart, vad.feed(0.9f)) // 128 ms de voz
        assertEquals(VadEvent.None, vad.feed(0.9f)) // 160 ms
        assertEquals(VadEvent.None, vad.feed(0.1f))
        assertEquals(VadEvent.SpeechEnd(160), vad.feed(0.1f))
    }

    @Test fun defaultEndSilenceIs700ms() {
        val vad = VadGate()
        repeat(4) { vad.feed(0.9f) }
        repeat(21) { assertEquals(VadEvent.None, vad.feed(0.1f)) } // 672 ms: aún no
        assertTrue(vad.feed(0.1f) is VadEvent.SpeechEnd) // 704 ms
    }

    @Test fun probabilityBetweenThresholdsKeepsSpeechGoing() {
        val vad = VadGate()
        repeat(4) { vad.feed(0.9f) }
        repeat(30) { assertEquals(VadEvent.None, vad.feed(0.4f)) }
    }

    @Test fun shortBlipIsIgnored() {
        val vad = VadGate()
        repeat(3) { assertEquals(VadEvent.None, vad.feed(0.9f)) } // 96 ms, menos de 120
        assertEquals(VadEvent.None, vad.feed(0.1f))
        repeat(20) { assertEquals(VadEvent.None, vad.feed(0.1f)) }
    }

    @Test fun resetReturnsToSilence() {
        val vad = VadGate()
        repeat(4) { vad.feed(0.9f) }
        vad.reset()
        repeat(30) { assertEquals(VadEvent.None, vad.feed(0.1f)) }
    }
}
