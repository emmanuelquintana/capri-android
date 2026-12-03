package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.sin

class CloudEarTest {
    private fun pcm(seconds: Double, amp: Int, tone: Boolean = true, noise: Int = 0): ByteArray {
        val n = (seconds * 16_000).toInt()
        val b = ByteBuffer.allocate(n * 2).order(ByteOrder.LITTLE_ENDIAN)
        val rnd = java.util.Random(7)
        for (i in 0 until n) {
            val v = (if (tone) amp * sin(2 * PI * 220 * i / 16_000) else 0.0) + (if (noise > 0) rnd.nextGaussian() * noise else 0.0)
            b.putShort(v.toInt().toShort())
        }
        return b.array()
    }

    @Test fun silenceAndRoomNoiseAreNotSpeech() {
        assertFalse(CloudEar.hasSpeech(pcm(3.0, 0, tone = false)))
        assertFalse(CloudEar.hasSpeech(pcm(3.0, 0, tone = false, noise = 90)))
        assertFalse(CloudEar.hasSpeech(pcm(0.2, 3000)))
    }

    @Test fun aVoiceOverTheNoiseIsSpeech() {
        val room = pcm(1.0, 0, tone = false, noise = 40)
        val voice = pcm(1.5, 4000, noise = 40)
        assertTrue(CloudEar.hasSpeech(room + voice))
    }

    @Test fun loopsAndTheOwnPromptAreDiscarded() {
        assertNull(CloudEar.clean("alarma alarma alarma alarma", emptyList(), "es", 3000))
        assertNull(CloudEar.clean("Apaga la linterna. Apaga la linterna.", emptyList(), "es", 3000))
        assertNull(CloudEar.clean("vida limón apaga vida limón apaga", emptyList(), "es", 3000))
        assertNull(CloudEar.clean("Oye Capri.", emptyList(), "es", 1500))
        assertNull(CloudEar.clean("Subtítulos por la comunidad de Amara.org", emptyList(), "es", 1500))
    }

    @Test fun realRequestsStillPass() {
        assertEquals("Capri, apaga la linterna", CloudEar.clean("Capri, apaga la linterna", emptyList(), "es", 2500))
        assertEquals("Capri, ¿qué hora es?", CloudEar.clean("Capri, ¿qué hora es?", emptyList(), "es", 2000))
        assertEquals("no no no, te dije que no", CloudEar.clean("no no no, te dije que no", emptyList(), "es", 3000))
    }

    @Test fun loopDetector() {
        assertTrue(CloudEar.looping("a b a b".split(" ")))
        assertFalse(CloudEar.looping("abre spotify".split(" ")))
        assertFalse(CloudEar.looping("hola hola".split(" ")))
    }
}
