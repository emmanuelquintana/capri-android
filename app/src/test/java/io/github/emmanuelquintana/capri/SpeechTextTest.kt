package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class SpeechTextTest {
    @Test fun thousandsAreOneNumber() {
        assertEquals("Son 1234 pesos", SpeechText.numbers("Son 1.234 pesos", "es-MX"))
        assertEquals("It costs 1234567 dollars", SpeechText.numbers("It costs 1,234,567 dollars", "en"))
        assertEquals("12345 km", SpeechText.numbers("12 345 km", "fr"))
    }
    @Test fun decimalsStay() {
        assertEquals("Mide 3,5 metros", SpeechText.numbers("Mide 3,5 metros", "es"))
        assertEquals("Pi is 3.14159", SpeechText.numbers("Pi is 3.14159", "en"))
        assertEquals("v1.13.7", SpeechText.numbers("v1.13.7", "es"))
    }
    @Test fun sentencesDontCutNumbers() {
        assertEquals(listOf("Cuesta 2.50 euros.", "Gracias!"), SpeechText.sentences("Cuesta 2.50 euros. Gracias!"))
        assertEquals(listOf("¿Qué hora es?", "Son las 3.5 horas."), SpeechText.sentences("¿Qué hora es? Son las 3.5 horas."))
    }
}
