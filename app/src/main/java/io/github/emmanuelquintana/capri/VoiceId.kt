package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONArray
import kotlin.math.sqrt

/**
 * (1.12.0, community: "que el reconocimiento de voz solo reconozca a una sola persona e ignore los demás") Only your
 * voice. Her passive ears (WakeWord.kt) also get a voiceprint of what they hear from Vosk's small speaker model
 * (about 13 MB, downloaded once). The first times you call her after turning it on, she learns yours; after that,
 * her name in someone else's voice (the TV, someone next to you) is ignored. Nothing leaves the phone unless you turn on «Recordar mi voz» (syncPrint): the voiceprint
 * is a list of numbers kept in her settings here.
 */
object VoiceId {
    const val MODEL = "spk"               // WakeWord.Models' name for it (ears/spk)
    private const val PREFS = "ears"
    private const val LEARN = 3           // times she hears you before she knows your voice
    private const val MIN_LEARN_MS = 1000 // shorter calls make a noisy voiceprint
    private const val SAME = 0.48         // how alike two voiceprints must be (cosine), from Vosk's x-vectors

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun enabled(c: Context) = prefs(c).getBoolean("onlyMe", false)
    fun learned(c: Context) = prefs(c).getInt("samples", 0)
    fun ready(c: Context) = learned(c) >= LEARN

    fun setEnabled(c: Context, on: Boolean) {
        val p = prefs(c)
        p.edit().putBoolean("onlyMe", on).apply()
        if (on && !ready(c)) p.edit().putBoolean("enrolling", true).apply() // (1.13.4) turning it on starts the explicit learning
        if (on) WakeWord.Models.fetch(c, MODEL, anyNetwork = true) { CapriService.current?.ears?.update() }
        CapriService.current?.ears?.restartPassive()
    }

    /** (1.13.0, Emma: "que recuerde mi voz en otro teléfono") opt-in, off by default: the voiceprint (only a list of numbers,
     *  never audio) travels with your account so another phone knows your voice at once. Turning it off removes it from
     *  the next copy of your account. */
    fun sync(c: Context) = prefs(c).getBoolean("syncPrint", false)
    fun setSync(c: Context, on: Boolean) { prefs(c).edit().putBoolean("syncPrint", on).apply(); Account.changed(c) }
    fun export(c: Context): org.json.JSONObject? {
        val p = prefs(c)
        if (!sync(c) || p.getInt("samples", 0) < 1) return null
        val v = p.getString("print", null) ?: return null
        return org.json.JSONObject().put("print", JSONArray(v)).put("samples", p.getInt("samples", 0)).put("onlyMe", p.getBoolean("onlyMe", false))
    }
    /** From your account: only fills a phone that doesn't know your voice yet (never replaces what this one learned). */
    fun import(c: Context, o: org.json.JSONObject) {
        val p = prefs(c)
        if (p.getInt("samples", 0) >= o.optInt("samples", 0)) return
        val print = o.optJSONArray("print") ?: return
        p.edit().putString("print", print.toString()).putInt("samples", o.optInt("samples", 0)).putBoolean("syncPrint", true)
            .putBoolean("onlyMe", o.optBoolean("onlyMe", false) || p.getBoolean("onlyMe", false)).apply()
        if (enabled(c)) WakeWord.Models.fetch(c, MODEL, anyNetwork = true) { CapriService.current?.ears?.update() }
        CapriService.current?.ears?.restartPassive()
    }

    /** (1.13.4) Voiceprints learned the old way (from whoever said her name first) may be a video's: learn again, once. */
    fun migrate(c: Context) {
        val p = prefs(c)
        if (p.getInt("printV", 1) >= 2) return
        p.edit().putInt("printV", 2).apply()
        if (p.getBoolean("onlyMe", false) && p.getInt("samples", 0) > 0) forget(c)
    }

    fun forget(c: Context) {
        // (1.13.4) forgetting also starts a fresh, explicit learning: only what you say, with nothing else playing
        prefs(c).edit().remove("print").putInt("samples", 0).putBoolean("enrolling", enabled(c)).apply()
        CapriService.current?.ears?.restartPassive() // (1.13.8) her ears start again, with the voiceprint model ready
    }

    /**
     * (1.13.4, community: "le pedí que recuerde mi voz y responde a los videos y no a mí") She used to learn from the first
     * 3 times she heard her name from anyone, so a video saying «Capri» could become "your" voice. Now she only learns while
     * you are enrolling (right after turning «Solo mi voz» on, or after «Olvidar mi voz»), from calls with her name of at
     * least a second, and never while another app is playing sound. Until she knows your voice, with the option on, she
     * ignores every voice instead of letting everybody through.
     */
    fun enrolling(c: Context) = enabled(c) && !ready(c) && prefs(c).getBoolean("enrolling", false)

    /** Records "your last accepted call" for a little looser comparison inside one conversation. */
    @Volatile private var lastOkAt = 0L

