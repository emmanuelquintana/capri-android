package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NeuralAgreementTest {
    @Test fun punctuationAndAccentsDoNotChangeWords() {
        assertTrue(NeuralAgreement.same("Capri, pausa la música", "capri pausa la musica"))
    }
    @Test fun rejectsInventedOrDroppedWords() {
        assertFalse(NeuralAgreement.same("Capri abre Spotify", "Capri abre WhatsApp"))
        assertFalse(NeuralAgreement.same("Capri abre Spotify", "Capri no abre Spotify"))
        assertFalse(NeuralAgreement.same("Capri volumen treinta", "Capri volumen cien"))
        assertFalse(NeuralAgreement.same("", ""))
    }
    @Test fun fastPathRejectsPartialOrParameterizedActions() {
        assertTrue(NeuralAgreement.fast("Oye Capri, pausa la música"))
        assertFalse(NeuralAgreement.fast("Capri, pausa la música mañana"))
        assertFalse(NeuralAgreement.fast("Capri, reproduce Dulce Soledad"))
    }
}
