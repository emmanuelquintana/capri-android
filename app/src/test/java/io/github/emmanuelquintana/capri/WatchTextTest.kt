package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class WatchTextTest {
    @Test fun shortTextUnchanged() {
        assertEquals("Hola, ¿qué tal?", WatchText.shorten("Hola, ¿qué tal?"))
    }

    @Test fun markdownStripped() {
        assertEquals("Título negrita y código it", WatchText.shorten("## Título\n- **negrita** y `código` _it_"))
    }

    @Test fun newlinesCollapse() {
        assertEquals("uno dos tres", WatchText.shorten("uno\n\ndos   tres\n"))
    }

    @Test fun cutAtSentence() {
        val text = "Primera frase corta. Segunda frase bastante más larga que no cabe en el límite de caracteres."
        assertEquals("Primera frase corta.", WatchText.shorten(text, 30))
    }

    @Test fun decimalIsNotASentenceEnd() {
        assertEquals("Pesa 3.5 kilos y…", WatchText.shorten("Pesa 3.5 kilos y mide mucho más de lo que cabe", 18))
    }

    @Test fun cutAtWordWithEllipsis() {
        assertEquals("uno dos…", WatchText.shorten("uno dos tres cuatro cinco seis", 12))
    }

    @Test fun blankGivesEmpty() {
        assertEquals("", WatchText.shorten("   \n  "))
        assertEquals("", WatchText.shorten(""))
    }
}
