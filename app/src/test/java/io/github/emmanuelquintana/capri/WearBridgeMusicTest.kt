package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Test

/** (1.18) The watch's music shortcuts: only the five actions reach CapriNotifications.control. */
class WearBridgeMusicTest {
    private fun bytes(s: String) = s.toByteArray(Charsets.UTF_8)

    @Test fun theFiveActionsPass() {
        for (a in listOf("play", "pause", "toggle", "next", "previous")) {
            assertEquals(a, WearBridge.musicAction(bytes(a)))
        }
    }

    @Test fun actionIsTrimmedAndLowerCased() {
        assertEquals("next", WearBridge.musicAction(bytes("  Next\n")))
    }

    @Test fun anythingElseIsEmpty() {
        assertEquals("", WearBridge.musicAction(bytes("rewind")))
        assertEquals("", WearBridge.musicAction(bytes("")))
        assertEquals("", WearBridge.musicAction(ByteArray(0)))
    }
}
