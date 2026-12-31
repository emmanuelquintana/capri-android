package io.github.emmanuelquintana.capri

import io.github.emmanuelquintana.voice.MAX_PACK_CLIPS
import org.junit.Assert.assertTrue
import org.junit.Test

/** «Fail requirements» when downloading her voice: the pack reader refused packs of more than 900 phrases. */
class VoicePackLimitTest {
    @Test fun theReaderIsNotTheOldLimit() = assertTrue(MAX_PACK_CLIPS > 1200)
}
