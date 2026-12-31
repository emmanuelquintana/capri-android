package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ArriveWatchTest {
    private val h = 60 * 60 * 1000L
    private fun offer(away: Long, last: Long = 0L, now: Long = 10 * h, enabled: Boolean = true, home: Boolean = true, who: Boolean = true, at: Boolean = true) =
        ArriveRules.shouldOffer(enabled, home, who, at, away, last, now)

    @Test fun fingerprintIsStableAndTellsNetworksApart() {
        val a = ArriveRules.fingerprint("192.168.1.1", "192.168.1.40", listOf("8.8.8.8", "1.1.1.1"))
        assertEquals(a, ArriveRules.fingerprint("192.168.1.1", "192.168.1.77", listOf("1.1.1.1", "8.8.8.8")))
        assertNotEquals(a, ArriveRules.fingerprint("192.168.0.1", "192.168.0.40", listOf("8.8.8.8", "1.1.1.1")))
        assertEquals(16, a!!.length)
    }

    @Test fun noRouterAddressMeansNoFingerprint() {
        assertNull(ArriveRules.fingerprint(null, "192.168.1.4", emptyList()))
        assertNull(ArriveRules.fingerprint("  ", "192.168.1.4", emptyList()))
    }

    @Test fun offersAfterBeingAwayLongEnough() {
        assertTrue(offer(away = 5 * h))
        assertFalse(offer(away = 10 * h - 5 * 60 * 1000L)) // 5 minutes: a Wi-Fi hiccup, not a trip
        assertFalse(offer(away = 0L)) // never left
    }

    @Test fun offersOnlyOnceInAWhile() {
        assertFalse(offer(away = 5 * h, last = 8 * h))
        assertTrue(offer(away = 5 * h, last = 3 * h))
    }

    @Test fun neverWithoutTheSwitchTheHomeOrTheContact() {
        assertFalse(offer(away = 5 * h, enabled = false))
        assertFalse(offer(away = 5 * h, home = false))
        assertFalse(offer(away = 5 * h, who = false))
        assertFalse(offer(away = 5 * h, at = false))
    }
}
