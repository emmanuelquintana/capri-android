package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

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
}
