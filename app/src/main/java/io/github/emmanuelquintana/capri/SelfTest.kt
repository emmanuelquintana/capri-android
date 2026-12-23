package io.github.emmanuelquintana.capri

import android.app.Activity
import android.app.Dialog
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * (1.17.0, «Probar mi configuración») The tests run HERE, in the app's own window, one bar for each: the microphone (a live level
 * for 3 s), her ears, your AI and your Fish voice. Nothing depends on her service or her page, so it works with Capri off (she is
 * not woken, nothing appears on screen). What each one costs: the microphone nothing leaves the phone; her ears nothing; the AI
 * only asks the service for its list of models (free; it tells a rejected key from a good one); Fish one word, as before.
 * The verdict words are the same as the PC's and her voice's (selftest-core.js, generated into strings.xml).
 */
object SelfTest {
    private val main = Handler(Looper.getMainLooper())
    private val GOOD = setOf("mic.ok", "ears.ok", "ai.ok", "ai.free", "ai.skip", "fish.ok", "fish.none")
    // optional and not set up: not a problem, but not a tick either
    private val OPTIONAL = setOf("fish.none")

    private class Row(val name: Int, val bar: View, val msg: TextView) {
        var k = 0f
        fun draw(color: Int, value: Float) {
            k = value.coerceIn(0f, 1f)
            bar.background = Ui.Bar(color, Hud.LINE).also { it.k = k }
        }
    }

    private fun text(key: String): Int = when (key) {
        "mic.ok" -> R.string.selftest_r_mic_ok; "mic.busy" -> R.string.selftest_r_mic_busy; "mic.perm" -> R.string.selftest_r_mic_perm; "mic.quiet" -> R.string.selftest_r_mic_quiet
        "mic.silent" -> R.string.selftest_r_mic_silent; "mic.none" -> R.string.selftest_r_mic_none
        "ears.ok" -> R.string.selftest_r_ears_ok; "ears.off" -> R.string.selftest_r_ears_off
        "ears.model" -> R.string.selftest_r_ears_model; "ears.busy" -> R.string.selftest_r_ears_busy
        "ears.err" -> R.string.selftest_r_ears_err
        "ai.ok" -> R.string.selftest_r_ai_ok; "ai.free" -> R.string.selftest_r_ai_free
        "ai.key" -> R.string.selftest_r_ai_key; "ai.quota" -> R.string.selftest_r_ai_quota
        "ai.down" -> R.string.selftest_r_ai_down; "ai.offline" -> R.string.selftest_r_ai_offline
        "ai.skip" -> R.string.selftest_r_ai_skip
        "fish.ok" -> R.string.selftest_r_fish_ok; "fish.none" -> R.string.selftest_r_fish_none
        "fish.badkey" -> R.string.selftest_r_fish_badkey; "fish.credit" -> R.string.selftest_r_fish_credit
        else -> R.string.selftest_r_fish_net
    }

