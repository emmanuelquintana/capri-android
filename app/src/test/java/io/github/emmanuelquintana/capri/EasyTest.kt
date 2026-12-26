package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EasyTest {
    @Test fun letters_are_bigger_only_when_on() {
        assertEquals(15f, Easy.scaled(15f, false), 0.001f)
        assertEquals(19.5f, Easy.scaled(15f, true), 0.001f)
    }

    @Test fun targets_get_taller_only_when_on() {
        assertEquals(48, Easy.taller(48, false))
        assertEquals(60, Easy.taller(48, true))
    }

    @Test fun bar_keeps_chat_home_and_settings() {
        assertEquals(listOf(0, 1, 2, 3, 4), Easy.barSlots(false))
        assertEquals(listOf(0, 1, 4), Easy.barSlots(true))
    }

    @Test fun home_hides_the_extras_only_in_easy_mode() {
        for (b in Easy.HOME_HIDDEN) {
            assertTrue(Easy.homeKeeps(b, false))
            assertFalse(Easy.homeKeeps(b, true))
        }
        assertTrue(Easy.homeKeeps("start", true))
        assertTrue(Easy.homeKeeps("updates", true))
        assertTrue(Easy.homeKeeps("something-new", true))
    }
}
