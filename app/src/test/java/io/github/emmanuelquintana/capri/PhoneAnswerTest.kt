package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class PhoneAnswerTest {
    @Test fun endsOnceAfterTheLastPiece() {
        val a = PhoneAnswer("answer-1", 0)
        assertEquals("answer-1#0", a.add())
        assertNull(a.done(0)) // (more may come)
        assertEquals("answer-1#1", a.add())
        assertNull(a.close())
        assertEquals("VOICE_FINISHED", a.done(1))
        assertNull(a.done(1))
        assertNull(a.close())
        assertFalse(a.cancel())
    }

    @Test fun anEmptyLastPartEndsItAtOnce() {
        val a = PhoneAnswer("x", 4)
        a.add()
        a.done(4)
        assertEquals("VOICE_FINISHED", a.close())
    }

    @Test fun oneBadPieceDoesNotStopTheRest() {
        val a = PhoneAnswer("x", 0)
        a.add()
        a.add()
        a.close()
        assertNull(a.done(0, ok = false))
        assertEquals("VOICE_FINISHED", a.done(1))
    }

    @Test fun allBadIsAnError() {
        val a = PhoneAnswer("x", 0)
        a.add()
        a.close()
        assertEquals("VOICE_ERROR", a.done(0, ok = false))
    }

    @Test fun olderCallbacksAreIgnored() {
        val a = PhoneAnswer("x", 7)
        a.add()
        a.close()
        assertFalse(a.has(3))
        assertNull(a.done(3))
        assertTrue(a.cancel())
        assertNull(a.done(7))
        assertEquals(12, PhoneAnswer.number("chat#1#12"))
        assertEquals(-1, PhoneAnswer.number("x"))
    }
}
