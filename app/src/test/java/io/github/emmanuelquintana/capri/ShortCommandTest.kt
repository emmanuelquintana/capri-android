package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ShortCommandTest {
    @Test fun shortKnownCommandsAreQuick() {
        assertTrue(Ears.shortCommand("oye capri pon música"))
        assertTrue(Ears.shortCommand("Capri, sube el volumen"))
        assertTrue(Ears.shortCommand("hey capri what time is it"))
        assertTrue(Ears.shortCommand("Capri, abre WhatsApp"))
    }

    @Test fun freeSpeechAndHalfSentencesWait() {
        assertFalse(Ears.shortCommand("oye capri"))
        assertFalse(Ears.shortCommand("capri cuéntame qué hiciste hoy"))
        assertFalse(Ears.shortCommand("capri pon música de"))
        assertFalse(Ears.shortCommand("capri abre el chat y dime cuál es la capital de Francia hoy"))
        assertFalse(Ears.shortCommand("pon música"))
    }
}
