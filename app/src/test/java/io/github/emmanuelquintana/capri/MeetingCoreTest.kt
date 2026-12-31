package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MeetingCoreTest {
    private val full = MeetingCore.WINDOW

    /** A full window of [level] everywhere, with a silent 20 ms frame starting at [at]. */
    private fun window(level: Short, silentAt: Int): ShortArray {
        val pcm = ShortArray(full) { level }
        for (i in silentAt until silentAt + MeetingCore.FRAME) pcm[i] = 0
        return pcm
    }

    @Test fun cutIsTheQuietestFrameOfTheLastThreeSeconds() {
        // the frames of the last 3 s start at full - BACK, every 320 samples: a silent one at a whole frame boundary
        val frame = full - MeetingCore.BACK + 40 * MeetingCore.FRAME
        val cut = MeetingCore.cutAt(window(1000, frame), full)
        assertEquals(frame + MeetingCore.FRAME / 2, cut)
    }

    @Test fun cutNeverLandsBeforeTheLastThreeSeconds() {
        // a silent frame far back (in the first 22 s) must not be chosen: the cut is always inside the last 3 s
        val cut = MeetingCore.cutAt(window(1000, 10 * MeetingCore.FRAME), full)
        assertTrue(cut >= full - MeetingCore.BACK)
        assertTrue(cut < full)
    }

    @Test fun quietestWithNoWholeFrameGivesTheEnd() {
        val pcm = ShortArray(100)
        assertEquals(100, MeetingCore.quietest(pcm, 0, 100))
    }

    @Test fun shortPiecesAreNotWorthWriting() {
        assertTrue(MeetingCore.MIN_PIECE < MeetingCore.WINDOW)
        assertTrue(MeetingCore.WINDOW - MeetingCore.BACK > MeetingCore.MIN_PIECE)
    }

    @Test fun endsAfterThreeHours() {
        assertNull(MeetingCore.endReason(10_799, 0, 80))
        assertEquals("limit", MeetingCore.endReason(10_800, 0, 80))
    }

    @Test fun endsAfterFifteenMinutesOfSilence() {
        assertNull(MeetingCore.endReason(60, 899, 80))
        assertEquals("silence", MeetingCore.endReason(60, 900, 80))
    }

    @Test fun endsWhenTheBatteryIsFiveOrLess() {
        assertEquals("battery", MeetingCore.endReason(60, 0, 5))
        assertEquals("battery", MeetingCore.endReason(60, 0, 0))
        assertNull(MeetingCore.endReason(60, 0, 6))
    }

    @Test fun unknownBatteryNeverEndsIt() {
        assertNull(MeetingCore.endReason(60, 0, -1))
    }

    @Test fun limitWinsOverTheOthers() {
        assertEquals("limit", MeetingCore.endReason(10_800, 900, 1))
    }
}
