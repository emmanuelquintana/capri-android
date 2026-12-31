package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class UtteranceTrackerTest {

    /** Alimenta el tracker fotograma a fotograma y guarda las capturas con su índice de fotograma. */
    private class Feeder(private val tracker: UtteranceTracker) {
        var index = 0
        val captures = mutableListOf<Pair<Int, UtteranceTracker.Cmd.Capture>>()

        fun feed(frames: Int, speech: Boolean, awake: Boolean = false, keywordAt: Int = -1, keyword: String = "capri") {
            repeat(frames) {
                val kw = if (index == keywordAt) keyword else null
                val cmd = tracker.feed(speech, kw, awake)
                if (cmd is UtteranceTracker.Cmd.Capture) captures += index to cmd
                index++
            }
        }
    }

    @Test
    fun delayedKeywordInTrailingSilenceStillCapturesOnce() {
        for (delay in listOf(0, 10, 21)) {
            val feeder = Feeder(UtteranceTracker())
            feeder.feed(50, true)
            feeder.feed(120, false, keywordAt = 50 + delay)
            val (at, cmd) = feeder.captures.single()
            assertEquals(71, at)
            assertEquals("capri", cmd.keyword)
        }
    }

    @Test
    fun aWakeWithNoSpeechCannotTriggerAtTheMusicLimit() {
        val feeder = Feeder(UtteranceTracker(maxUtteranceMs = 4500))
        feeder.feed(250, false, keywordAt = 120)
        assertTrue(feeder.captures.isEmpty())
    }

    @Test
    fun ambientSpeechWithoutKeywordNeverCaptures() {
        val feeder = Feeder(UtteranceTracker())
        repeat(30) {
            feeder.feed(frames = 10, speech = true)
            feeder.feed(frames = 10, speech = false)
        }
        assertTrue(feeder.captures.isEmpty())
    }

    @Test
    fun keywordDuringSpeechThenSilenceCapturesOnce() {
        val feeder = Feeder(UtteranceTracker())
        // voz de 50 fotogramas (1,6 s) con la palabra en el fotograma 10, luego 30 fotogramas de silencio
        feeder.feed(frames = 50, speech = true, keywordAt = 10)
        feeder.feed(frames = 30, speech = false)

        assertEquals(1, feeder.captures.size)
        val (at, cmd) = feeder.captures.single()
        assertEquals("capri", cmd.keyword)
        assertTrue("framesAgo ${cmd.framesAgo} debe cubrir la voz", cmd.framesAgo >= 50)
        // la captura sale al cumplirse 700 ms de silencio (22 fotogramas), en el fotograma 71
        assertEquals(71, at)
        assertEquals(71, cmd.framesAgo)
    }

    @Test
    fun keywordWithoutSpeechGivesUpAfterThreeSeconds() {
        val feeder = Feeder(UtteranceTracker())
        feeder.feed(frames = 1, speech = false, keywordAt = 0)
        feeder.feed(frames = 300, speech = false)
        assertTrue(feeder.captures.isEmpty())

        // rendida, vuelve a reposo: voz sin palabra no captura, pero una palabra nueva sí
        feeder.feed(frames = 40, speech = true)
        feeder.feed(frames = 30, speech = false)
        assertTrue(feeder.captures.isEmpty())

        feeder.feed(frames = 40, speech = true, keywordAt = feeder.index + 5)
        feeder.feed(frames = 30, speech = false)
        assertEquals(1, feeder.captures.size)
        assertEquals("capri", feeder.captures.single().second.keyword)
    }

    @Test
    fun awakeCapturesOneSecondUtteranceAndIgnoresBlip() {
        val feeder = Feeder(UtteranceTracker())
        // blip de 100 ms (3 fotogramas) seguido de silencio: se descarta
        feeder.feed(frames = 3, speech = true, awake = true)
        feeder.feed(frames = 30, speech = false, awake = true)
        assertTrue(feeder.captures.isEmpty())

        // frase de 1 s seguida de silencio: una captura sin palabra clave
        feeder.feed(frames = 32, speech = true, awake = true)
        feeder.feed(frames = 30, speech = false, awake = true)
        assertEquals(1, feeder.captures.size)
        assertEquals(null, feeder.captures.single().second.keyword)
    }

    @Test
    fun maxUtteranceCutsAt14Seconds() {
        val feeder = Feeder(UtteranceTracker())
        // voz continua desde el fotograma 0, con la palabra al principio: corta a los 14 s (438 fotogramas)
        feeder.feed(frames = 500, speech = true, keywordAt = 0)

        assertEquals(1, feeder.captures.size)
        val (at, cmd) = feeder.captures.single()
        assertEquals(438, at)
        assertEquals(438, cmd.framesAgo)
        assertEquals("capri", cmd.keyword)
    }

    @Test
    fun maxUtteranceCutsAt6SecondsWhenSetForMusic() {
        val tracker = UtteranceTracker()
        tracker.setMaxUtteranceMs(6000)
        val feeder = Feeder(tracker)
        // voz continua con la palabra al principio (música sonando): corta a los 6 s (188 fotogramas, 6016 ms)
        feeder.feed(frames = 500, speech = true, keywordAt = 0)

        assertEquals(1, feeder.captures.size)
        val (at, cmd) = feeder.captures.single()
        assertEquals(188, at)
        assertEquals(188, cmd.framesAgo)
        assertEquals("capri", cmd.keyword)
    }

    @Test
    fun resetClearsArmedKeyword() {
        val tracker = UtteranceTracker()
        val feeder = Feeder(tracker)
        feeder.feed(frames = 20, speech = true, keywordAt = 0)
        tracker.reset()
        // sin reset, el silencio de abajo cerraría la captura armada; con reset no debe salir nada
        feeder.index = 0
        feeder.feed(frames = 100, speech = false)
        assertTrue(feeder.captures.isEmpty())
    }
}
