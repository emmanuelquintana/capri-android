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

    // (1.14.0) static and buzz are not voice, even when they don't clip
    @Test fun rejectsNoiseThatIsNotAVoice() {
        val rnd = java.util.Random(7)
        val staticNoise = FloatArray(24000) { (rnd.nextFloat() * 2f - 1f) * 0.4f }
        assertFalse(VoiceAudioGuard.safe(staticNoise))
        val buzz = FloatArray(24000) { if (it % 2 == 0) 0.3f else -0.3f } // crosses zero every sample
        assertFalse(VoiceAudioGuard.safe(buzz))
        val offCentre = FloatArray(24000) { 0.6f }
        assertFalse(VoiceAudioGuard.safe(offCentre))
        // a voice-like tone, a few hundred hertz at 24 kHz, passes (and so does a quiet room)
        val tone = FloatArray(24000) { (0.4 * Math.sin(2 * Math.PI * 220 * it / 24000.0)).toFloat() }
        assertTrue(VoiceAudioGuard.safe(tone))
        assertTrue(VoiceAudioGuard.safe(FloatArray(24000) { (rnd.nextFloat() - 0.5f) * 0.002f }.also { it[0] = 0.1f }))
        val pcmNoise = ByteArray(48000).also { rnd.nextBytes(it) }
        assertFalse(VoiceAudioGuard.safePcm16(pcmNoise))
    }
}
