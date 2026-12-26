package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DownloadNoteTest {
    @Test fun upToDateIsNotAnError() = assertNull(DownloadNote.realError("uptodate"))

    @Test fun realErrorsStay() {
        assertNull(DownloadNote.realError(null))
        assertEquals("sha", DownloadNote.realError("sha"))
        assertEquals("HTTP 416", DownloadNote.realError("HTTP 416"))
    }
}
