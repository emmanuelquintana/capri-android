package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class SizePickerTest {
    @Test fun nearestPicksTheClosestOption() {
        assertEquals(0.6, SizeMath.nearest(0.58), 1e-9)
        assertEquals(0.35, SizeMath.nearest(0.1), 1e-9)
        assertEquals(1.0, SizeMath.nearest(2.0), 1e-9)
        assertEquals(0.6, SizeMath.nearest(0.7), 1e-9)
    }

    @Test fun heightFractionIsHerShareOfTheScreenAndIsClamped() {
        assertEquals(0.315, SizeMath.heightFraction(0.6, 800.0), 1e-9) // 420 * 0.6 / 800
        assertEquals(1.0, SizeMath.heightFraction(1.0, 300.0), 1e-9) // taller than the screen: 100%
        assertEquals(0.05, SizeMath.heightFraction(0.1, 2000.0), 1e-9) // tiny: 5%
    }

    @Test fun sameSizeTolerates2Hundredths() {
        assertTrue(SizeMath.sameSize(0.6, 0.61))
        assertFalse(SizeMath.sameSize(0.6, 0.63))
        assertFalse(SizeMath.sameSize(0.6, 0.45))
    }
}
