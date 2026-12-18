package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.AudioAttributes
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import org.json.JSONObject
import java.util.Locale

/**
 * (1.16.3, Tu recap) Your name, said on the recap's first slide right after her recorded phrase (PageActivity queues
 * it). Who says it, in this order:
 *  1. the cloud voice (FishVoice: Fish Audio or ElevenLabs, with your own key), when it's set up and online. It doesn't
 *     need to be her answers' voice, nor her service (CapriService) to be running;
 *  2. her voice on the phone (CapriNeural), when it's installed and ready for that language (es, en);
 *  3. the phone's text-to-speech (TextToSpeech) in the app's language.
 * A failure goes to Diag and on to the next one. Only the name is said here, never the rest of the recap. Main thread only.
 */
object RecapName {
    private const val ID = "recap-name"
    private val main = Handler(Looper.getMainLooper())

    private var seq = 0          // the name wanted now: an older one that ends late is dropped
    private var engine = ""      // "fish", "neural" or "tts" while the name is being said
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var ttsWant: (() -> Unit)? = null

    /** Says [name] now, in [lang] (the app's code: es, en, fr…), instead of a name still being said. */
    fun say(c: Context, name: String, lang: String) {
        val app = c.applicationContext
        cancel()
        val text = name.trim().take(40)
        if (text.isEmpty()) return
        val my = ++seq
        if (FishVoice.usable(app, lang)) {
            engine = "fish"
            FishVoice.speak(app, ID, text, lang, CapriNeural.Events { state, extra -> onEvent(app, my, "fish", text, lang, state, extra) })
        } else {
            localVoice(app, my, text, lang)
        }
    }

    /** Whatever name is being said stops now (the next slide, pause, close, or the 🔇). Main thread only. */
    fun cancel() {
        seq++
        when (engine) {
            "fish" -> runCatching { FishVoice.cancel() }
            "neural" -> runCatching { CapriNeural.cancel() }
            "tts" -> runCatching { tts?.stop() }
        }
        engine = ""
        ttsWant = null
    }

    /** The phone's voice is let go (the recap is closed). */
    fun release() {
        ttsWant = null
        runCatching { tts?.shutdown() }
        tts = null
        ttsReady = false
    }

    private fun onEvent(app: Context, my: Int, from: String, text: String, lang: String, state: String, extra: JSONObject) {
        if (my != seq) return // (an older name: nothing more from it)
        when (state) {
            "VOICE_UNAVAILABLE" -> {
                Diag.add("I", "recap: your name isn't said by $from (${extra.optString("why")}), the next voice says it")
                engine = ""
                if (from == "fish") localVoice(app, my, text, lang) else speakTts(app, my, text, lang)
            }
            "VOICE_ERROR" -> Diag.add("W", "recap: your name by $from: ${extra.optString("error")}")
            "VOICE_FINISHED" -> {
                if (my == seq) engine = ""
            }
        }
    }

    // her voice on the phone, when it's ready for the language; else the phone's text-to-speech
    private fun localVoice(app: Context, my: Int, text: String, lang: String) {
        val tag = CapriVoice.voiceLang(lang)
        if (tag != null) {
            val state = CapriNeural.status(app, tag)
            if (state == "ready" || state == "loaded") {
                engine = "neural"
                CapriNeural.speak(app, ID, text, tag, CapriNeural.Events { st, extra -> onEvent(app, my, "neural", text, lang, st, extra) })
                return
            }
            Diag.add("I", "recap: her voice on the phone isn't ready for $tag ($state), the phone's voice says your name")
        }
        speakTts(app, my, text, lang)
    }

    // the phone's text-to-speech: made once, then kept until the recap is closed (release)
    private fun speakTts(app: Context, my: Int, text: String, lang: String) {
        engine = "tts"
        val say: () -> Unit = {
            val t = tts
            if (my == seq && t != null) {
                if (t.setLanguage(Locale.forLanguageTag(lang)) < TextToSpeech.LANG_AVAILABLE) {
                    Diag.add("W", "recap: the phone's voice has no $lang, it says your name in its own")
                }
                runCatching {
                    t.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                }
                if (t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "$ID-$my") == TextToSpeech.ERROR) {
                    Diag.add("W", "recap: the phone's voice didn't say your name")
                }
            }
        }
        if (tts == null) {
            ttsReady = false
            ttsWant = say
            tts = TextToSpeech(app) { status ->
                if (status == TextToSpeech.SUCCESS) {
                    ttsReady = true
                    ttsWant?.invoke()
                    ttsWant = null
                } else {
                    Diag.add("W", "recap: the phone's voice didn't start ($status)")
                    runCatching { tts?.shutdown() }
                    tts = null
                    ttsWant = null
                }
            }
        } else if (ttsReady) {
            say()
        } else {
            ttsWant = say
        }
    }
}
