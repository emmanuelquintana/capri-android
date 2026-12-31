package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Test

/** (1.18) The face the watch draws: only the names it knows, «smug» for anything else. */
class WatchTalkFaceTest {
    @Test fun knownFacesStayAsTheyAre() {
        assertEquals("aside", WatchTalk.cleanFace("aside"))
        assertEquals("love", WatchTalk.cleanFace("love"))
        assertEquals("grin", WatchTalk.cleanFace("grin"))
    }

    @Test fun missingOrUnknownFaceIsSmug() {
        assertEquals("smug", WatchTalk.cleanFace(null))
        assertEquals("smug", WatchTalk.cleanFace(""))
        assertEquals("smug", WatchTalk.cleanFace("angry"))
        assertEquals("smug", WatchTalk.cleanFace("smug\"},\"x\":\"y"))
    }

    @Test fun faceIsTrimmedAndLowerCased() {
        assertEquals("sad", WatchTalk.cleanFace("  SAD "))
    }
}
