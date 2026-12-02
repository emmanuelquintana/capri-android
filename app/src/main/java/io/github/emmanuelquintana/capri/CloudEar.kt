package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * (1.14.0, Emma: "hazlo ultra preciso") What you said right after her name, written by a Whisper model in the cloud with
 * YOUR key (Groq's is free: whisper-large-v3-turbo; OpenAI's also works). Far more accurate than the small offline model,
 * and it doesn't depend on Android 13 or on the phone's speech app. Off until you turn it on in Ajustes de voz, because
 * the sound of that one request leaves the phone for that service (only after her name, never the passive listening).
 * Any failure, a missing key, a slow answer or a limit reached: nothing is lost, SecondOpinion goes on the way it did.
 */
object CloudEar {
    private const val PREF = "cloudEars"
    @Volatile private var pausedUntil = 0L
    @Volatile var lastError = ""
        private set

    private class Service(val provider: String, val model: String)
    private val SERVICES = listOf(Service("groq", "whisper-large-v3-turbo"), Service("openai", "gpt-4o-mini-transcribe"))

    fun enabled(context: Context) = Store(context).configFlag(PREF, false)

    private fun pick(context: Context): Pair<Service, String>? {
        val store = Store(context)
        val keys = runCatching { JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys") }.getOrNull() ?: return null
        for (s in SERVICES) {
            val sealed = keys.optString(s.provider)
            if (sealed.isEmpty()) continue
            val key = runCatching { store.open(sealed) }.getOrDefault("").split(Regex("[\\s,;]+")).firstOrNull { it.isNotBlank() } ?: continue
            return s to key
        }
        return null
    }

    /** On, a key for a service that transcribes, and not resting after a limit. */
    fun ready(context: Context) = enabled(context) && System.currentTimeMillis() >= pausedUntil && pick(context) != null

    /** Which service she would use now (for the settings screen), or "". */
    fun service(context: Context): String = pick(context)?.first?.provider ?: ""

    /** Writes [pcm] (16 kHz, 16-bit mono) in the cloud; [done] gets the text or null. Not on the main thread. */
    fun transcribe(context: Context, pcm: ByteArray, tag: String, hints: List<String>, done: (String?) -> Unit) {
        val app = context.applicationContext
        Thread({
            done(runCatching { run(app, pcm, tag, hints) }.onFailure {
                lastError = it.message ?: it.javaClass.simpleName
                Diag.add("W", "ears: cloud transcription failed ($lastError)")
            }.getOrNull())
        }, "capri-cloud-ear").start()
    }

    private fun run(context: Context, pcm: ByteArray, tag: String, hints: List<String>): String? {
        val (service, key) = pick(context) ?: return null
        val base = CapriSettings.KEYED.first { it.id == service.provider }.url
        val boundary = "capri" + System.nanoTime()
        val body = ByteArrayOutputStream()
        fun field(name: String, value: String) {
            body.write("--$boundary\r\nContent-Disposition: form-data; name=\"$name\"\r\n\r\n$value\r\n".toByteArray())
        }
        field("model", service.model)
        field("language", tag.substringBefore('-').lowercase())
        field("temperature", "0")
        field("response_format", "json")
        // her name and requests as people really say them: Whisper reads this as what came before, and the bench
        // (tools/ci/asr_bench.py) halves its mistakes with it (a bare list of words made it write the list back)
        field("prompt", prompt(tag))
        body.write("--$boundary\r\nContent-Disposition: form-data; name=\"file\"; filename=\"said.wav\"\r\nContent-Type: audio/wav\r\n\r\n".toByteArray())
        body.write(wav(pcm))
        body.write("\r\n--$boundary--\r\n".toByteArray())
        val conn = (URL("$base/audio/transcriptions").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 4_000
            readTimeout = 6_000
            setRequestProperty("Authorization", "Bearer $key")
            setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
            setFixedLengthStreamingMode(body.size())
        }
        try {
            conn.outputStream.use { it.write(body.toByteArray()) }
            val code = conn.responseCode
            if (code == 429) { pausedUntil = System.currentTimeMillis() + 60_000; error("limit reached, resting 60 s") }
            if (code == 401 || code == 403) { pausedUntil = System.currentTimeMillis() + 10 * 60_000; error("key refused ($code)") }
            check(code == 200) { "HTTP $code" }
            val text = JSONObject(conn.inputStream.bufferedReader().use { it.readText() }).optString("text").trim()
            lastError = ""
            return clean(text, hints, tag)
        } finally { conn.disconnect() }
    }

    /** What "came before", in each language: her name with the commands people give her. */
    fun prompt(tag: String): String = when (tag.substringBefore('-').lowercase()) {
        "es" -> "Capri, abre Spotify. Capri, reproduce una canción. Capri, qué hora es. Capri, pon una alarma. Capri, llama a mamá. Capri, apaga la linterna."
        "fr" -> "Capri, ouvre Spotify. Capri, joue une chanson. Capri, quelle heure est-il ? Capri, mets une alarme. Capri, appelle maman. Capri, éteins la lampe."
        "pt" -> "Capri, abre o Spotify. Capri, toca uma música. Capri, que horas são? Capri, põe um alarme. Capri, liga para a mamãe. Capri, desliga a lanterna."
        "de" -> "Capri, öffne Spotify. Capri, spiel ein Lied. Capri, wie spät ist es? Capri, stell einen Wecker. Capri, ruf Mama an. Capri, schalte die Taschenlampe aus."
        "it" -> "Capri, apri Spotify. Capri, metti una canzone. Capri, che ore sono? Capri, metti una sveglia. Capri, chiama mamma. Capri, spegni la torcia."
        "ru" -> "Капри, открой Spotify. Капри, включи песню. Капри, который час? Капри, поставь будильник. Капри, позвони маме. Капри, выключи фонарик."
        "vi" -> "Capri, mở Spotify. Capri, phát một bài hát. Capri, mấy giờ rồi? Capri, đặt báo thức. Capri, gọi cho mẹ. Capri, tắt đèn pin."
        "ja" -> "カプリ、Spotifyを開いて。カプリ、曲をかけて。カプリ、今何時？カプリ、アラームをセットして。カプリ、お母さんに電話して。カプリ、ライトを消して。"
        else -> "Capri, open Spotify. Capri, play a song. Capri, what time is it? Capri, set an alarm. Capri, call mom. Capri, turn off the flashlight."
    }

    /** Whisper writes things on near-silence ("Subtitles by…", the prompt itself): those are not what was said. */
    fun clean(text: String, hints: List<String>, tag: String = ""): String? {
        if (text.isBlank()) return null
        val plain = text.lowercase().replace(Regex("[^\\p{L}\\p{N} ]"), "").trim()
        if (plain.isEmpty()) return null
        if (HALLUCINATION.containsMatchIn(plain)) return null
        val prompt = (hints + prompt(tag)).joinToString(" ").lowercase().replace(Regex("[^\\p{L}\\p{N} ]"), "")
        if (plain.length > 45 && prompt.contains(plain)) return null // it only gave the prompt back (several of its sentences: one alone, "Capri, abre Spotify", may be what was said)
        return text
    }

    private val HALLUCINATION = Regex("subt[ií]tulos|amara\\.org|gracias por ver|thanks for watching|thank you for watching|subtitles by|sous-titr|legendas pela|субтитр|ご視聴ありがとう|danke fürs zuschauen|untertitel|sottotitoli|cảm ơn các bạn đã")

    private fun wav(pcm: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        fun le(v: Int, n: Int) { for (i in 0 until n) out.write((v shr (8 * i)) and 0xff) }
        out.write("RIFF".toByteArray()); le(36 + pcm.size, 4); out.write("WAVEfmt ".toByteArray()); le(16, 4); le(1, 2); le(1, 2)
        le(16_000, 4); le(32_000, 4); le(2, 2); le(16, 2); out.write("data".toByteArray()); le(pcm.size, 4); out.write(pcm)
        return out.toByteArray()
    }
}
