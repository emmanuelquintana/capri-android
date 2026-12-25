package io.github.emmanuelquintana.capri

import io.github.emmanuelquintana.capri.BargeIn.Kind
import org.junit.Assert.*
import org.junit.Test

class BargeInTest {
    private val spoken = "hola como estas, te cuento lo que pediste"

    @Test fun nothingBeforeSixHundredMilliseconds() {
        assertEquals(Kind.NONE, BargeIn.classify("para", spoken, 599))
        assertEquals(Kind.STOP, BargeIn.classify("para", spoken, 600))
    }

    @Test fun everyLanguageStopPhraseIsObeyed() {
        for ((lang, phrases) in BargeIn.STOP) for (p in phrases) {
            assertEquals("$lang: $p", Kind.STOP, BargeIn.classify(p, spoken, 1_000))
        }
    }

    @Test fun everyLanguageChangePhraseIsObeyed() {
        for ((lang, phrases) in BargeIn.CHANGE) for (p in phrases) {
            assertEquals("$lang: $p", Kind.CHANGE, BargeIn.classify(p, spoken, 1_000))
        }
    }

    @Test fun punctuationAndAccentsDoNotMatter() {
        assertEquals(Kind.CHANGE, BargeIn.classify("¡ESPÉRA!", spoken, 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("Stop!", "hello there friend", 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("Tais-toi", "bonjour", 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("Стоп", "привет", 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("Dừng lại!", "xin chào", 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("止めて", "はい", 1_000))
        assertEquals(Kind.CHANGE, BargeIn.classify("ちょっと待って", "はい", 1_000))
    }

    @Test fun aFragmentOfAPhraseIsNotACommand() {
        assertEquals(Kind.NONE, BargeIn.classify("para mí", spoken, 1_000))
        assertEquals(Kind.NONE, BargeIn.classify("espera un momento", spoken, 1_000))
        assertEquals(Kind.NONE, BargeIn.classify("ya no", spoken, 1_000))
        assertEquals(Kind.NONE, BargeIn.classify("", spoken, 1_000))
        assertEquals(Kind.NONE, BargeIn.classify("   ", spoken, 1_000))
    }

    @Test fun moreThanFourWordsIsNotACommand() {
        assertEquals(Kind.NONE, BargeIn.classify("por favor para de hablar ahora mismo", spoken, 1_000))
    }

    @Test fun aPhraseInsideHerOwnWordsIsHerEcho() {
        assertEquals(Kind.NONE, BargeIn.classify("para", "bueno, para ti es facil", 1_000))
        assertEquals(Kind.NONE, BargeIn.classify("ya", "ya casi termino", 1_000))
        assertEquals(Kind.NONE, BargeIn.classify("espera", "espera un momento, por favor", 1_000))
        // a word that only sits inside another word is not her echo
        assertEquals(Kind.STOP, BargeIn.classify("para", "puedes parar cuando quieras", 1_000))
        // Japanese has no spaces: her words containing it are the echo
        assertEquals(Kind.NONE, BargeIn.classify("やめて", "はい、やめて下さい", 1_000))
    }

    @Test fun herNameFirstIsAlwaysObeyed() {
        assertEquals(Kind.STOP, BargeIn.classify("Capri, para", spoken, 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("Capri para", "bueno, para ti", 1_000))
        assertEquals(Kind.CHANGE, BargeIn.classify("Capri espera", spoken, 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("капри стоп", spoken, 1_000))
        assertEquals(Kind.STOP, BargeIn.classify("カプリ、やめて", spoken, 1_000))
        // her name alone is not a command here: that is the name path
        assertEquals(Kind.NONE, BargeIn.classify("Capri", spoken, 1_000))
    }
}
