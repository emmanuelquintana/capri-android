package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class VoiceSpaceTest {
    private val options = listOf(
        VoiceSpace.Option("q4", 900_000_000, true, false),
        VoiceSpace.Option("q8", 1_300_000_000, true, false),
        VoiceSpace.Option("large", 2_200_000_000, true, false),
        VoiceSpace.Option("too-big", 4_000_000_001, true, false),
    )
    @Test fun picksModelFittingDiskAndReserve() {
        assertNull(VoiceSpace.choose(options, 1_000_000_000))
        assertEquals("q4", VoiceSpace.choose(options, 1_500_000_000)?.id)
        assertEquals("q8", VoiceSpace.choose(options, 2_000_000_000)?.id)
        assertEquals("large", VoiceSpace.choose(options, 9_000_000_000)?.id)
    }
    @Test fun honorsRamAndAlreadyInstalledModel() {
        val candidates = listOf(options[0].copy(installed = true), options[1].copy(fitsRam = false))
        assertEquals("q4", VoiceSpace.choose(candidates, 0)?.id)
        assertNull(VoiceSpace.choose(listOf(options[0].copy(fitsRam = false)), 9_000_000_000))
    }
}
