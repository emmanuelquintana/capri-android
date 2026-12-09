package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class RecognitionGateTest {
    @Test fun ambientSpeechDoesNotStartASession() {
        val gate = RecognitionGate()
        assertNull(gate.begin(named = false, activeSession = false))
    }

    @Test fun wakeAndExplicitConversationCanStartSessions() {
        val gate = RecognitionGate()
        val wake = gate.begin(named = true, activeSession = false)!!
        assertTrue(gate.isCurrent(wake))
        val followUp = gate.begin(named = false, activeSession = true)!!
        assertFalse(gate.isCurrent(wake))
        assertTrue(gate.isCurrent(followUp))
    }

    @Test fun stoppingRejectsLateResults() {
        val gate = RecognitionGate()
        val token = gate.begin(named = true, activeSession = false)!!
        gate.cancel()
        assertFalse(gate.isCurrent(token))
    }

    @Test fun ambientSpeechDoesNotCancelAnActiveRequest() {
        val gate = RecognitionGate()
        val token = gate.begin(named = true, activeSession = false)!!
        assertNull(gate.begin(named = false, activeSession = false))
        assertTrue(gate.isCurrent(token))
    }

    @Test fun wakePhraseMustNotContainACommandOnEitherSide() {
        val name = Regex("\\bcapri\\b")
        for (phrase in listOf("capri", "oye capri", "hey, capri!", "hola capri"))
            assertTrue(phrase, RecognitionGate.isNameOnly(phrase, name))
        for (phrase in listOf("apaga la luz, capri", "capri apaga la luz", "hey capri pon musica", "no es capri"))
            assertFalse(phrase, RecognitionGate.isNameOnly(phrase, name))
    }
}
