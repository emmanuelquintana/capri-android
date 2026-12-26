package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class SettingsLayoutTest {
    private val all: List<String> = SettingsLayout.common.flatten() + SettingsLayout.advanced + SettingsLayout.help

    @Test fun noKeyTwice() {
        assertEquals(all.size, all.toSet().size)
    }

    @Test fun nothingRemoved() {
        val original = listOf("voice", "ai", "persona", "her", "screen", "modes", "perms", "phone", "player", "news", "home", "guides", "report")
        assertEquals(original.sorted(), all.sorted())
    }

    @Test fun advancedHoldsTheRarelyUsedRows() {
        assertTrue(SettingsLayout.advanced.containsAll(listOf("persona", "modes", "phone", "player", "news", "home")))
        assertEquals(6, SettingsLayout.advanced.size)
    }
}
