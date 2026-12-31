package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class VoiceComposeTest {
    private val names = setOf("ana", "jose", "mama")
    private val prefixes = listOf("hola", "buenos dias", "buenas noches", "feliz cumpleanos")

    @Test fun plainFoldsCaseAccentsAndPunctuation() {
        assertEquals("buenos dias ana", VoiceCompose.plain("¡Buenos días, Ana!"))
        assertEquals("feliz cumpleanos ana", VoiceCompose.plain("Feliz cumpleaños, Ana."))
        assertEquals("hola", VoiceCompose.plain("Hola,"))
    }

    @Test fun greetingThenNameSplits() {
        assertEquals("hola" to "ana", VoiceCompose.splitHi("hola ana", prefixes) { it in names })
        assertEquals("buenos dias" to "jose", VoiceCompose.splitHi("buenos dias jose", prefixes) { it in names })
        assertEquals("feliz cumpleanos" to "mama", VoiceCompose.splitHi("feliz cumpleanos mama", prefixes) { it in names })
    }

    @Test fun longestPrefixWinsAndTheRestMustBeAName() {
        // "buenas noches ana": the longer prefix is the one; "buenas" alone is not a prefix here
        assertEquals("buenas noches" to "ana", VoiceCompose.splitHi("buenas noches ana", prefixes + "buenas") { it in names })
        // "buenos dias ana" with only "buenos" as prefix: "dias ana" is no name, so no split
        assertNull(VoiceCompose.splitHi("buenos dias ana", listOf("buenos"), { it in names }))
    }

    @Test fun notAGreetingPlusNameIsNull() {
        assertNull(VoiceCompose.splitHi("ana", prefixes) { it in names }) // no greeting
        assertNull(VoiceCompose.splitHi("hola", prefixes) { it in names }) // no name
        assertNull(VoiceCompose.splitHi("hola ana perez", prefixes) { it in names }) // not a name clip
        assertNull(VoiceCompose.splitHi("ana hola", prefixes) { it in names }) // name first
        assertNull(VoiceCompose.splitHi("holana", prefixes) { it in names }) // no space between
        assertNull(VoiceCompose.splitHi("", prefixes) { it in names })
        assertNull(VoiceCompose.splitHi("hola ana", listOf(""), { it in names }))
    }
}
