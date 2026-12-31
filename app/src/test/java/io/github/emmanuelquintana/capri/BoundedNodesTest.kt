package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

class BoundedNodesTest {
    @Test fun takeReturnsTheNodeOnce() {
        val m = BoundedNodes(5)
        m.put("1", "watch-a")
        assertEquals("watch-a", m.take("1"))
        assertNull(m.take("1"))
    }

    @Test fun unknownIdIsNull() {
        assertNull(BoundedNodes(5).take("nope"))
    }

    @Test fun oldestGoFirstWhenFull() {
        val m = BoundedNodes(2)
        m.put("1", "a")
        m.put("2", "b")
        m.put("3", "c")
        assertNull(m.take("1"))
        assertEquals("b", m.take("2"))
        assertEquals("c", m.take("3"))
    }

    @Test fun askTextIsTrimmedUtf8() {
        assertEquals("¿qué hora es?", WearBridge.askText("  ¿qué hora es?\n".toByteArray(Charsets.UTF_8)))
        assertEquals("", WearBridge.askText(ByteArray(0)))
        assertEquals("", WearBridge.askText("   ".toByteArray(Charsets.UTF_8)))
    }
}
