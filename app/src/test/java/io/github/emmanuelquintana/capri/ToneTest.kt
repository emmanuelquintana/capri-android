package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class ToneTest {
    @Test fun cuesAreFishBrackets() {
        assertEquals("[scared] ", Tone.cue("scared"))
        assertEquals("[whispering] ", Tone.cue("whisper"))
        assertEquals("[excited] ", Tone.cue(" Excited "))
    }
    @Test fun noToneNoCue() {
        assertEquals("", Tone.cue(""))
        assertEquals("", Tone.cue("furious"))
    }
    @Test fun speeds() {
        assertEquals(0.88, Tone.speed("sad"), 0.0001)
        assertEquals(1.1, Tone.speed("excited"), 0.0001)
        assertEquals(1.0, Tone.speed(""), 0.0001)
        assertEquals(1.0, Tone.speed("unknown"), 0.0001)
    }
}
