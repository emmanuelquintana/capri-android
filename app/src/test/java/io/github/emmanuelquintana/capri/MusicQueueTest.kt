package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class MusicQueueTest {
    private val library = listOf("a", "b", "c", "d").map { MusicLibrary.Track(it, it, "uri:$it") }
    @Test fun nextUsesChosenOrderAndNeverEscapesList() {
        val queue = listOf("c", "a", "d")
        assertEquals("a", MusicQueue.next(library, queue, "c", 1)?.id)
        assertEquals("c", MusicQueue.next(library, queue, "a", -1)?.id)
        assertNull(MusicQueue.next(library, queue, "d", 1))
        assertNull(MusicQueue.next(library, queue, "b", 1))
    }
    @Test fun missingTracksAreSkippedAndAllUsesLibraryOrder() {
        assertEquals("d", MusicQueue.next(library, listOf("a", "deleted", "d"), "a", 1)?.id)
        assertEquals("b", MusicQueue.next(library, null, "a", 1)?.id)
        assertNull(MusicQueue.next(library, null, "a", -1))
    }
}
