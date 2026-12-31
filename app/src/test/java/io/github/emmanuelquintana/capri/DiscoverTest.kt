package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DiscoverTest {
    private val order = listOf("a", "b", "c")
    private val w0 = 10L * Discover.WEEK_MS + 1000L // some moment in a week
    private val w1 = w0 + Discover.WEEK_MS

    @Test fun first_pick_is_the_first_one_not_tried() {
        assertEquals("a", Discover.pick(emptySet(), null, 0L, w0, order))
        assertEquals("b", Discover.pick(setOf("a"), null, 0L, w0, order))
    }

    @Test fun the_pick_holds_all_week() {
        assertEquals("a", Discover.pick(emptySet(), "a", Discover.week(w0), w0 + 3 * 24 * 3600 * 1000L, order))
    }

    @Test fun a_new_week_moves_on_even_without_trying_it() {
        val next = Discover.pick(emptySet(), "a", Discover.week(w0), w1, order)
        assertEquals("b", next)
    }

    @Test fun a_tried_pick_is_replaced_at_once() {
        assertEquals("b", Discover.pick(setOf("a"), "a", Discover.week(w0), w0, order))
    }

    @Test fun everything_tried_gives_nothing() {
        assertNull(Discover.pick(setOf("a", "b", "c"), "c", Discover.week(w0), w1, order))
    }

    @Test fun the_last_one_left_is_offered_again_rather_than_nothing() {
        assertEquals("c", Discover.pick(setOf("a", "b"), "c", Discover.week(w0), w1, order))
    }

    @Test fun what_does_not_apply_is_skipped() {
        assertEquals("c", Discover.pick(emptySet(), null, 0L, w0, order) { it == "c" })
    }

    @Test fun weeks_change_every_seven_days() {
        assertNotEquals(Discover.week(w0), Discover.week(w1))
        assertEquals(Discover.week(w0), Discover.week(w0 + 1000L))
    }

    @Test fun the_order_has_no_duplicates_and_counts_tried() {
        assertEquals(Discover.ORDER.size, Discover.ORDER.toSet().size)
        assertEquals(2, Discover.triedCount(setOf("agenda", "lists", "nope")))
        assertTrue(Discover.ORDER.isNotEmpty())
    }
}
