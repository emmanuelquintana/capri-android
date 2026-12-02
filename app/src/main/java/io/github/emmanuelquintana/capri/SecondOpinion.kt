package io.github.emmanuelquintana.capri

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/**
 * (1.14.0, Emma: "sigue fallando mucho el reconocimiento de voz") Her passive ears (a small offline model) are great at
 * catching her name and awful at writing what comes after ("por qué no yo no sé si bien la voz"). So the sound of what
 * was said, already recorded, is handed a second time to the phone's own recognizer (Google's, far more accurate) with
 * the language fixed and her command words as hints. What it writes goes first; the offline text stays as one more
 * guess, so if the phone can't do it (Android 12 or less, or a recognizer that won't take sound from her), nothing
 * changes: the offline text is used, after a short wait at most.
 */
class SecondOpinion(private val context: Context, private val language: () -> String, private val hints: (String) -> ArrayList<String>) {
    private val main = Handler(Looper.getMainLooper())
    private var busy = false
    private var broken = 0

    /** Gives [done] the guesses, best first: always called once, on the main thread. */
    fun ask(pcm: ByteArray, offline: String, done: (List<String>) -> Unit) {
        // (1.14.0) your own Whisper key first, when you turned it on: the most accurate, on any Android; Google's way is the fallback
        if (pcm.size >= SAMPLE && CloudEar.ready(context)) {
            val lang = language()
            var answered = false
            val give = { list: List<String> -> if (!answered) { answered = true; main.removeCallbacksAndMessages(this); done(list) } }
            CloudEar.transcribe(context, pcm, lang, hints(lang)) { text ->
                main.post {
                    if (answered) return@post
                    if (text == null || !plausible(text, offline)) { answered = true; askPhone(pcm, offline, done) } else {
                        val named = Ears.namedIn(offline)
                        give((listOf(if (named && !Ears.namedIn(text)) "Capri, $text" else text, offline)).distinct())
                    }
                }
            }
            main.postAtTime({ if (!answered) { answered = true; askPhone(pcm, offline, done) } }, this, android.os.SystemClock.uptimeMillis() + CLOUD_WAIT_MS)
            return
        }
        askPhone(pcm, offline, done)
    }

    /** A cloud text that has nothing to do with what the offline model heard (3x as many words, say) is not trusted. */
    private fun plausible(text: String, offline: String): Boolean {
        val a = text.trim().split(Regex("\\s+")).size
        val b = offline.trim().split(Regex("\\s+")).size
        return a <= b * 3 + 4
    }

    private fun askPhone(pcm: ByteArray, offline: String, done: (List<String>) -> Unit) {
        if (Build.VERSION.SDK_INT < 33 || busy || broken >= 3 || pcm.size < SAMPLE * 2 / 2 || !SpeechRecognizer.isRecognitionAvailable(context)) {
            return done(listOf(offline))
        }
        busy = true
        var finished = false
        var rec: SpeechRecognizer? = null
        var pipe: Array<ParcelFileDescriptor>? = null
        fun finish(list: List<String>, ok: Boolean) {
            if (finished) return
            finished = true
            busy = false
            broken = if (ok) 0 else broken + 1
            main.removeCallbacksAndMessages(this)
            runCatching { rec?.destroy() }
            runCatching { pipe?.forEach { it.close() } }
            done(list)
        }
        main.post {
            try {
                pipe = ParcelFileDescriptor.createPipe()
                val read = pipe!![0]
                val write = pipe!![1]
                Thread {
                    runCatching {
                        ParcelFileDescriptor.AutoCloseOutputStream(write).use { out ->
                            out.write(pcm)
                            out.write(ByteArray(SAMPLE / 2 * 2)) // half a second of quiet: the end of what was said
                        }
                    }
                }.start()
                val google = runCatching {
                    context.packageManager.queryIntentServices(Intent(android.speech.RecognitionService.SERVICE_INTERFACE), 0)
                        .firstOrNull { it.serviceInfo.packageName == "com.google.android.googlequicksearchbox" }
                        ?.let { android.content.ComponentName(it.serviceInfo.packageName, it.serviceInfo.name) }
                }.getOrNull()
                val r = if (google != null) SpeechRecognizer.createSpeechRecognizer(context, google) else SpeechRecognizer.createSpeechRecognizer(context)
                rec = r
                val lang = language()
                r.setRecognitionListener(object : RecognitionListener {
                    override fun onResults(results: Bundle?) {
                        val words = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filter { it.isNotBlank() }
                        if (words.isEmpty()) return finish(listOf(offline), false)
                        val named = Ears.namedIn(offline)
                        // her name from the offline listener stays when the better one wrote something else over it
                        val better = words.map { if (named && !Ears.namedIn(it)) "Capri, $it" else it }
                        finish((better + offline).distinct(), true)
                    }
                    override fun onError(error: Int) { finish(listOf(offline), error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) }
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onPartialResults(partialResults: Bundle?) {}
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                    .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                    .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
                    .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
                    .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, read)
                    .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                    .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                    .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, SAMPLE)
                    .putExtra(RecognizerIntent.EXTRA_ENABLE_BIASING_DEVICE_CONTEXT, true)
                    .putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, hints(lang))
                r.startListening(intent)
            } catch (t: Throwable) {
                finish(listOf(offline), false)
            }
        }
        // the offline text, if the better one takes too long
        main.postAtTime({ finish(listOf(offline), false) }, this, android.os.SystemClock.uptimeMillis() + WAIT_MS)
    }

    private companion object {
        const val SAMPLE = 16000
        const val WAIT_MS = 3500L
        const val CLOUD_WAIT_MS = 5000L
    }
}
