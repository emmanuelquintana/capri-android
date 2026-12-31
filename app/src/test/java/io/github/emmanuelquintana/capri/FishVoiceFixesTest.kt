package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test

/** 1.18.2: the cloud voice adding words of its own, and an account copy switching her cloud voice off. */
class FishVoiceFixesTest {
    private fun pcm(seconds: Double) = ByteArray((seconds * 24_000).toInt() * 2)

    @Test fun normalReadingIsNotTooLong() {
        val text = "Hola, ¿cómo estás hoy? Te cuento que ya terminé"
        assertFalse(VoiceAudioGuard.runsLong(pcm(3.5), text, 1.0, 24_000))
        assertFalse(VoiceAudioGuard.runsLong(pcm(4.5), text, 0.8, 24_000)) // slower, with pauses
    }

    @Test fun addedSentenceMakesItTooLong() {
        val text = "Hola, ¿cómo estás hoy?"
        // 2 s of her text + ~4 s of invented sentence
        assertTrue(VoiceAudioGuard.runsLong(pcm(7.0), text, 1.0, 24_000))
    }

    @Test fun numbersAcronymsAndPausesAreNotMistakenForInventions() {
        // «1,234,567 pesos» is read as words: about 9 s
        assertFalse(VoiceAudioGuard.runsLong(pcm(6.0), "1,234,567 pesos", 1.0, 24_000))
        // «NASA y la ONU» spelled: a few seconds
        assertFalse(VoiceAudioGuard.runsLong(pcm(3.0), "NASA y ONU", 1.0, 24_000))
        // many pauses
        assertFalse(VoiceAudioGuard.runsLong(pcm(5.5), "Bueno... pues... sí, claro, ahora; vamos.", 1.0, 24_000))
        // slow speed
        assertFalse(VoiceAudioGuard.runsLong(pcm(6.0), "Te veo mañana en la tarde, ¿sí?", 0.6, 24_000))
        // English
        assertFalse(VoiceAudioGuard.runsLong(pcm(3.2), "I will see you tomorrow afternoon, okay?", 1.0, 24_000))
    }

    @Test fun japaneseAndChineseAreLeftAlone() {
        assertFalse(VoiceAudioGuard.runsLong(pcm(20.0), "今日はいい天気ですね", 1.0, 24_000))
        assertFalse(VoiceAudioGuard.runsLong(pcm(20.0), "你好，很高兴见到你", 1.0, 24_000))
    }

    @Test fun nothingToSayIsNeverTooLong() {
        assertFalse(VoiceAudioGuard.runsLong(pcm(9.0), "...", 1.0, 24_000))
    }

    @Test fun accountCopyDoesNotSwitchOffHerCloudVoiceHere() {
        assertTrue(Account.keepLocalFish("prefs.fish", "on", true, "true"))
        assertTrue(Account.keepLocalFish("prefs.fish", "provider", true, "fish"))
        assertTrue(Account.keepLocalFish("prefs.fish", "model", true, "s2.1-pro-free"))
        assertTrue(Account.keepLocalFish("prefs.fish", "voice", true, "abc123"))
    }

    @Test fun newPhoneWithoutKeyStillGetsYourChoices() {
        assertFalse(Account.keepLocalFish("prefs.fish", "on", false, ""))
        assertFalse(Account.keepLocalFish("prefs.fish", "provider", false, ""))
        assertFalse(Account.keepLocalFish("prefs.fish", "voice", true, ""))
        assertFalse(Account.keepLocalFish("prefs.music", "on", true, "x"))
    }
}
