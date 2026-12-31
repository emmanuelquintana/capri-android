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
    private class Turn {
        val timer = Any()
        @Volatile var cloud: CloudEar.Request? = null
        var cloudPending = false
        var closePhone: (() -> Unit)? = null
    }
    @Volatile private var active: Turn? = null

    private fun cancelTurn(turn: Turn) {
        if (active !== turn) return
        active = null
        main.removeCallbacksAndMessages(turn.timer)
        turn.cloud?.cancel()
        turn.closePhone?.invoke()
        turn.closePhone = null
    }

    /** Stop the old request; a newer request opened before the UI handles this stays intact. */
    fun cancel() {
        val turn = active ?: return
        turn.cloud?.cancel()
        if (Looper.myLooper() == Looper.getMainLooper()) cancelTurn(turn)
        else main.post { cancelTurn(turn) }
    }

    private fun finish(turn: Turn, list: List<String>, done: (List<String>) -> Unit) {
        if (active !== turn) return
        cancelTurn(turn)
        done(list)
    }

    /** Gives [done] the guesses once on the main thread, unless this turn is cancelled or superseded. */
    fun ask(pcm: ByteArray, offline: String, neural: Boolean = false,
            verifiedName: Boolean = Ears.namedIn(offline),
            current: () -> Boolean = { true }, done: (List<String>) -> Unit) {
        active?.let { cancelTurn(it) }
        val turn = Turn()
        active = turn
        // Both local engines use the same consent, timeout and stale-turn checks.
        if (!current() || Ears.onlyName(offline)) return finish(turn, listOf(offline), done)
        val base = language().substringBefore('-')
        if (LocalVoiceApi.active(context)) {
            // Authorization covers named requests only. Never cascade to a different provider.
            if (!verifiedName || base !in setOf("es", "en")) return finish(turn, listOf(offline), done)
            main.postAtTime({ finish(turn, listOf(offline), done) }, turn.timer,
                android.os.SystemClock.uptimeMillis() + 3600)
            Threads.make {
                val revised = runCatching {
                    LocalVoiceApi.refine(context, pcm, base) { active === turn && current() }
                        ?.let { io.github.emmanuelquintana.capri.ears2.WhisperFilter.clean(it) }
                        ?.takeIf { Ears.namedIn(it) && !Ears.onlyName(it) && plausible(it, offline) }
                }.getOrNull()
                main.post {
                    if (active === turn && current())
                        finish(turn, listOfNotNull(revised, offline).distinct(), done)
                }
            }.start()
            return
        }
        // The neural path already decoded the audio. Never add a redundant phone pass.
        fun fallback() {
            if (neural) finish(turn, listOf(offline), done) else askPhone(turn, pcm, offline, done)
        }
        if (pcm.size >= SAMPLE && CloudEar.ready(context)) {
            val lang = language()
            turn.cloudPending = true
            turn.cloud = CloudEar.transcribe(context, pcm, lang, hints(lang)) { text ->
                main.post {
                    if (active !== turn || !turn.cloudPending) return@post
                    turn.cloudPending = false
                    main.removeCallbacksAndMessages(turn.timer)
                    turn.cloud = null
                    if (text == null || !plausible(text, offline)) { fallback() } else {
                        val named = Ears.namedIn(offline)
                        finish(turn, (listOf(if (named && !Ears.namedIn(text)) "Capri, $text" else text, offline)).distinct(), done)
                    }
                }
            }
            main.postAtTime({
                if (active === turn) {
                    turn.cloudPending = false
                    turn.cloud?.cancel()
                    turn.cloud = null
                    fallback()
                }
            }, turn.timer, android.os.SystemClock.uptimeMillis() + CLOUD_WAIT_MS)
            return
        }
        fallback()
    }

    /** A cloud text that has nothing to do with what the offline model heard (3x as many words, say) is not trusted. */
    private fun plausible(text: String, offline: String): Boolean {
        val a = text.trim().split(Regex("\\s+")).size
        val b = offline.trim().split(Regex("\\s+")).size
        return a <= b * 3 + 4
    }

    private fun askPhone(turn: Turn, pcm: ByteArray, offline: String, done: (List<String>) -> Unit) {
        if (active !== turn) return
        if (Build.VERSION.SDK_INT < 33 || busy || broken >= 3 || pcm.size < SAMPLE * 2 / 2 ||
            !runCatching { SpeechRecognizer.isOnDeviceRecognitionAvailable(context) }.getOrDefault(false)) {
            return finish(turn, listOf(offline), done)
        }
        busy = true
        var finished = false
        var rec: SpeechRecognizer? = null
        var pipe: Array<ParcelFileDescriptor>? = null
        turn.closePhone = {
            busy = false
            runCatching { rec?.cancel() }
            runCatching { rec?.destroy() }
            runCatching { pipe?.forEach { it.close() } }
        }
        fun finishPhone(list: List<String>, ok: Boolean) {
            if (finished || active !== turn) return
            finished = true
            broken = if (ok) 0 else broken + 1
            finish(turn, list, done)
        }
        main.post {
            if (active !== turn) return@post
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
                // Cloud recognition is only CloudEar's explicit opt-in; the platform fallback is local.
                val r = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
                rec = r
                val lang = language()
                r.setRecognitionListener(object : RecognitionListener {
                    override fun onResults(results: Bundle?) {
                        val words = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().filter { it.isNotBlank() }
                        if (words.isEmpty()) return finishPhone(listOf(offline), false)
                        val named = Ears.namedIn(offline)
                        // her name from the offline listener stays when the better one wrote something else over it
                        val better = words.map { if (named && !Ears.namedIn(it)) "Capri, $it" else it }
                        finishPhone((better + offline).distinct(), true)
                    }
                    override fun onError(error: Int) { finishPhone(listOf(offline), error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) }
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
                finishPhone(listOf(offline), false)
            }
        }
        // the offline text, if the better one takes too long
        main.postAtTime({ finishPhone(listOf(offline), false) }, turn.timer, android.os.SystemClock.uptimeMillis() + WAIT_MS)
    }

    private companion object {
        const val SAMPLE = 16000
        const val WAIT_MS = 3500L
        const val CLOUD_WAIT_MS = 5000L
    }
}
