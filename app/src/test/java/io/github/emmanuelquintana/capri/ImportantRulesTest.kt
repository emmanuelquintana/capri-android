package io.github.emmanuelquintana.capri

import io.github.emmanuelquintana.capri.ImportantRules.Decision
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ImportantRulesTest {
    @Test fun aNameMatchesTheSameNameWithEmojiAndAccents() {
        assertTrue(ImportantRules.matches("Mamá ❤️", listOf("mi mamá")))
        assertTrue(ImportantRules.matches("MAMÁ", listOf("mamá")))
        assertEquals("mama", ImportantRules.cleanName("mi mamá"))
    }

    @Test fun aNameMatchesTheSamePersonInAnotherLanguage() {
        assertTrue(ImportantRules.matches("Mom", listOf("mamá")))
        assertTrue(ImportantRules.matches("Papa", listOf("mi papá")))
        assertTrue(ImportantRules.matches("お母さん", listOf("母")))
        assertFalse(ImportantRules.matches("Mom", listOf("papá")))
    }

    @Test fun aNameMatchesWholeWordsOnly() {
        assertTrue(ImportantRules.matches("Juan Pérez", listOf("juan")))
        assertFalse(ImportantRules.matches("Juana", listOf("juan")))
        assertFalse(ImportantRules.matches("Banana", listOf("ana")))
        assertFalse(ImportantRules.matches("Mariana", listOf("ana")))
        assertTrue(ImportantRules.matches("Ana", listOf("Ana")))
    }

    @Test fun aNoNameOrNoSenderMatchesNothing() {
        assertFalse(ImportantRules.matches("", listOf("ana")))
        assertFalse(ImportantRules.matches("   ", listOf("ana")))
        assertFalse(ImportantRules.matches("Ana", listOf("", "  ")))
        assertFalse(ImportantRules.matches("Ana", emptyList()))
    }

    @Test fun cleanNameDropsPossessivesAndArticles() {
        assertEquals("hermano", ImportantRules.cleanName("a mi hermano"))
        assertEquals("juan", ImportantRules.cleanName("de Juan"))
        assertEquals("母", ImportantRules.cleanName("私の母"))
        assertEquals("mi", ImportantRules.cleanName("mi"))
        assertEquals("", ImportantRules.cleanName("   "))
        assertTrue(ImportantRules.cleanName("x".repeat(80)).length <= 40)
    }

    @Test fun aGroupChatIsMatchedByTheSenderOfItsMessage() {
        // the conversation is the group's name; the person who wrote is the sender
        val who = listOf("Familia Quintana", "Mamá")
        assertEquals(Decision.ANNOUNCE, ImportantRules.decide(true, true, who, listOf("mamá")))
        assertEquals(Decision.HOLD, ImportantRules.decide(true, true, listOf("Familia Quintana", "Tío"), listOf("mamá")))
        // a group's name alone is never a person
        assertEquals(Decision.HOLD, ImportantRules.decide(true, true, listOf("Juan"), listOf("mamá")))
    }

    @Test fun decideGivesAnnounceHoldOrPass() {
        val mom = listOf("mamá")
        assertEquals(Decision.PASS, ImportantRules.decide(false, true, listOf("Mamá"), mom))
        assertEquals(Decision.PASS, ImportantRules.decide(true, false, listOf("Mamá"), mom))
        assertEquals(Decision.PASS, ImportantRules.decide(true, true, listOf("Mamá"), emptyList()))
        assertEquals(Decision.ANNOUNCE, ImportantRules.decide(true, true, listOf("Mamá ❤️"), mom))
        assertEquals(Decision.HOLD, ImportantRules.decide(true, true, listOf("Ana"), mom))
    }

    @Test fun normalizeKeepsLettersAndDigitsOnly() {
        assertEquals("mama 2", ImportantRules.normalize("Mamá 😀 2!"))
        assertEquals("お母さん", ImportantRules.normalize("お母さん!"))
    }
}
