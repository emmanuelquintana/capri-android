package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WearBridgeOpenPhoneTest {
    @Test fun failedAskWithCapriOffTellsTheWatchToOpenThePhone() {
        assertTrue(WearBridge.needsOpenPhone(running = false, failed = true))
    }

    @Test fun failedAskWhileCapriRunsDoesNotBlameThePhone() {
        assertFalse(WearBridge.needsOpenPhone(running = true, failed = true))
    }

    @Test fun successfulAskSendsNothing() {
        assertFalse(WearBridge.needsOpenPhone(running = false, failed = false))
        assertFalse(WearBridge.needsOpenPhone(running = true, failed = false))
    }
}
