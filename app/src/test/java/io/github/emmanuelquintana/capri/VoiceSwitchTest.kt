package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** 1.18.2: «Oye Capri» no longer bounces back in silence when Android won't show the microphone prompt. */
class VoiceSwitchTest {
    @Test fun blockedWhenAskedBeforeAndNoRationale() = assertTrue(Permissions.isBlocked(askedBefore = true, rationale = false))
    @Test fun notBlockedTheFirstTime() = assertFalse(Permissions.isBlocked(askedBefore = false, rationale = false))
    @Test fun notBlockedWhileAndroidStillExplains() = assertFalse(Permissions.isBlocked(askedBefore = true, rationale = true))
}
