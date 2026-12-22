package io.github.emmanuelquintana.capri

import android.content.Context
import android.util.Base64
import io.github.emmanuelquintana.capri.ears2.Ears2
import io.github.emmanuelquintana.capri.ears2.EngineCache
import org.json.JSONObject

/**
 * (1.17.0, «resumir notas de voz») A voice note shared with her (WhatsApp, Telegram, a recording) is decoded by ShareActivity from
 * its START (up to five minutes) and held here, in memory only, until her page asks for it (note.js). It is written down with the
 * ears you already have, in this order, and the answer says which one was used:
 *   1. the offline ears you downloaded (Parakeet or Whisper pack, Spanish/English app): nothing leaves the phone;
 *   2. your cloud ears (Groq, OpenAI, Mistral or a Gemini key), ONLY if you turned them on in Ajustes de voz: the sound goes to
 *      that service, and the answer says so;
 *   3. (rough: only when her page asks, after trying Gemini hearing the sound itself) the small offline Vosk model.
 * Nothing is saved: the sound is dropped as soon as it is written down (or after ten minutes). No voice, or a text too short to
 * be speech, is said as it is (never an invention).
 */
object VoiceNote {
    const val MAX_SECONDS = 300
    private const val HOLD_MS = 10 * 60_000L
    private const val WINDOW = 25 * 16_000 // 25 s: what the offline models take at once
    private const val BACK = 3 * 16_000 // the quietest moment of the last 3 s of a window is where it is cut

    @Volatile private var held: ByteArray? = null
    @Volatile private var heldAt = 0L

    /** A decoded note: a 16 kHz mono 16-bit WAV (44-byte header). */
    fun hold(wav: ByteArray) {
        held = wav
        heldAt = System.currentTimeMillis()
    }

    fun drop() { held = null }

    private fun current(): ByteArray? = held?.takeIf { System.currentTimeMillis() - heldAt < HOLD_MS }

    /** Does this file look like a voice note and not a song? (what chat apps name them; a small .m4a/.ogg/.aac too) */
    fun looksLike(name: String, type: String, size: Long): Boolean {
        val n = name.lowercase()
        val ext = n.substringAfterLast('.', "")
        if (Regex("^(ptt|aud|vn|voice|nota|audio[ _-]?note|whatsapp (audio|ptt))|voice ?(note|message|memo)|nota de voz|mensaje de voz|mensagem de voz|audio ?message|sprachnachricht|message vocal|голосов|ghi âm|ボイス|録音|recording|grabaci|registrazione|gravaç").containsMatchIn(n)) return true
        if (ext == "opus" || ext == "amr" || ext == "3gp" || ext == "oga" || type.contains("opus") || type.contains("amr") || type.contains("3gpp")) return true
        return (ext == "ogg" || ext == "m4a" || ext == "aac") && size in 1..2_500_000L
    }

    /**
     * Writes the held note down. [rough] also allows the small Vosk model (her page asks for it last).
     * { ok:true, text, how:"local"|"cloud"|"rough", service?, seconds, cut } or { ok:false, code:"none"|"silent"|"unclear"|"gone" }.
     * "none" = no ears available now (the held sound stays, for the other way). Not on the main thread.
     */
    fun read(context: Context, rough: Boolean): JSONObject {
        val wav = current() ?: return JSONObject().put("ok", false).put("code", "gone")
        if (wav.size < 44 + 16_000) return fail("silent")
        val pcmBytes = wav.copyOfRange(44, wav.size)
        val seconds = pcmBytes.size / 2 / 16_000
        if (!CloudEar.hasSpeech(pcmBytes)) { drop(); return fail("silent") }
        val app = context.applicationContext
        val lang = Ears2.appLang(app) // es/en only: the offline ears are those two
        val shorts = ShortArray(pcmBytes.size / 2).also { java.nio.ByteBuffer.wrap(pcmBytes).order(java.nio.ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(it) }
        var how = ""
        var service = ""
        var text = ""
        var available = CloudEar.ready(app)
        if (lang != null) {
            val engine = EngineCache.neural(app)
            if (engine.isReady()) {
                available = true
                text = chunks(shorts) { piece -> engine.transcribe(piece, 16_000, lang) { false }.text }
                if (text.isNotBlank()) how = "local"
            }
        }
        if (text.isBlank()) {
            CloudEar.transcribeNote(app, pcmBytes, lang ?: Lang.get(app).substringBefore('-').takeIf { it != "auto" } ?: "en")?.let { (t, s) ->
                text = t; how = "cloud"; service = s
            }
        }
        if (text.isBlank() && rough && lang != null) {
            val vosk = EngineCache.vosk(app)
            if (vosk.isReady()) {
                available = true
                text = vosk.transcribe(shorts, 16_000, lang) { false }.text
                if (text.isNotBlank()) how = "rough"
            }
        }
        if (text.isBlank()) {
            // «none»: no ears could write it (or they heard nothing): the page may still try Gemini hearing it, or says so
            if (!available) return fail("none")
            drop()
            return fail("unclear")
        }
        val words = text.trim().split(Regex("\\s+")).size
        if (words < 3) { drop(); return fail("unclear") }
        drop()
        val cut = seconds >= MAX_SECONDS - 1
        return JSONObject().put("ok", true).put("text", text.trim()).put("how", how).put("service", service).put("seconds", seconds).put("cut", cut)
    }

    /** The held note as base64 WAV (its first 150 s) for Gemini to hear itself (reader.js, when no ears of hers could write it). Not dropped: reader.js drops it at the end. */
    fun wav(): JSONObject {
        val wav = current() ?: return JSONObject().put("ok", false).put("code", "gone")
        val max = 44 + 150 * 16_000 * 2
        val body = if (wav.size > max) wav.copyOf(max).also { java.nio.ByteBuffer.wrap(it).order(java.nio.ByteOrder.LITTLE_ENDIAN).putInt(40, max - 44).putInt(4, max - 8) } else wav
        return JSONObject().put("ok", true).put("audio", Base64.encodeToString(body, Base64.NO_WRAP)).put("format", "wav")
    }

    private fun fail(code: String) = JSONObject().put("ok", false).put("code", code)

    /** The note in pieces of about 25 s, each cut at the quietest moment near its end, written one by one and joined. */
    private fun chunks(pcm: ShortArray, write: (ShortArray) -> String): String {
        val out = StringBuilder()
        var from = 0
        while (from < pcm.size) {
            var to = minOf(pcm.size, from + WINDOW)
            if (to < pcm.size) to = quietest(pcm, to - BACK, to)
            if (to <= from) to = minOf(pcm.size, from + WINDOW)
            val piece = pcm.copyOfRange(from, to)
            val text = runCatching { write(piece) }.onFailure { Diag.add("W", "voice note: piece failed ${it.message}") }.getOrDefault("")
            if (text.isNotBlank()) out.append(text.trim()).append(' ')
            from = to
        }
        return out.toString().trim()
    }

    /** The sample, in [a, b), where the next 20 ms are the quietest. */
    private fun quietest(pcm: ShortArray, a: Int, b: Int): Int {
        var best = b
        var bestLevel = Long.MAX_VALUE
        var i = a.coerceAtLeast(0)
        while (i + 320 <= b) {
            var sum = 0L
            for (k in 0 until 320) sum += kotlin.math.abs(pcm[i + k].toInt())
            if (sum < bestLevel) { bestLevel = sum; best = i + 160 }
            i += 320
        }
        return best
    }
}
