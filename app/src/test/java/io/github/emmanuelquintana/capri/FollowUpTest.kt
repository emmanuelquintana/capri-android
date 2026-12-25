package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class FollowUpTest {
    @Test fun windowLengthFollowsTheSetting() {
        assertEquals(0L, FollowUp.windowMs("off", "hola"))
        assertEquals(5_000L, FollowUp.windowMs("short", "hola"))
        assertEquals(8_000L, FollowUp.windowMs("normal", "hola"))
        assertEquals(12_000L, FollowUp.windowMs("long", "hola"))
        // missing or unknown: the default, normal
        assertEquals(8_000L, FollowUp.windowMs(null, "hola"))
        assertEquals(8_000L, FollowUp.windowMs("bogus", "hola"))
    }

    @Test fun aQuestionAddsFourSeconds() {
        assertEquals(12_000L, FollowUp.windowMs("normal", "¿Qué hora es?"))
        assertEquals(9_000L, FollowUp.windowMs("short", "Son las tres?"))
        assertEquals(0L, FollowUp.windowMs("off", "¿Seguimos?"))
        assertEquals(8_000L, FollowUp.windowMs("normal", "Son las tres."))
    }

    @Test fun opensOnlyAfterAVoiceAnswerToAVoiceRequest() {
        val ok = { FollowUp.answerMs("normal", "Listo.", answer = true, askedByVoice = true, live = false, screenOn = true, restricted = false) }
        assertEquals(8_000L, ok())
        // not an answer (a notice, a reminder, an «event» line)
        assertEquals(0L, FollowUp.answerMs("normal", "Listo.", answer = false, askedByVoice = true, live = false, screenOn = true, restricted = false))
        // not asked by voice (typed in the chat)
        assertEquals(0L, FollowUp.answerMs("normal", "Listo.", answer = true, askedByVoice = false, live = false, screenOn = true, restricted = false))
        // the live call already listens
        assertEquals(0L, FollowUp.answerMs("normal", "Listo.", answer = true, askedByVoice = true, live = true, screenOn = true, restricted = false))
        // screen off
        assertEquals(0L, FollowUp.answerMs("normal", "Listo.", answer = true, askedByVoice = true, live = false, screenOn = false, restricted = false))
        // gamer or saving mode
        assertEquals(0L, FollowUp.answerMs("normal", "Listo.", answer = true, askedByVoice = true, live = false, screenOn = true, restricted = true))
        // the setting off
        assertEquals(0L, FollowUp.answerMs("off", "Listo.", answer = true, askedByVoice = true, live = false, screenOn = true, restricted = false))
    }

    @Test fun aBargeInChangeOpensAtLeastEightSeconds() {
        assertEquals(8_000L, FollowUp.changeMs("off", "Listo.", live = false, screenOn = true, restricted = false))
        assertEquals(8_000L, FollowUp.changeMs("short", "Listo.", live = false, screenOn = true, restricted = false))
        assertEquals(12_000L, FollowUp.changeMs("long", "Listo.", live = false, screenOn = true, restricted = false))
        assertEquals(0L, FollowUp.changeMs("normal", "Listo.", live = true, screenOn = true, restricted = false))
        assertEquals(0L, FollowUp.changeMs("normal", "Listo.", live = false, screenOn = false, restricted = false))
        assertEquals(0L, FollowUp.changeMs("normal", "Listo.", live = false, screenOn = true, restricted = true))
    }

    @Test fun dismissWordsCloseTheWindowInEveryLanguage() {
        val words = listOf("gracias", "nada", "nada más", "eso es todo", "ya", "ok", "vale", "no", "déjalo así",
            "thanks", "thank you", "nothing", "that's all", "merci", "rien", "c'est tout", "obrigado", "só isso",
            "danke", "nichts", "das wars", "grazie", "niente", "basta così", "спасибо", "ничего",
            "cảm ơn", "không có gì", "ありがとう", "なんでもない")
        for (w in words) assertTrue(w, FollowUp.isDismiss(w))
        assertTrue(FollowUp.isDismiss("Gracias!"))
        assertTrue(FollowUp.isDismiss("¡Eso es todo!"))
    }

    @Test fun aLongerSentenceIsNotADismissal() {
        assertFalse(FollowUp.isDismiss("no quiero nada de eso ahora mismo ya"))
        assertFalse(FollowUp.isDismiss("gracias por la receta"))
        assertFalse(FollowUp.isDismiss(""))
    }

    @Test fun acceptsAShortRequestAndRejectsNoise() {
        assertTrue(FollowUp.accepts("qué hora es", "Son las tres."))
        assertFalse(FollowUp.accepts("sí", "Claro."))     // two letters
        assertFalse(FollowUp.accepts("ok", "Claro."))
        assertFalse(FollowUp.accepts("", "Claro."))
    }

    @Test fun acceptsUpToFourteenWords() {
        val fourteen = (1..14).joinToString(" ") { "palabra" }
        val fifteen = (1..15).joinToString(" ") { "palabra" }
        assertTrue(FollowUp.accepts(fourteen, "Claro."))
        assertFalse(FollowUp.accepts(fifteen, "Claro."))
    }

    @Test fun rejectsHerOwnVoiceComingBack() {
        assertFalse(FollowUp.accepts("hola como estas hoy", "Hola, ¿cómo estás hoy, Emma?"))
        assertTrue(FollowUp.accepts("pon música de jazz", "Hola, ¿cómo estás hoy, Emma?"))
    }
}
