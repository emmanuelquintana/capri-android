package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NoticeFilterTest {
    @Test fun quietOverridesEveryApp() {
        assertFalse(NoticeFilter.permits("chat.app", true, false, emptySet()))
        assertFalse(NoticeFilter.permits("chat.app", true, true, setOf("chat.app")))
    }
    @Test fun selectionIsExactAndEmptySelectionIsSilent() {
        assertTrue(NoticeFilter.permits("chat.app", false, false, emptySet()))
        assertTrue(NoticeFilter.permits("chat.app", false, true, setOf("chat.app")))
        assertFalse(NoticeFilter.permits("chat.app.extra", false, true, setOf("chat.app")))
        assertFalse(NoticeFilter.permits("chat.app", false, true, emptySet()))
    }
}
