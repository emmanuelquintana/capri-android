package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.*
import org.junit.Test

class RecommendedTest {

    @Test fun bigPhoneGetsParakeetAndAutoSettings() {
        val p = Recommended.compute(ramMb = 12000, cores = 8, sdk = 34, is64Bit = true, veryModest = false, modest = false)
        assertEquals(EngineTier.MAX, p.tier)
        assertEquals(ModelPacks.Id.PARAKEET, p.asr)
        assertEquals("auto", p.perfMode)
        assertEquals("auto", p.motion)
        assertFalse(p.lowEnd)
    }

    @Test fun mediumPhoneGetsParakeet() {
        val p = Recommended.compute(ramMb = 4096, cores = 8, sdk = 31, is64Bit = true, veryModest = false, modest = false)
        assertEquals(EngineTier.MEDIUM, p.tier)
        assertEquals(ModelPacks.Id.PARAKEET, p.asr)
        assertEquals("auto", p.perfMode)
    }

    @Test fun veryModestPhoneGetsWhisperUltraWithMotionOff() {
        val p = Recommended.compute(ramMb = 2048, cores = 4, sdk = 26, is64Bit = false, veryModest = true, modest = true)
        assertEquals(EngineTier.LIGHT, p.tier)
        assertEquals(ModelPacks.Id.WHISPER, p.asr)
        assertEquals("ultra", p.perfMode)
        assertEquals("off", p.motion)
        assertTrue(p.lowEnd)
    }

    @Test fun modestPhoneGetsWhisperLite() {
        val p = Recommended.compute(ramMb = 3072, cores = 8, sdk = 33, is64Bit = true, veryModest = false, modest = true)
        assertEquals(EngineTier.LIGHT, p.tier)
        assertEquals(ModelPacks.Id.WHISPER, p.asr)
        assertEquals("lite", p.perfMode)
        assertEquals("auto", p.motion)
        assertTrue(p.lowEnd)
    }
}
