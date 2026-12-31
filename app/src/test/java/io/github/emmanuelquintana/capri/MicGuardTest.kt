package io.github.emmanuelquintana.capri

import android.media.AudioManager
import org.junit.Assert.*
import org.junit.Test

class MicGuardTest {
    private val comm = AudioManager.MODE_IN_COMMUNICATION

    @Test fun communicationRightAfterHerOwnCaptureIsNotACall() {
        assertFalse(MicGuard.foreignCall(comm, ownOpenedAt = 10_000, now = 10_300))
        assertFalse(MicGuard.foreignCall(comm, ownOpenedAt = 10_000, now = 10_000 + MicGuard.OWN_GRACE_MS))
    }

    @Test fun communicationLongAfterOrWithoutHerCaptureIsACall() {
        assertTrue(MicGuard.foreignCall(comm, ownOpenedAt = 10_000, now = 10_000 + MicGuard.OWN_GRACE_MS + 1))
        assertTrue(MicGuard.foreignCall(comm, ownOpenedAt = 0, now = 500)) // never opened one
        assertTrue(MicGuard.foreignCall(comm, ownOpenedAt = 20_000, now = 10_000)) // a clock that went back
    }

    @Test fun aRealPhoneCallIsAlwaysACallEvenRightAfterHerCapture() {
        for (m in listOf(AudioManager.MODE_IN_CALL, AudioManager.MODE_RINGTONE)) assertTrue(MicGuard.foreignCall(m, 10_000, 10_100))
    }

    @Test fun normalModeIsNeverACall() {
        assertFalse(MicGuard.foreignCall(AudioManager.MODE_NORMAL, 0, 0))
        assertFalse(MicGuard.foreignCall(AudioManager.MODE_NORMAL, 10_000, 10_100))
    }

    /** The loop of the report: she opens the call-type mic, the phone says «communication», she used to let go and reopen. */
    @Test fun herOwnCallTypeMicDoesNotMakeHerLetGoOfIt() {
        var opened = 0L
        var lets = 0
        var now = 1_000L
        repeat(5) {
            opened = now // she opens the capture (MicGuard.noteOwnCapture)
            now += 20 // the phone flips to communication a moment later
            if (MicGuard.foreignCall(comm, opened, now)) lets++ // old behaviour: every time
            now += 1_500
        }
        assertEquals(0, lets)
    }
}
