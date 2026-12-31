package io.github.emmanuelquintana.capri

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

/**
 * (1.17) A guide's step or an onboarding page read aloud with the phone's own voice (TextToSpeech), in the app's language.
 * Only for the languages with no recorded voice of her (CapriVoice.voiceLang == null): in es and en her clip is said
 * instead, and this never speaks there (MainActivity.guideSpeak and OnboardingActivity.listen decide that). The engine
 * starts on the first phrase; stop() silences it when a step is skipped or the guide ends; shutdown() when the screen is destroyed.
 */
class GuideVoice(private val host: Context) {
    private var tts: TextToSpeech? = null
    private var ready = false
    private var failed = false
    private var waiting: String? = null

    fun say(text: String) {
        if (text.isBlank() || failed) return
        waiting = text
        if (tts == null) {
            tts = TextToSpeech(host.applicationContext) { status -> onInit(status) }
            return
        }
        if (ready) tts?.let { play(it) }
    }

    private fun onInit(status: Int) {
        val engine = tts ?: return
        val languageOk = status == TextToSpeech.SUCCESS &&
            engine.setLanguage(Locale.forLanguageTag(Lang.current(host))) >= TextToSpeech.LANG_AVAILABLE
        if (!languageOk) { failed = true; shutdown(); return } // no voice for this language: the guide stays text only
        ready = true
        play(engine)
    }

    private fun play(engine: TextToSpeech) {
        val text = waiting ?: return
        waiting = null
        engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "guide")
    }

    /** Silences what it is saying now, and forgets what it was about to say. */
    fun stop() {
        waiting = null
        tts?.stop()
    }

    fun shutdown() {
        stop()
        tts?.shutdown()
        tts = null
        ready = false
    }
}
