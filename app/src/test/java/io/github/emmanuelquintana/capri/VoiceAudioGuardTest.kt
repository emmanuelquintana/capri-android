package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test
import java.io.ByteArrayInputStream

class VoiceAudioGuardTest {
    @Test fun acceptsSilenceAndOrdinarySpeechPeaks() {
        assertTrue(VoiceAudioGuard.safe(floatArrayOf(0f, 0.2f, -0.4f, 1f, 0f, 0f, 0f, 0f, 0f, 0f)))
        assertTrue(VoiceAudioGuard.safe(FloatArray(100)))
    }

    @Test fun rejectsCorruptOrSeverelyClippedSamples() {
        assertFalse(VoiceAudioGuard.safe(floatArrayOf()))
        assertFalse(VoiceAudioGuard.safe(floatArrayOf(Float.NaN)))
        assertFalse(VoiceAudioGuard.safe(floatArrayOf(Float.POSITIVE_INFINITY)))
        assertFalse(VoiceAudioGuard.safe(floatArrayOf(1.3f)))
        assertFalse(VoiceAudioGuard.safe(FloatArray(100) { 1f }))
    }

    @Test fun pcm16ChecksAlignmentClippingBoundsAndCancellation() {
        val valid = ByteArray(200) // silence is safe, including an initial pause
        assertArrayEquals(valid, VoiceAudioGuard.readPcm16(ByteArrayInputStream(valid), 200) { true })
        assertNull(VoiceAudioGuard.readPcm16(ByteArrayInputStream(valid), 200) { false })
        assertFalse(VoiceAudioGuard.safePcm16(byteArrayOf(1)))
        assertFalse(VoiceAudioGuard.safePcm16("RIFF".toByteArray()))
        assertFalse(VoiceAudioGuard.safePcm16("{\"error\":1}".toByteArray()))
        assertFalse(VoiceAudioGuard.safePcm16(ByteArray(200) { if (it % 2 == 0) -1 else 127 }))
        assertThrows(IllegalArgumentException::class.java) {
            VoiceAudioGuard.readPcm16(ByteArrayInputStream(valid), 100) { true }
        }
    }
}
