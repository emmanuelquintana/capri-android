package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CallAlertTest {
    @Test fun incomingCallOnAndroid12AndUp() {
        assertTrue(CallAlert.isIncoming("call", 1, 33, fullScreen = false, ongoing = true, chronometer = false))
        assertFalse(CallAlert.isIncoming("call", 2, 33, fullScreen = true, ongoing = true, chronometer = false))
        assertFalse(CallAlert.isIncoming("call", -1, 33, fullScreen = true, ongoing = true, chronometer = false))
    }

    @Test fun incomingCallBeforeAndroid12() {
        assertTrue(CallAlert.isIncoming("call", -1, 28, fullScreen = true, ongoing = false, chronometer = false))
        assertTrue(CallAlert.isIncoming("call", -1, 28, fullScreen = false, ongoing = true, chronometer = false))
        assertFalse(CallAlert.isIncoming("call", -1, 28, fullScreen = false, ongoing = false, chronometer = false))
        assertFalse(CallAlert.isIncoming("call", -1, 28, fullScreen = true, ongoing = true, chronometer = true))
    }

    @Test fun notCallsAndMissedCallsAreNotIncoming() {
        assertFalse(CallAlert.isIncoming("msg", 1, 33, fullScreen = true, ongoing = true, chronometer = false))
        assertFalse(CallAlert.isIncoming(null, 1, 33, fullScreen = true, ongoing = true, chronometer = false))
        assertFalse(CallAlert.isIncoming("missed_call", 1, 33, fullScreen = false, ongoing = false, chronometer = false))
    }

    @Test fun whoIsCalling() {
        assertEquals("Ana López", CallAlert.callWho("  Ana   López ", secret = false))
        assertEquals("", CallAlert.callWho("Ana", secret = true))
        assertEquals("", CallAlert.callWho("", secret = false))
        assertEquals("", CallAlert.callWho("+52 55 1234 5678", secret = false))
        assertEquals("", CallAlert.callWho("5512345678", secret = false))
        assertEquals("Ana 2", CallAlert.callWho("Ana 2", secret = false))
        assertEquals(40, CallAlert.callWho("x".repeat(100), secret = false).length)
    }

    @Test fun linesRotateWithoutRepeating() {
        val lines = listOf("a", "b", "c")
        var last = ""
        val seen = HashSet<String>()
        for (i in 0 until 60) {
            val next = CallAlert.pickCallLine(lines, last) { n -> (i * 7) % n }
            assertTrue(next != last || lines.size == 1)
            seen.add(next)
            last = next
        }
        assertTrue(seen.size >= 2)
        assertEquals("", CallAlert.pickCallLine(emptyList(), "x"))
        assertEquals("only", CallAlert.pickCallLine(listOf("only"), "only"))
    }

    @Test fun repeatOnceOnly() {
        assertTrue(CallAlert.shouldRepeat(1, true))
        assertFalse(CallAlert.shouldRepeat(1, false))
        assertFalse(CallAlert.shouldRepeat(2, true))
    }

    @Test fun packHasEightLinesInEnglishAndSpanish() {
        assertEquals(8, CallAlert.PACK["es"]?.size)
        assertEquals(8, CallAlert.PACK["en"]?.size)
    }
}