    /**
     * The voiceprint of a whole utterance ([print], from all its parts) said with her name, [ms] long, and whether other
     * audio [others] was playing: true when it's you.
     */
    fun accept(c: Context, print: JSONArray?, ms: Long = 2000, others: Boolean = false): Boolean {
        if (!enabled(c)) return true
        val v = print?.let { a -> DoubleArray(a.length()) { a.optDouble(it) } }?.takeIf { it.size >= 32 }
        val p = prefs(c)
        val n = p.getInt("samples", 0)
        val mine = runCatching { JSONArray(p.getString("print", "[]")).let { a -> DoubleArray(a.length()) { a.optDouble(it) } } }.getOrNull()
        if (n < LEARN || mine == null || (v != null && mine.size != v.size)) {
            // (1.13.6, community: "a veces responde y a veces no, mayormente no") until she knows your voice she answers
            // normally; she never goes deaf. (1.13.8, "hice olvidar mi voz y no pasa nada") while you are teaching her, every
            // sample says what happened: learned (n of 3), too short, or something else playing.
            if (!p.getBoolean("enrolling", false)) {
                Diag.add("I", "ears: she doesn't know your voice yet, answered anyway")
                teach(c)
                return true
            }
            if (others) { note(c, R.string.ears_onlyme_quiet); return true }
            if (v == null && !WakeWord.Models.installed(c, MODEL)) {
                WakeWord.Models.fetch(c, MODEL, anyNetwork = true) { CapriService.current?.ears?.restartPassive() }
                note(c, R.string.ears_onlyme_nomodel)
                return true
            }
            if (v == null || ms < MIN_LEARN_MS) {
                Diag.add("I", "ears: voice sample too short for a voiceprint (${ms} ms, ${if (v == null) "no print" else "print"})")
                note(c, R.string.ears_onlyme_longer)
                return true
            }
            val base = mine?.takeIf { it.size == v.size }
            save(c, mean(base, if (n == 0) 0 else n, v), n + 1)
            Diag.add("I", "ears: learning your voice (${n + 1}/$LEARN)")
            if (n + 1 >= LEARN) { p.edit().putBoolean("enrolling", false).apply(); note(c, R.string.ears_onlyme_ready) }
            else note(c, R.string.ears_onlyme_learning, n + 1, LEARN)
            return true
        }
        // a voiceprint too short to tell: let it through only when nothing else is playing
        if (v == null) return !others
        val sim = cosine(mine, v)
        val now = android.os.SystemClock.elapsedRealtime()
        val need = SAME + (if (others) 0.06 else 0.0) - (if (now - lastOkAt < 30_000) 0.08 else 0.0)
        if (sim >= need) {
            lastOkAt = now
            // it keeps learning, slowly, only from clear calls of yours with nothing else playing
            if (!others && sim >= SAME + 0.1 && ms >= MIN_LEARN_MS) save(c, mean(mine, minOf(n, 20), v), n + 1)
            return true
        }
        Diag.add("I", "ears: not your voice (${"%.2f".format(sim)}), ignored")
        return false
    }

    @Volatile private var noteAt = 0L

    /** What happened with a sample while teaching her, on the screen (not more than one every 4 s). */
    private fun note(c: Context, res: Int, vararg args: Any) {
        val now = android.os.SystemClock.elapsedRealtime()
        if (res != R.string.ears_onlyme_ready && now - noteAt < 4000L) return
        noteAt = now
        android.os.Handler(android.os.Looper.getMainLooper()).post {
            runCatching { android.widget.Toast.makeText(c.applicationContext, c.applicationContext.getString(res, *args), android.widget.Toast.LENGTH_LONG).show() }
        }
    }

    @Volatile private var taughtAt = 0L

    /** A short note, at most every 30 minutes: how to teach her your voice. */
    private fun teach(c: Context) {
        val now = android.os.SystemClock.elapsedRealtime()
        if (taughtAt != 0L && now - taughtAt < 30 * 60_000L) return
        taughtAt = now
        android.os.Handler(android.os.Looper.getMainLooper()).post {
            runCatching { android.widget.Toast.makeText(c.applicationContext, R.string.ears_onlyme_teach, android.widget.Toast.LENGTH_LONG).show() }
        }
    }

    private fun mean(old: DoubleArray?, n: Int, v: DoubleArray): DoubleArray =
        if (old == null || n == 0) v.copyOf() else DoubleArray(v.size) { (old[it] * n + v[it]) / (n + 1) }

    private fun save(c: Context, v: DoubleArray, n: Int) {
        prefs(c).edit().putString("print", JSONArray(v.map { "%.5f".format(java.util.Locale.ROOT, it).toDouble() }).toString()).putInt("samples", n).apply()
    }

    private fun cosine(a: DoubleArray, b: DoubleArray): Double {
        var dot = 0.0; var na = 0.0; var nb = 0.0
        for (i in a.indices) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
        return if (na == 0.0 || nb == 0.0) 0.0 else dot / (sqrt(na) * sqrt(nb))
    }
}
