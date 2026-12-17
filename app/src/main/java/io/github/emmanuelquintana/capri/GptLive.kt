package io.github.emmanuelquintana.capri

import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.util.Base64
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * (1.13.0, Emma: "GPT Live con clave") a voice conversation in real time with OpenAI's Realtime API, with YOUR own
 * OpenAI key. Your mic goes up as it is heard and her voice comes back as it is made, so you can talk over her.
 * Nothing starts by itself: only when you press «Hablar en vivo» or ask for it. The key lives sealed on this phone
 * (Store.seal) and never goes to your account's copy. While it runs her normal ears rest (they share the mic).
 */
object GptLive {
    private const val PREFS = "gptlive"
    private const val RATE = 24000
    const val MODEL = "gpt-realtime"
    val VOICES = listOf("marin", "cedar", "alloy", "echo", "shimmer", "verse")

    private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun hasKey(c: Context) = !prefs(c).getString("key", null).isNullOrEmpty()
    private fun key(c: Context): String = prefs(c).getString("key", null)?.let { Store(c).open(it) }.orEmpty()
    fun voice(c: Context): String = prefs(c).getString("voice", null)?.takeIf { it in VOICES } ?: "marin"
    fun setVoice(c: Context, v: String) = prefs(c).edit().putString("voice", if (v in VOICES) v else "marin").apply()
    fun forget(c: Context) { stop(); prefs(c).edit().remove("key").apply() }

    /** Null when saved; otherwise what went wrong (a key must start with sk-). */
    fun setKey(c: Context, k0: String): String? {
        val k = k0.trim()
        if (!k.startsWith("sk-") || k.length < 20) return "key"
        val sealed = runCatching { Store(c).seal(k) }.getOrElse { return it.message ?: "Keystore" }
        prefs(c).edit().putString("key", sealed).apply()
        Diag.add("I", "gpt live: key saved")
        return null
    }

    @Volatile var running = false
        private set
    @Volatile var status = ""
        private set
    private var ws: WebSocket? = null
    private var rec: AudioRecord? = null
    private var track: AudioTrack? = null
    private var mic: Thread? = null
    private var service: CapriService? = null
    private val http by lazy { OkHttpClient.Builder().pingInterval(20, TimeUnit.SECONDS).readTimeout(0, TimeUnit.MILLISECONDS).build() }

    fun toggle(s: CapriService, instructions: String = ""): String = if (running) { stop(); "off" } else start(s, instructions)

    /** "ok", or why not: nokey, nomic, busy. */
    @Synchronized
    fun start(s: CapriService, instructions: String = ""): String {
        if (running) return "ok"
        if (!hasKey(s)) return "nokey"
        if (s.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return "nomic"
        if (MicGuard.busy(s)) return "busy" // (1.13.4) a call or the car has the mic: no audio mode of her own on top of it
        service = s
        running = true
        status = "connecting"
        s.ears?.hold(true)
        val lang = Lang.current(s)
        val persona = instructions.ifBlank {
            "You are Capri, a warm, playful anime-style desktop companion. Speak naturally and briefly, like a friend, in the user's language ($lang). Never say you are an AI model from OpenAI."
        }
        val req = Request.Builder().url("wss://api.openai.com/v1/realtime?model=$MODEL")
            .header("Authorization", "Bearer ${key(s)}").build()
        ws = http.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(w: WebSocket, r: Response) {
                val fmt = JSONObject().put("type", "audio/pcm").put("rate", RATE)
                w.send(JSONObject().put("type", "session.update").put("session", JSONObject()
                    .put("type", "realtime").put("model", MODEL).put("instructions", persona)
                    .put("output_modalities", org.json.JSONArray().put("audio"))
                    .put("audio", JSONObject()
                        .put("input", JSONObject().put("format", fmt)
                            .put("turn_detection", JSONObject().put("type", "server_vad").put("interrupt_response", true)))
                        .put("output", JSONObject().put("format", fmt).put("voice", voice(s))))).toString())
                status = "live"
                Diag.add("I", "gpt live: connected")
                startAudio(w)
            }
            override fun onMessage(w: WebSocket, text: String) {
                val e = runCatching { JSONObject(text) }.getOrNull() ?: return
                when (e.optString("type")) {
                    "response.output_audio.delta", "response.audio.delta" -> {
                        val pcm = Base64.decode(e.optString("delta"), Base64.DEFAULT)
                        track?.write(pcm, 0, pcm.size)
                    }
                    "input_audio_buffer.speech_started" -> track?.let { runCatching { it.pause(); it.flush(); it.play() } } // you talk over her
                    "error" -> Diag.add("W", "gpt live: ${e.optJSONObject("error")?.optString("message")}")
                }
            }
            override fun onFailure(w: WebSocket, t: Throwable, r: Response?) {
                Diag.add("W", "gpt live: ${r?.code ?: ""} ${t.message}")
                status = if (r?.code == 401) "badkey" else "error"
                end()
            }
            override fun onClosed(w: WebSocket, code: Int, reason: String) = end()
        })
        return "ok"
    }

    private fun startAudio(w: WebSocket) {
        val s = service ?: return
        val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val r = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, RATE, AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT, maxOf(min, RATE / 5))
        if (r.state != AudioRecord.STATE_INITIALIZED) { Diag.add("W", "gpt live: mic busy"); status = "busy"; end(); return }
        if (AcousticEchoCanceler.isAvailable()) runCatching { AcousticEchoCanceler.create(r.audioSessionId)?.enabled = true }
        val t = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setBufferSizeInBytes(RATE * 2).setTransferMode(AudioTrack.MODE_STREAM).build()
        t.play(); r.startRecording()
        rec = r; track = t
        mic = Thread {
            val buf = ByteArray(RATE / 10 * 2)
            while (running) {
                val n = r.read(buf, 0, buf.size)
                if (n < 0) { Diag.add("W", "gpt live: mic read $n"); end(); break } // (1.16.2) a dead mic spun this loop at full CPU until the call ended
                if (n == 0) { try { Thread.sleep(20) } catch (_: InterruptedException) { break }; continue }
                w.send("{\"type\":\"input_audio_buffer.append\",\"audio\":\"" + Base64.encodeToString(buf, 0, n, Base64.NO_WRAP) + "\"}")
            }
        }.also { it.isDaemon = true; it.start() }
        (s.getSystemService(Context.AUDIO_SERVICE) as AudioManager).mode = AudioManager.MODE_IN_COMMUNICATION
    }

    fun stop() { ws?.close(1000, "bye"); end() }

    @Synchronized
    private fun end() {
        if (!running) return
        running = false
        runCatching { rec?.stop(); rec?.release() }; rec = null
        runCatching { track?.stop(); track?.release() }; track = null
        runCatching { ws?.cancel() }; ws = null
        service?.let {
            runCatching { (it.getSystemService(Context.AUDIO_SERVICE) as AudioManager).mode = AudioManager.MODE_NORMAL }
            it.ears?.hold(false)
        }
        if (status == "live" || status == "connecting") status = ""
        Diag.add("I", "gpt live: ended")
    }
}
