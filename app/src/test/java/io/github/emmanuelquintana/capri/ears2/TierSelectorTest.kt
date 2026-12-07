package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.*
import org.junit.Test

class TierSelectorTest {

    @Test fun forcedTierAlwaysWins() {
        assertEquals(EngineTier.LIGHT, TierSelector.pick(16000, true, 36, EngineTier.LIGHT))
        assertEquals(EngineTier.MAX, TierSelector.pick(1000, false, 21, EngineTier.MAX))
    }

    @Test fun maxNeedsEnoughRamOn64BitAndSdk29() {
        assertEquals(EngineTier.MAX, TierSelector.pick(7500, true, 29))
        assertEquals(EngineTier.MEDIUM, TierSelector.pick(7500, true, 28))
        assertEquals(EngineTier.MEDIUM, TierSelector.pick(7499, true, 29))
    }

    @Test fun mediumNeedsEnoughRamOn64Bit() {
        assertEquals(EngineTier.MEDIUM, TierSelector.pick(3500, true, 26))
        assertEquals(EngineTier.LIGHT, TierSelector.pick(3499, true, 26))
        assertEquals(EngineTier.LIGHT, TierSelector.pick(8000, false, 29))
    }

    @Test fun defaultsToLight() {
        assertEquals(EngineTier.LIGHT, TierSelector.pick(2048, true, 33))
    }
}
