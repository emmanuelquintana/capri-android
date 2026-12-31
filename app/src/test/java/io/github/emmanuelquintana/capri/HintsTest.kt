package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class HintsTest {
    private val hour = 3600L * 1000L
    private val start = 1_000_000L

    private fun ctx(
        menu: Boolean = true,
        size: Boolean = false,
        ears: Boolean = false,
        notify: Boolean = false,
        search: Boolean = false
    ) = Hints.Ctx(menuOk = menu, sizeAsked = size, earsOn = ears, notifyMissing = notify, searchSeen = search)

    @Test fun nothingBefore24Hours() {
        assertNull(Hints.pick(emptySet(), start, 0L, start + 24 * hour - 1, ctx()))
        assertNull(Hints.pick(emptySet(), start, 0L, start, ctx()))
    }

    @Test fun firstCallRecordsNothing() {
        assertNull(Hints.pick(emptySet(), 0L, 0L, start + 100 * hour, ctx()))
    }

    @Test fun firstAfter24HoursIsMenu() {
        assertEquals("menu", Hints.pick(emptySet(), start, 0L, start + 24 * hour, ctx()))
    }

    @Test fun twentyHourSpacing() {
        val now = start + 48 * hour
        assertNull(Hints.pick(emptySet(), start, now - 20 * hour + 1, now, ctx()))
        assertEquals("menu", Hints.pick(emptySet(), start, now - 20 * hour, now, ctx()))
    }

    @Test fun seenAreSkipped() {
        val now = start + 48 * hour
        assertEquals("size", Hints.pick(setOf("menu"), start, 0L, now, ctx()))
        assertEquals("search", Hints.pick(setOf("menu", "size", "ears", "notify"), start, 0L, now, ctx()))
    }

    @Test fun sizeSkippedWhenAsked() {
        val now = start + 48 * hour
        assertEquals("ears", Hints.pick(setOf("menu"), start, 0L, now, ctx(size = true)))
    }

    @Test fun earsSkippedWhenOn() {
        val now = start + 48 * hour
        assertEquals("notify", Hints.pick(setOf("menu", "size"), start, 0L, now, ctx(ears = true, notify = true)))
    }

    @Test fun menuSkippedWithoutOverlay() {
        val now = start + 48 * hour
        assertEquals("size", Hints.pick(emptySet(), start, 0L, now, ctx(menu = false)))
    }

    @Test fun notifyOnlyWhenMissing() {
        val now = start + 48 * hour
        val seen = setOf("menu", "size", "ears")
        assertNull(Hints.pick(seen, start, 0L, now, ctx(notify = false, search = true)))
        assertEquals("notify", Hints.pick(seen, start, 0L, now, ctx(notify = true, search = true)))
    }

    @Test fun nullWhenEverythingSeen() {
        val now = start + 48 * hour
        val all = setOf("menu", "size", "ears", "notify", "search")
        assertNull(Hints.pick(all, start, 0L, now, ctx(notify = true)))
    }
}