    /** The window with the four bars; [done] runs when it has finished (or was closed). */
    fun show(a: Activity, ui: Ui, onFish: () -> Unit = {}, done: () -> Unit) {
        val dialog = Dialog(a)
        val rows = listOf(R.string.selftest_step_mic, R.string.selftest_step_ears, R.string.selftest_step_ai, R.string.selftest_step_fish).map { name ->
            val msg = ui.text("", 12f, Hud.PAPER_2, ui.body)
            val bar = View(a)
            Row(name, bar, msg).also { it.draw(Hud.YELLOW, 0f) }
        }
        val head = ui.text(a.getString(R.string.selftest_running), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }
        val title = ui.label(a.getString(R.string.selftest_title))
        val fishBtn = ui.button(a.getString(R.string.fish_key), Ui.Kind.GREEN) { dialog.dismiss(); onFish() }.apply { visibility = View.GONE }
        val close = ui.button(a.getString(R.string.selftest_close), Ui.Kind.LINE) { dialog.dismiss() }
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(title)
            addView(head, ui.block(6))
            rows.forEach { r ->
                addView(ui.text(a.getString(r.name).uppercase(), 12f, Hud.PAPER, ui.mono).apply { letterSpacing = 0.1f }, ui.block(14))
                addView(r.bar, LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, ui.dpi(10)).apply { topMargin = ui.dpi(5) })
                addView(r.msg, ui.block(4))
            }
            addView(fishBtn, ui.block(12))
            addView(close, ui.block(if (fishBtn.visibility == View.GONE) 16 else 8))
        }
        val pad = FrameLayout(a).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.setCancelable(true)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((a.resources.displayMetrics.widthPixels * 0.92).toInt(), WRAP_CONTENT)
        dialog.show()

        // (she's on screen: she steps aside while this window is open, and comes back when it closes; she never covers the result)
        val svc = CapriService.current
        val stowed = svc != null && svc.pageReady && svc.onScreen
        if (stowed) svc?.overlay?.emit("capri:command", JSONObject().put("name", "stow").toString())
        var gone = false
        dialog.setOnDismissListener {
            gone = true
            if (stowed) CapriService.current?.overlay?.emit("capri:command", JSONObject().put("name", "unstow").toString())
            main.post(done)
        }
        val app = a.applicationContext
        kotlin.concurrent.thread(name = "capri-selftest") {
            val results = mutableListOf<String>()
            // finishes one row: its bar full, in her green or her red, and what it found
            fun end(row: Row, key: String) {
                results.add(key)
                main.post { val c = if (key in OPTIONAL) Hud.PAPER_3 else if (key in GOOD) Hud.GREEN else Hud.MANE; row.draw(c, 1f); row.msg.setTextColor(c); row.msg.text = a.getString(text(key)) }
            }
            // a bar that creeps along while something waits for the network
            fun waiting(row: Row, work: () -> String) {
                var stop = false
                val tick = object : Runnable {
                    override fun run() { if (stop || gone) return; row.draw(Hud.YELLOW, row.k + (0.9f - row.k) * 0.07f); main.postDelayed(this, 120) }
                }
                main.post(tick)
                val key = try { work() } finally { stop = true }
                end(row, key)
            }

            // 1. the microphone: its level, live, for 3 s
            val mic = rows[0]
            val micKey = listen(app) { level, t -> main.post { if (!gone) mic.draw(Hud.YELLOW, level) ; if (!gone) mic.msg.text = "● " + (3 - t).coerceAtLeast(1) } }
            end(mic, micKey)
            if (gone) return@thread
            // 2. her ears: what she already knows of them
            waiting(rows[1]) { Thread.sleep(500); ears(app) }
            if (gone) return@thread
            // 3. the AI
            waiting(rows[2]) { ai(app) }
            if (gone) return@thread
            // 4. Fish
            waiting(rows[3]) {
                when (val s = runCatching { Doctor.fish(app).optString("state") }.getOrDefault("net")) { "none", "ok", "badkey", "credit" -> "fish.$s"; else -> "fish.net" }
            }
            Doctor.markTested(app)
            val bad = results.count { it !in GOOD }
            main.post {
                if (!gone) {
                    title.text = "// " + a.getString(R.string.selfcheck_button).uppercase()
                    if ("fish.none" in results) fishBtn.visibility = View.VISIBLE
                    head.text = if (bad == 0) a.getString(R.string.selftest_all_ok) else if (bad == 1) a.getString(R.string.selftest_some_one) else a.getString(R.string.selftest_some, bad)
                    head.setTextColor(if (bad == 0) Hud.GREEN else Hud.MANE)
                }
            }
        }
    }

    /** 3 s of the microphone: [level] 0..1 as it comes, and the verdict (silent: only zeros; quiet: never louder than about -31 dBFS). */
    private fun listen(app: android.content.Context, level: (Float, Int) -> Unit): String {
        if (!Ears.allowed(app)) return "mic.perm"
        if (MicGuard.reason(app).isNotEmpty()) return "mic.busy"
        // her ears hold the microphone while she is on: they step aside for the test (the same lease a song uses), and come back
        val ears = CapriService.current?.ears
        var lent = false
        if (ears != null) {
            if (!ears.reserveMic()) return "mic.busy"
            lent = true
            if (!ears.awaitMic()) { ears.returnMic(); return "mic.busy" }
        }
        val rate = 16_000
        val min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val rec = try {
            AudioRecord(MediaRecorder.AudioSource.MIC, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, rate))
        } catch (e: Exception) { if (lent) ears?.returnMic(); return "mic.none" }
        if (rec.state != AudioRecord.STATE_INITIALIZED) { rec.release(); if (lent) ears?.returnMic(); return "mic.none" }
        return try {
            val buf = ShortArray(rate / 10)
            var peak = 0
            var total = 0
            var shown = 0f
            val start = System.currentTimeMillis()
            rec.startRecording()
            while (System.currentTimeMillis() - start < 3000) {
                val n = rec.read(buf, 0, buf.size)
                if (n <= 0) break
                var p = 0
                for (i in 0 until n) p = maxOf(p, kotlin.math.abs(buf[i].toInt()))
                peak = maxOf(peak, p)
                total += n
                shown = maxOf((p / 9000f).coerceAtMost(1f), shown * 0.75f)
                level(shown, ((System.currentTimeMillis() - start) / 1000).toInt())
            }
            if (total < rate / 2) "mic.none" else if (peak <= 2) "mic.silent" else if (peak < 1200) "mic.quiet" else "mic.ok"
        } catch (e: Exception) { "mic.none" } finally { runCatching { rec.stop() }; rec.release(); if (lent) ears?.returnMic() }
    }

    private fun ears(app: android.content.Context): String {
        val f = Doctor.facts(app)
        val status = f.optString("ears")
        return when {
            !f.optBoolean("voiceOn") -> "ears.off"
            f.optString("busy").isNotEmpty() -> "ears.busy"
            f.optBoolean("noModel") -> "ears.model"
            status == "silenced" || status.startsWith("error") -> "ears.err"
            else -> "ears.ok"
        }
    }

    // the services that list their models with a Bearer key (llm.js); the free AI lists them without one
    private val LISTS = mapOf(
        "openrouter" to "https://openrouter.ai/api/v1/models", "openai" to "https://api.openai.com/v1/models",
        "groq" to "https://api.groq.com/openai/v1/models", "gemini" to "https://generativelanguage.googleapis.com/v1beta/openai/models",
        "deepseek" to "https://api.deepseek.com/v1/models", "mistral" to "https://api.mistral.ai/v1/models",
    )

    /** Free: only asks the service for its model list, which a wrong key turns down and an exhausted quota (429) answers too. */
    private fun ai(app: android.content.Context): String {
        val store = Store(app)
        val provider = store.configString("provider") ?: "pollinations"
        val free = provider == "pollinations"
        val url = if (free) "https://text.pollinations.ai/models" else LISTS[provider] ?: return "ai.skip"
        var key = ""
        if (!free) {
            val sealed = runCatching { JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys")?.optString(provider) }.getOrNull().orEmpty()
            key = runCatching { store.open(sealed) }.getOrDefault("").split(Regex("[\\s,;]+")).firstOrNull { it.isNotBlank() }.orEmpty()
            if (key.isEmpty()) return "ai.key"
        }
        val code = try {
            val h = URL(url).openConnection() as HttpURLConnection
            h.connectTimeout = 8000; h.readTimeout = 8000
            h.setRequestProperty("User-Agent", "Capri-Android")
            if (key.isNotEmpty()) h.setRequestProperty("Authorization", "Bearer $key")
            try { h.responseCode } finally { h.disconnect() }
        } catch (e: java.net.UnknownHostException) { return "ai.offline" } catch (e: java.net.SocketTimeoutException) { return "ai.down" } catch (e: Exception) { return "ai.offline" }
        return when {
            code in 200..299 -> if (free) "ai.free" else "ai.ok"
            code == 401 || code == 403 -> "ai.key"
            code == 429 -> "ai.quota"
            else -> "ai.down"
        }
    }
}
