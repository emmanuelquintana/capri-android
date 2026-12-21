package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.assertEquals
import org.junit.Test

class WhisperFilterTest {
    @Test fun ignoresNonSpeech() {
        for (noise in listOf("[Music]", "(música)", "♪", "...", "Thanks for watching!"))
            assertEquals("", WhisperFilter.clean(noise))
    }
    @Test fun keepsRealCommands() {
        assertEquals("Capri, pon música", WhisperFilter.clean("[Music] Capri, pon música"))
        assertEquals("Stop", WhisperFilter.clean("Stop"))
    }
    @Test fun packIsComplete() {
        val items = ModelPacks.items(ModelPacks.Id.WHISPER)
        assertEquals(listOf("encoder.int8.onnx", "decoder.int8.onnx", "tokens.txt"), items.map { it.savedAs })
        assertEquals(160609290L, items.sumOf { it.bytes })
    }
}
