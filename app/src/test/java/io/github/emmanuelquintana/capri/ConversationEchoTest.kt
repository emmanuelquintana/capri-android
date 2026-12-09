package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class ConversationEchoTest {
    @Test fun requiresAnActiveEffectAndAUserStartedSession() {
        assertFalse(ConversationEcho.mayInterrupt(false, true, 2000, "detente", "hola"))
        assertFalse(ConversationEcho.mayInterrupt(true, false, 2000, "detente", "hola"))
        assertFalse(ConversationEcho.mayInterrupt(true, true, 300, "detente", "hola"))
        assertFalse(ConversationEcho.mayInterrupt(true, true, 1000, "si", "hola"))
        assertFalse(ConversationEcho.mayInterrupt(true, true, 1000, "hola como estas hoy", "hola como estas hoy Emma"))
        assertTrue(ConversationEcho.mayInterrupt(true, true, 1000, "detente", "hola como estas"))
    }
    @Test fun catchesLongOverlappingSpeechWithoutBlockingShortAnswers() {
        assertTrue(ConversationEcho.resemblesOwnVoice("hola como estas hoy", "Hola, ¿cómo estás hoy, Emma?"))
        assertFalse(ConversationEcho.resemblesOwnVoice("detente necesito preguntarte algo", "Hola, ¿cómo estás hoy, Emma?"))
        assertFalse(ConversationEcho.resemblesOwnVoice("sí", "sí, claro"))
    }
}
