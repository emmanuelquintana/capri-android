package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LockScreenTest {
    @Test fun holdsBackYourThingsOnlyWhenOnAndLocked() {
        assertTrue(LockScreenRules.blocks(true, true))
        assertFalse(LockScreenRules.blocks(false, true)) // off: nothing changes from before
        assertFalse(LockScreenRules.blocks(true, false)) // unlocked phone: all as always
        assertFalse(LockScreenRules.blocks(false, false))
    }

    @Test fun herScreenOpensOnlyWhenAllowedAndCalled() {
        assertTrue(LockScreenRules.opens(true, true, true, always = false, calledByName = true))
        assertTrue(LockScreenRules.opens(true, true, true, always = true, calledByName = false))
        assertFalse(LockScreenRules.opens(true, true, true, always = false, calledByName = false))
        assertFalse(LockScreenRules.opens(false, true, true, always = true, calledByName = true))
        assertFalse(LockScreenRules.opens(true, false, true, always = true, calledByName = true))
        assertFalse(LockScreenRules.opens(true, true, false, always = true, calledByName = true)) // no «mostrar sobre otras apps»
    }

    @Test fun shownTextIsOneShortLine() {
        assertEquals("hola mundo", LockScreenRules.shown("  hola \n mundo  "))
        assertEquals("", LockScreenRules.shown("   "))
        val long = LockScreenRules.shown("a".repeat(500))
        assertEquals(LockScreenRules.SHOWN_MAX, long.length)
        assertTrue(long.endsWith("…"))
    }
}
