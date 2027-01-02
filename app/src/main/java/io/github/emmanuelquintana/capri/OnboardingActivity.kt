package io.github.emmanuelquintana.capri

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/**
 * Her welcome, the first time the app opens: she boots up, says hello, asks what to call you,
 * which AI answers her, and walks through each permission saying what it's for. Then she starts.
 * Seven pages, each arriving with a glitch and her line typed out as on her panel. (1.17) Her AI and her voice (Fish)
 * are optional and explained step by step; each of those pages reads its explanation aloud: with her clips (ClipSay) in
 * es and en, and with the phone's voice (GuideVoice) in the other 7 languages, which have no recorded voice.
 */
class OnboardingActivity : Activity() {
    override fun attachBaseContext(newBase: android.content.Context) = super.attachBaseContext(Lang.wrap(newBase))

    private lateinit var ui: Ui
    private lateinit var page: LinearLayout
    private lateinit var scroll: ScrollView
    private lateinit var steps: LinearLayout
    private lateinit var count: TextView
    private lateinit var nav: LinearLayout
    private lateinit var back: TextView
    private lateinit var next: TextView
    private var at = 0
    private var name = ""
    private var only = -1 // just one page (Settings: her AI), then back
    private val flow = OnboardingFlow.flow // (1.17) the pages you meet, in order (the AI page is off the line)
    private var aiDetour = false // (1.17) her AI was opened from the ready page: its Back and its end go back there

    // her AI page
    private var aiChoice = "pollinations"
    private var aiKeyed = CapriSettings.KEYED[0]
    private var keyField: EditText? = null
    private var ipField: EditText? = null
    private var aiStatus: TextView? = null
    private var checking = false

    // (1.17) her voice page: the Fish key, optional
    private var fishField: EditText? = null
    private var fishStatus: TextView? = null
    private var fishChecking = false

    // (1.17) read aloud with the phone's voice, on the pages that explain something
    private val clips = ClipSay(this)
    private val guideVoice = GuideVoice(this) // the phone's voice: only where the app's language has no recorded voice
    private var reading = false

    // her permissions page, refreshed when you come back from Android's settings
    private val permRows = mutableListOf<() -> Unit>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Diag.init(this)
        window.statusBarColor = Hud.INK
        window.navigationBarColor = Hud.INK
        ui = Ui(this)
        ui.motionLevel = ui.motionFrom(this)
        name = CapriSettings.name(this)

        val root = FrameLayout(this).apply { background = Hud.Backdrop(ui.dp(3f)) }
        val frame = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        // where you are: six segments and 01/06
        val top = ui.row().apply { setPadding(ui.dpi(20), ui.dpi(20), ui.dpi(20), ui.dpi(4)) }
        steps = ui.row()
        for (i in flow.indices) steps.addView(View(this), LinearLayout.LayoutParams(0, ui.dpi(4), 1f).apply { rightMargin = ui.dpi(4) })
        top.addView(steps, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        count = ui.text("", 11f, Hud.PAPER_3, ui.mono).apply { setPadding(ui.dpi(10), 0, 0, 0) }
        top.addView(count)
        frame.addView(top)

        page = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(16), ui.dpi(20), ui.dpi(24)) }
        scroll = ScrollView(this).apply { isFillViewport = true; addView(page) }
        frame.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))

        nav = ui.row().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), ui.dpi(20)) }
        back = ui.button(getString(R.string.ob_back), Ui.Kind.LINE) { go(before(at)) }
        next = ui.button(getString(R.string.ob_next)) { onNext() }
        nav.addView(back, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = ui.dpi(12) })
        nav.addView(next, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        frame.addView(nav)

        root.addView(frame)
        ui.underSystemBars(root) { t, b -> frame.setPadding(0, t, 0, b) }
        setContentView(root)
        only = intent.getIntExtra(EXTRA_ONLY, -1)
        if (only >= 0) top.visibility = View.GONE
        go(if (only >= 0) only else intent.getIntExtra("resumeAt", 0).takeIf { it in flow } ?: 0) // (1.17) after changing the language here, the welcome comes back to the same page
    }

    override fun onResume() {
        super.onResume()
        permRows.forEach { it() }
    }

    override fun onDestroy() {
        clips.stop()
        guideVoice.shutdown()
        super.onDestroy()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        permRows.forEach { it() }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (at > 0 && only < 0) go(before(at)) else super.onBackPressed()
    }

    private val callMe get() = name.ifBlank { getString(R.string.choom) }

    private fun go(to: Int) {
        if (only >= 0 && to != only) {
            finish()
            return
        }
        if (to < 0 || to >= PAGES) return
        hideKeyboard()
        clips.stop() // (1.17) a page's voice stops when you change page
        guideVoice.stop()
        reading = false
        at = to
        page.removeAllViews()
        permRows.clear()
        val pos = OnboardingFlow.position(at, aiDetour) // (1.17) the bar and the 01/06 count show the pages you meet
        for (i in flow.indices) steps.getChildAt(i).background = Hud.Plate(if (i <= pos) Hud.YELLOW else Hud.LINE_STRONG, 0, cut = 0f, stroke = 0f, offset = 0f)
        count.text = "%02d/%02d".format(pos + 1, flow.size)
        nav.visibility = if (at == 0) View.GONE else View.VISIBLE
        back.visibility = if (at > 0) View.VISIBLE else View.GONE
        next.text = getString(if (only < 0 && at == flow.last()) R.string.main_start else if (only >= 0) R.string.ai_use else R.string.ob_next).uppercase()
        scroll.scrollTo(0, 0)
        if (at > 0 && ui.motionLevel > 0) { // (1.17) each page glides in from the right, not a hard cut
            page.alpha = 0f; page.translationX = ui.dp(20f)
            page.animate().alpha(1f).translationX(0f).setDuration(220).setInterpolator(android.view.animation.DecelerateInterpolator(1.8f)).start()
        } else { page.alpha = 1f; page.translationX = 0f }
        when (at) {
            0 -> boot()
            1 -> namePage()
            2 -> aiPage()
            3 -> voicePage()
            4 -> permsPage()
            5 -> sizePage()
            6 -> donePage()
        }
    }

    private fun onNext() {
        when (at) {
            1 -> {
                val typed = (page.findViewWithTag<EditText>("name"))?.text?.toString()?.trim().orEmpty()
                if (typed.isNotEmpty() && typed != name) {
                    name = typed
                    CapriSettings.setName(this, typed)
                }
                go(after(1))
            }
            2 -> useAi()
            3 -> saveFishKey { go(after(3)) } // (1.17) her voice: a typed key is checked and kept; blank, it just goes on
            4 -> if (Settings.canDrawOverlays(this)) go(after(4)) else Toast.makeText(this, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
            5 -> go(after(5))
            6 -> finishAndStart()
            else -> go(after(at))
        }
    }

    // (1.17) the line of pages (OnboardingFlow): the next and the back of each page, and where her AI leads
    private fun after(i: Int) = OnboardingFlow.after(i)
    private fun before(i: Int) = OnboardingFlow.before(i, aiDetour)
    private fun afterAi() = OnboardingFlow.afterAi(aiDetour)

    // ---------- her line on each page: her face, what she says typed out ----------

    private fun says(face: String, line: String, quote: String? = null) {
        val row = ui.row().apply { gravity = Gravity.TOP }
        val frame = FrameLayout(this).apply {
            background = Hud.Plate(Hud.INK_2, Hud.YELLOW, Hud.MANE, cut = ui.dp(10f), stroke = ui.dp(2f), offset = ui.dp(4f))
            setPadding(ui.dpi(3), ui.dpi(3), ui.dpi(7), ui.dpi(7))
            addView(ImageView(this@OnboardingActivity).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                ui.face(face)?.let { setImageBitmap(it) }
            }, FrameLayout.LayoutParams(ui.dpi(64), ui.dpi(64)))
        }
        row.addView(frame)
        val words = ui.col().apply { setPadding(ui.dpi(14), 0, 0, 0) }
        words.addView(ui.text("/// CAPRI", 11f, Hud.MANE, ui.mono).apply { letterSpacing = 0.12f })
        val said = ui.text("", 21f, Hud.PAPER, ui.head).apply { setLineSpacing(0f, 1.1f) }
        words.addView(said, ui.block(4))
        row.addView(words, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        page.addView(row)
        ui.glitchIn(row)
        typeReserved(said, line)
        if (quote != null) {
            val q = ui.text(quote, 15f, Hud.PAPER_2, ui.body).apply {
                setLineSpacing(0f, 1.2f)
                setPadding(ui.dpi(12), 0, 0, 0)
                background = LeftRule()
            }
            page.addView(q, ui.block(16))
            ui.glitchIn(q, 250)
        }
    }

    /**
     * (1.17) Her line typed out, with its whole height kept from the first letter: the rest is drawn transparent, so the
     * title never grows (or reads cut: «¿Cómo quieres que te») while it is still being typed, in any language.
     */
    private fun typeReserved(view: TextView, line: String) {
        view.tag = line
        var i = 0
        fun paint() {
            val sp = android.text.SpannableString(line)
            if (i < line.length) sp.setSpan(android.text.style.ForegroundColorSpan(android.graphics.Color.TRANSPARENT), i, line.length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            view.text = sp
        }
        paint()
        val tick = object : Runnable {
            override fun run() {
                if (view.tag !== line || isFinishing) return
                i = minOf(line.length, i + 1)
                paint()
                if (i < line.length) view.postDelayed(this, 22L)
            }
        }
        view.postDelayed(tick, 22L)
    }

    /** The cyan rule down the left of her quotes. */
    private class LeftRule : android.graphics.drawable.Drawable() {
        private val p = android.graphics.Paint().apply { color = Hud.GREEN }
        override fun draw(c: android.graphics.Canvas) {
            c.drawRect(bounds.left.toFloat(), bounds.top.toFloat(), bounds.left + 4f, bounds.bottom.toFloat(), p)
        }
        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: android.graphics.ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = android.graphics.PixelFormat.TRANSLUCENT
    }

    // ---------- 01: she boots ----------

    private fun boot() {
        page.gravity = Gravity.CENTER_VERTICAL
        val head = ui.text("", 12f, Hud.GREEN, ui.mono).apply { letterSpacing = 0.14f }
        page.addView(head)
        val big = ui.text("CAPRI", 64f, Hud.YELLOW, ui.head).apply { letterSpacing = 0.06f; includeFontPadding = false; alpha = 0f }
        page.addView(big, ui.block(6))
        val bar = Ui.Bar(Hud.GREEN, Hud.LINE)
        page.addView(View(this).apply { background = bar }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(6)).apply { topMargin = ui.dpi(18) })
        val link = ui.text(getString(R.string.ob_linking), 12f, Hud.PAPER_3, ui.mono)
        page.addView(link, ui.block(8))
        val hello = ui.col()
        page.addView(hello, ui.block(28))
        ui.type(head, "/// PROJECT CAPRICORN", 40) {
            ui.glitchIn(big)
            ui.fill(bar, 1300) {
                link.text = "OK · v${Beta.base}"
                link.setTextColor(Hud.GREEN)
                val keep = page
                page = hello
                says("smug", getString(R.string.ob_hello))
                page = keep
                val start = ui.button(getString(R.string.ob_start)) { page.gravity = Gravity.TOP; go(1) }
                hello.addView(start, ui.block(26))
                ui.glitchIn(start, 900)
                // (1.15, Emma) already have an account: sign in here, skip the welcome and the tour, and bring everything back
                val have = ui.button(getString(R.string.ob_have_account), Ui.Kind.LINE) { signInChoice() }
                hello.addView(have, ui.block(10))
                ui.glitchIn(have, 1100)
            }
        }
    }

    // ---------- (1.15) «Ya tengo cuenta»: sign in, restore the copy, skip the welcome and the tour ----------

    private fun signInChoice() {
        android.app.AlertDialog.Builder(this).setTitle(R.string.ob_have_account)
            .setItems(arrayOf(getString(R.string.account_google), getString(R.string.account_email))) { _, which ->
                if (which == 0) {
                    Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
                    Account.withGoogle(this) { why -> runOnUiThread { if (why == null) bringBack() else if (why != 0) Toast.makeText(this, why, Toast.LENGTH_LONG).show() } }
                } else emailSignIn()
            }.show()
    }

    private fun emailSignIn() {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        val email = ui.field(getString(R.string.account_mail_hint)).apply { inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS }
        val pass = ui.field(getString(R.string.account_pass_hint), secret = true)
        box.addView(email, ui.block(4))
        box.addView(pass, ui.block(8))
        android.app.AlertDialog.Builder(this).setTitle(R.string.account_email).setView(box)
            .setPositiveButton(R.string.account_enter) { _, _ ->
                Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
                background({ Account.withEmail(this, email.text.toString(), pass.text.toString(), false) }) { bringBack() }
            }
            .setNegativeButton(R.string.account_forgot) { _, _ ->
                background({ Account.resetPassword(email.text.toString()) }) { Toast.makeText(this, R.string.account_reset_sent, Toast.LENGTH_LONG).show() }
            }.show()
    }

    private fun background(work: () -> Unit, then: () -> Unit) {
        Threads.make {
            val why = try { work(); null } catch (f: Account.Failed) { f.why } catch (_: Exception) { R.string.account_err_other }
            runOnUiThread { if (isFinishing) return@runOnUiThread; if (why == null) then() else Toast.makeText(this, why, Toast.LENGTH_LONG).show() }
        }.start()
    }

    /** Signed in: her copy of you comes back and the welcome and the tour are skipped. With no copy yet, the welcome goes on as usual. */
    private fun bringBack() {
        Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
        Threads.make {
            // (1.16.2, Emma: «el login no jala») you're already in: if the copy can't come now (the server's daily
            // limit, no connection) the reason is shown and the welcome goes on, instead of leaving you on this page
            val (copy, why) = try {
                val c = Account.download(this)?.third
                c?.let { Account.restore(this, it) }
                c to null
            } catch (f: Account.Failed) {
                null to f.why
            } catch (e: Exception) {
                Diag.add("W", "account: bring back ${e.javaClass.simpleName}")
                null to R.string.account_err_other
            }
            runOnUiThread {
                if (isFinishing) return@runOnUiThread
                if (copy != null) { Toast.makeText(this, R.string.account_restored, Toast.LENGTH_LONG).show(); finishAndStart(); return@runOnUiThread }
                Toast.makeText(this, why ?: R.string.account_empty, Toast.LENGTH_LONG).show()
                page.gravity = Gravity.TOP; name = CapriSettings.name(this); go(1)
            }
        }.start()
    }

    // ---------- 02: what she calls you ----------

    private fun namePage() {
        page.gravity = Gravity.TOP
        says("look", getString(R.string.ob_name_line), getString(R.string.ob_name_how))
        val field = ui.field(getString(R.string.ob_name_hint)).apply {
            tag = "name"
            setText(name)
            setSelection(text.length)
            filters = arrayOf(android.text.InputFilter.LengthFilter(24))
            setOnEditorActionListener { _, _, _ -> onNext(); true }
        }
        page.addView(field, ui.block(24))
        ui.glitchIn(field, 400)
        // suggestions: what she calls everyone, until you say
        val chips = ui.row()
        for (s in listOf("choom", "jefe", "netrunner")) {
            chips.addView(ui.button(s, Ui.Kind.LINE) { field.setText(s); field.setSelection(clampCursor(s.length, field.text?.length ?: 0)) },
                LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = ui.dpi(8) })
        }
        page.addView(chips, ui.block(14))
        ui.glitchIn(chips, 550)
        // (1.17) the language: the phone's by default, changed right here (three rows of the nine, each in its own words)
        page.addView(ui.text(getString(R.string.ob_lang), 12f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.08f }, ui.block(22))
        val now = Lang.current(this)
        val langs = Lang.LANGS
        for (rowCodes in langs.chunked(3)) {
            val row = ui.row()
            for (code in rowCodes) {
                row.addView(ui.button(Lang.name(code), if (code == now) Ui.Kind.GREEN else Ui.Kind.LINE) {
                    if (code == now) return@button
                    val typed = (page.findViewWithTag<EditText>("name"))?.text?.toString()?.trim().orEmpty()
                    if (typed.isNotEmpty()) { name = typed; CapriSettings.setName(this, typed) }
                    Lang.set(this, code)
                    intent.putExtra("resumeAt", 1)
                    recreate()
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = ui.dpi(6); bottomMargin = ui.dpi(6) })
            }
            page.addView(row, ui.block(6))
        }
    }

    // ---------- 03: her AI ----------

    private fun aiPage() {
        page.gravity = Gravity.TOP
        aiChoice = CapriSettings.provider(this).let { if (it == "ollama" || it == "pollinations" || CapriSettings.KEYED.any { k -> k.id == it }) it else "pollinations" }
        CapriSettings.KEYED.firstOrNull { it.id == aiChoice }?.let { aiKeyed = it }
        val line = getString(R.string.ob_ai_line, callMe)
        val how = getString(R.string.ob_ai_how)
        says("smug", line, how)
        listen("guide.ob.s1", "$line $how")
        // (1.17, Emma) the answer for whoever doesn't know which to pick, above the options
        val help = ui.card(Hud.CYAN).apply {
            addView(ui.text(getString(R.string.ob_ai_help), 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.15f) })
        }
        page.addView(help, ui.block(18))
        val options = ui.col()
        page.addView(options, ui.block(14))
        aiStatus = ui.text("", 14f, Hud.GREEN, ui.mono)
        fun draw() {
            options.removeAllViews()
            options.addView(aiOption("pollinations", R.string.ai_free_title, R.string.ai_free_how, ::draw))
            options.addView(aiOption("keyed", R.string.ai_key_title, R.string.ai_key_how, ::draw), ui.block(10))
            options.addView(aiOption("ollama", R.string.ai_pc_title, R.string.ai_pc_how, ::draw), ui.block(10))
            // (1.12.0, Emma: "dependiendo de qué modelos tengan claves fueran cuadrados debajo de Ollama, como
            // configuraciones individuales") one card for each AI with a key saved: which of its models she uses
            for (p in CapriSettings.KEYED) if (CapriSettings.hasKey(this, p.id)) options.addView(modelCard(p, ::draw), ui.block(10))
            options.addView(aiStatus, ui.block(12))
        }
        draw()
        for (i in 0 until options.childCount) ui.glitchIn(options.getChildAt(i), 300L + i * 90)
        val skip = ui.text(getString(R.string.ob_skip).uppercase(), 13f, Hud.PAPER_2, ui.mono).apply {
            letterSpacing = 0.08f
            gravity = Gravity.CENTER
            minimumHeight = ui.dpi(48) // (1.17) thumb-sized
            setPadding(0, ui.dpi(8), 0, ui.dpi(8))
            isClickable = true
            setOnClickListener { go(afterAi()) }
        }
        page.addView(skip)
    }

    // ---------- (1.17) 04: her voice, from Fish Audio (optional) ----------

    private fun voicePage() {
        page.gravity = Gravity.TOP
        val line = getString(R.string.ob_voice_line)
        val how = getString(R.string.ob_voice_how)
        says("thinking", line, how)
        listen("guide.ob.s2", "$line $how ${getString(R.string.ob_voice_optional)}")
        // the three steps, numbered, in plain words
        page.addView(ui.card(Hud.CYAN).apply {
            addView(ui.text(getString(R.string.ob_voice_steps), 16f, Hud.PAPER, ui.head).apply { setLineSpacing(0f, 1.3f) })
        }, ui.block(18))
        page.addView(ui.text(getString(R.string.ob_voice_optional), 14f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(14))
        page.addView(ui.button(getString(R.string.ob_voice_get) + " ↗", Ui.Kind.LINE) {
            runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(FISH_KEYS))) }
        }, ui.block(12))
        val f = ui.field(getString(R.string.fish_key_hint), secret = true).apply {
            setOnEditorActionListener { _, _, _ -> saveFishKey { go(after(3)) }; true }
        }
        fishField = f
        page.addView(ui.withPaste(f), ui.block(12))
        val status = ui.text(if (FishVoice.hasKey(this)) getString(R.string.ob_voice_have) else "", 14f, Hud.GREEN, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        fishStatus = status
        page.addView(status, ui.block(8))
        page.addView(ui.button(getString(R.string.ob_voice_save), Ui.Kind.GREEN) { saveFishKey { go(after(3)) } }, ui.block(10))
        // the way out, as big as the next button: no key is fine
        page.addView(ui.button(getString(R.string.ob_voice_skip)) { go(after(3)) }, ui.block(18))
    }

    /**
     * (1.17) Her Fish key, typed here: checked and kept the same way as «Poner mi clave» in Ajustes (FishVoice.setKey,
     * on a thread). Blank, nothing to check: [then] at once. Good key: its line shows, then [then]. Bad: why, and it stays.
     */
    private fun saveFishKey(then: () -> Unit) {
        if (fishChecking) return
        val typed = fishField?.text?.toString()?.trim().orEmpty()
        if (typed.isEmpty()) { then(); return }
        hideKeyboard()
        fishChecking = true
        fishStatus?.setTextColor(Hud.GREEN)
        fishStatus?.text = getString(R.string.ai_checking)
        Threads.make {
            val why = FishVoice.setKey(this, typed)
            runOnUiThread {
                fishChecking = false
                if (isFinishing || at != 3) return@runOnUiThread
                if (why == null) {
                    fishStatus?.setTextColor(Hud.GREEN)
                    fishStatus?.text = getString(R.string.fish_key_ok)
                    fishStatus?.postDelayed({ if (at == 3) then() }, 900)
                } else {
                    fishStatus?.setTextColor(Hud.RED)
                    fishStatus?.text = when (why) {
                        "badkey" -> getString(R.string.fish_key_bad)
                        "credit" -> getString(R.string.fish_key_credit)
                        else -> getString(R.string.fish_key_err, why)
                    }
                }
            }
        }.start()
    }

    // ---------- (1.17) read aloud: the page's explanation with the phone's voice, and a 🔊 to hear it again or silence it ----------

    /** Her voice only when «Leer en voz alta» and «Hablar» are on: the same rule as the guides (MainActivity.guideSpeak). */
    private fun speakOn() = getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("guideSpeak", true) && Store(this).configFlag("speak", true)

    /** The app's language has no recorded voice (the other 7): the page is read with the phone's voice. */
    private fun phoneVoice() = CapriVoice.voiceLang(Lang.current(this)) == null

    /** Her clip [prefix] in es and en; in the other 7 languages the page's [words] with the phone's voice. Nothing else sounds. */
    private fun sayPage(prefix: String, words: String) {
        if (clips.say(prefix, "guide") { reading = false }) return
        if (phoneVoice()) guideVoice.say(words)
    }

    /**
     * Says the page's explanation now and adds the 🔊 under the words, only when there is something to say: her clip
     * [prefix] exists, or the app's language has no recorded voice (then the phone's voice reads [words]).
     * Tap it while it talks to silence it, tap again to hear it. Otherwise there is no 🔊 and nothing sounds.
     */
    private fun listen(prefix: String, words: String) {
        clips.stop()
        guideVoice.stop()
        reading = false
        if (!speakOn() || (!clips.has(prefix) && !phoneVoice())) return
        val btn = ui.text("🔊", 20f, Hud.GREEN, ui.body).apply {
            gravity = Gravity.CENTER
            minimumWidth = ui.dpi(52)
            minimumHeight = ui.dpi(52)
            contentDescription = getString(R.string.ob_listen)
            isClickable = true
            setOnClickListener {
                if (reading) {
                    clips.stop()
                    guideVoice.stop()
                    reading = false
                } else {
                    reading = true
                    sayPage(prefix, words)
                }
            }
        }
        page.addView(btn, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = ui.dpi(12) })
        reading = true
        sayPage(prefix, words)
    }

    private fun isKeyed(id: String) = CapriSettings.KEYED.any { it.id == id }

    private fun aiOption(id: String, title: Int, how: Int, redraw: () -> Unit): View {
        val chosen = if (id == "keyed") isKeyed(aiChoice) else aiChoice == id
        val card = ui.card(if (chosen) Hud.YELLOW else Hud.LINE_STRONG, if (chosen) Hud.MANE else 0)
        // (1.17, Emma) the one to start with: free, no key, no account
        if (id == "pollinations") card.addView(ui.text(getString(R.string.ob_ai_recommended).uppercase(), 11f, Hud.YELLOW, ui.mono).apply { letterSpacing = 0.12f })
        val head = ui.row()
        head.addView(ui.text(if (chosen) "◆" else "◇", 16f, if (chosen) Hud.YELLOW else Hud.PAPER_3, ui.mono).apply { setPadding(0, 0, ui.dpi(10), 0) })
        head.addView(ui.text(getString(title), 17f, if (chosen) Hud.PAPER else Hud.PAPER_2, ui.head))
        card.addView(head)
        card.addView(ui.text(getString(how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        card.isClickable = true
        card.setOnClickListener {
            if (chosen) return@setOnClickListener
            aiChoice = if (id == "keyed") aiKeyed.id else id
            aiStatus?.text = ""
            redraw()
        }
        if (chosen && id == "keyed") {
            val chips = ui.row()
            for (p in CapriSettings.KEYED) {
                val on = p.id == aiKeyed.id
                chips.addView(ui.button(p.name + if (p.id in CapriSettings.SEES) " 👁" else "", if (on) Ui.Kind.GREEN else Ui.Kind.LINE) {
                    aiKeyed = p
                    aiChoice = p.id
                    redraw()
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = ui.dpi(8) })
            }
            card.addView(HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false; addView(chips) }, ui.block(12))
            card.addView(ui.text(getString(R.string.ai_sees), 12f, Hud.GREEN, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            val saved = CapriSettings.hasKey(this, aiKeyed.id)
            // (1.12.0) the keys you already saved for it, hidden: you see they're there
            val masked = CapriSettings.maskedKeys(this, aiKeyed.id)
            if (masked.isNotEmpty()) {
                card.addView(ui.text(getString(R.string.ai_keys_saved, masked.joinToString("\n")), 13f, Hud.YELLOW, ui.mono).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
                card.addView(ui.button(getString(R.string.ai_keys_forget), Ui.Kind.LINE) {
                    CapriSettings.forgetKeys(this, aiKeyed.id)
                    redraw()
                }, ui.block(6))
            }
            // (1.14.x) a key was saved but this phone can't read it any more: she says so, so it's pasted again
            if (CapriSettings.keyLost(this, aiKeyed.id)) {
                card.addView(ui.text(getString(R.string.ai_key_lost), 13f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            }
            // (1.17) the same three numbered steps as the voice page, then the link and the line
            card.addView(ui.text(getString(R.string.ob_ai_key_steps, aiKeyed.name), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(10))
            val f = ui.field(getString(if (saved) R.string.ai_key_saved_hint else R.string.ai_key_hint), secret = true)
            keyField?.text?.let { if (it.isNotEmpty()) f.setText(it) }
            keyField = f
            // what you copied, straight in: «Pegar» beside the line, like every key and id box (1.12.3)
            card.addView(ui.withPaste(f), ui.block(8))
            card.addView(ui.button(getString(R.string.ai_get_key) + " ↗", Ui.Kind.LINE) {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(aiKeyed.keyPage)))
            }, ui.block(10))
        }
        if (chosen && id == "ollama") {
            val f = ui.field(getString(R.string.ai_ip_hint)).apply {
                inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
                setText(ipField?.text ?: CapriSettings.ollamaHost(this@OnboardingActivity).takeIf { !it.startsWith("127.") })
            }
            ipField = f
            card.addView(f, ui.block(10))
        }
        return card
    }

    private val modelsOpen = HashSet<String>()
    private val modelsGot = HashMap<String, List<String>>()

    /** An AI with a key saved: its card, closed it says which model; open, its models to pick from. */
    private fun modelCard(p: CapriSettings.Provider, redraw: () -> Unit): View {
        val picked = CapriSettings.model(this, p.id)
        val open = p.id in modelsOpen
        val card = ui.card(if (open) Hud.CYAN else Hud.LINE_STRONG, if (open) Hud.MANE else 0)
        val head = ui.row().apply { gravity = Gravity.CENTER_VERTICAL }
        head.addView(ui.text(if (open) "▾" else "▸", 16f, if (open) Hud.CYAN else Hud.PAPER_3, ui.mono).apply { setPadding(0, 0, ui.dpi(10), 0) })
        head.addView(ui.text(getString(R.string.ai_model_title, p.name), 17f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        card.addView(head)
        card.addView(ui.text(picked.removePrefix("models/").ifEmpty { getString(R.string.ai_model_auto) }, 13f, if (picked.isEmpty()) Hud.PAPER_2 else Hud.GREEN, ui.mono), ui.block(4))
        card.isClickable = true
        card.setOnClickListener {
            if (!modelsOpen.remove(p.id)) modelsOpen.add(p.id)
            redraw()
        }
        if (!open) return card
        val list = modelsGot[p.id]
        if (list == null) {
            card.addView(ui.text(getString(R.string.ai_model_loading), 13f, Hud.PAPER_3, ui.mono), ui.block(10))
            Threads.make {
                val got = CapriSettings.models(this, p.id)
                runOnUiThread {
                    if (isFinishing) return@runOnUiThread
                    if (got.isNullOrEmpty()) {
                        modelsOpen.remove(p.id)
                        android.widget.Toast.makeText(this, R.string.ai_model_none, android.widget.Toast.LENGTH_LONG).show()
                    } else modelsGot[p.id] = got
                    redraw()
                }
            }.start()
            return card
        }
        fun row(label: String, value: String) {
            val on = value == picked
            card.addView(ui.row().apply {
                gravity = Gravity.CENTER_VERTICAL
                setPadding(0, ui.dpi(9), 0, ui.dpi(9))
                addView(ui.text(if (on) "◆" else "◇", 14f, if (on) Hud.YELLOW else Hud.PAPER_3, ui.mono).apply { setPadding(0, 0, ui.dpi(10), 0) })
                addView(ui.text(label, 14f, if (on) Hud.YELLOW else Hud.PAPER, if (value.isEmpty()) ui.head else ui.mono), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                isClickable = true
                setOnClickListener {
                    CapriSettings.setModel(this@OnboardingActivity, p.id, value)
                    redraw()
                }
            }, ui.block(2))
        }
        row(getString(R.string.ai_model_auto), "")
        for (m in list) row(m.removePrefix("models/"), m)
        return card
    }

    private fun useAi() {
        if (checking) return
        hideKeyboard()
        val provider = aiChoice
        val key = keyField?.text?.toString().orEmpty()
        val ip = ipField?.text?.toString().orEmpty()
        // its key is saved already (the welcome again): she keeps it, nothing to paste
        if (isKeyed(provider) && key.isBlank() && CapriSettings.hasKey(this, provider)) {
            CapriSettings.useSaved(this, provider)
            aiStatus?.setTextColor(Hud.GREEN)
            aiStatus?.text = getString(R.string.ai_ok, aiName(provider))
            aiStatus?.postDelayed({ if (at == 2) go(afterAi()) }, 700)
            return
        }
        checking = true
        aiStatus?.setTextColor(Hud.GREEN)
        aiStatus?.text = getString(R.string.ai_checking)
        Threads.make {
            val why = CapriSettings.setAi(this, provider, key, ip)
            runOnUiThread {
                checking = false
                if (why == null) {
                    aiStatus?.text = getString(R.string.ai_ok, aiName(provider))
                    aiStatus?.postDelayed({ if (at == 2) go(afterAi()) }, 900)
                } else {
                    aiStatus?.setTextColor(Hud.RED)
                    aiStatus?.text = if (why == "badkey" || why == "?") getString(R.string.ai_bad_key) else getString(R.string.ai_fail, why)
                }
            }
        }.start()
    }

    private fun aiName(id: String) = when (id) {
        "pollinations" -> getString(R.string.main_ai_free)
        "ollama" -> getString(R.string.main_ai_pc)
        else -> CapriSettings.KEYED.firstOrNull { it.id == id }?.name ?: id
    }

    // ---------- 05: permissions, and why ----------

    private fun permsPage() {
        page.gravity = Gravity.TOP
        says("wide", getString(R.string.ob_perm_line), getString(R.string.ob_perm_how))
        listen("guide.ob.s3", "${getString(R.string.ob_perm_line)} ${getString(R.string.ob_perm_how)}")
        val all = Permissions.all(this)
        // (1.17) only the overlay is asked here; the rest fold under «más» and are asked later, in context
        val must = all.filter { it.title == R.string.perm_overlay_title }
        val extra = all.filter { it.title != R.string.perm_overlay_title }
        for ((i, p) in must.withIndex()) {
            val (view, refresh) = Permissions.row(this, ui, p)
            page.addView(view, ui.block(if (i == 0) 20 else 12))
            ui.glitchIn(view, 300L + i * 110)
            permRows.add(refresh)
        }
        // (1.17) the optional ones fold under one line: two cards to decide, not seven
        if (extra.isNotEmpty()) {
            val box = ui.col().apply { visibility = View.GONE }
            for (p in extra) {
                val (view, refresh) = Permissions.row(this, ui, p, softened = true)
                box.addView(view, ui.block(12))
                permRows.add(refresh)
            }
            var open = false
            val more = ui.button("", Ui.Kind.LINE) { }
            fun label() { more.text = (getString(R.string.perm_more, extra.size) + if (open) "  −" else "  +").uppercase() }
            label()
            more.setOnClickListener {
                open = !open
                box.visibility = if (open) View.VISIBLE else View.GONE
                if (open) ui.glitchIn(box)
                label()
            }
            page.addView(more, ui.block(16))
            page.addView(box)
        }
    }

    // ---------- (1.17) 06: her size on the screen, picked here (SizePicker); the same is in Ajustes › Tamaño ----------

    private fun sizePage() {
        page.gravity = Gravity.TOP
        says("grin", getString(R.string.ob_size_line), getString(R.string.ob_size_how))
        page.addView(SizePicker.build(this, ui, Store(this).configNumber("scale", 0.6), showNow = false) { CapriSettings.set(this, "scale", it) }, ui.block(18))
        SizePicker.markAsked(this) // (no listen() here: there is no recorded clip for this page)
    }

    // ---------- 07: ready ----------

    private fun donePage() {
        aiDetour = false // (1.17) back here, the detour to her AI is over
        page.gravity = Gravity.TOP
        says("laugh", getString(R.string.ob_done_line, callMe), getString(R.string.ob_done_how))
        // (1.17) «Prueba algo ya»: one question, typed in her chat when she opens; you only press send
        page.addView(ui.text(getString(R.string.ob_try).uppercase(), 11f, Hud.GREEN, ui.mono).apply { letterSpacing = 0.12f }, ui.block(22))
        for (q in listOf(R.string.ob_try1, R.string.ob_try2, R.string.ob_try3)) {
            page.addView(ui.button(getString(q), Ui.Kind.LINE) { finishAndStart(ask = getString(q)) }, ui.block(10))
        }
        // (1.17) her AI or your own key: from here, and Back brings you back to this page
        page.addView(ui.button(getString(R.string.ob_done_ai), Ui.Kind.LINE) { aiDetour = true; go(2) }, ui.block(18))
    }

    /** [ask]: a question from «Prueba algo ya», sent to her chat as the first thing to type (MainActivity: firstAsk). */
    private fun finishAndStart(ask: String? = null) {
        done(this)
        if (Settings.canDrawOverlays(this) && !CapriService.running) CapriService.start(this)
        val intent = Intent(this, MainActivity::class.java)
        if (ask != null) intent.putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_CHAT).putExtra("firstAsk", ask)
        startActivity(intent)
        finish()
    }

    private fun hideKeyboard() {
        val imm = getSystemService(InputMethodManager::class.java) ?: return
        currentFocus?.let { imm.hideSoftInputFromWindow(it.windowToken, 0) }
    }

    companion object {
        private const val PAGES = 7 // (1.17) the page numbers 0..6; the line you meet is OnboardingFlow.flow (her AI, 2, is off it)
        const val EXTRA_ONLY = "only"
        const val PAGE_AI = 2
        private const val PREFS = "app"
        private const val FISH_KEYS = "https://fish.audio/app/api-keys/"

        fun needed(context: Context) = !context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("welcomed", false)
        fun done(context: Context) { context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("welcomed", true).apply(); Tour.seen(context) }
    }
}

/** Her permissions, each with what it's for: the welcome's page and the Permissions tab share them. */
object Permissions {
    class Perm(val title: Int, val why: Int, val required: Boolean, val granted: () -> Boolean, val ask: () -> Unit)

    fun all(a: Activity): List<Perm> = listOfNotNull(
        Perm(R.string.perm_overlay_title, R.string.perm_overlay_why, true, { Settings.canDrawOverlays(a) }) {
            Vendor.overlay(a) // (1.11.0: with fallbacks, Huawei)
        },
        Perm(R.string.perm_notify_title, R.string.perm_notify_why, true, {
            Build.VERSION.SDK_INT < 33 || a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        }) {
            if (Build.VERSION.SDK_INT >= 33) ask(a, Manifest.permission.POST_NOTIFICATIONS, 1)
        },
        Perm(R.string.perm_notes_title, R.string.perm_notes_why, false, { CapriNotifications.allowed(a) }) {
            Vendor.notificationAccess(a)
        },
        // (the Play version updates from the store: no installing APKs)
        if (Updater.ENABLED) Perm(R.string.perm_install_title, R.string.perm_install_why, false, { Build.VERSION.SDK_INT < 26 || a.packageManager.canRequestPackageInstalls() }) {
            Vendor.open(a, Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${a.packageName}")), Intent(Settings.ACTION_SECURITY_SETTINGS))
        } else null,
        // (1.16) banks: she steps aside from them on her own; the key is given once from a computer (BankGuard.kt)
        if (Updater.ENABLED) Perm(R.string.perm_bank_title, R.string.perm_bank_why, false, { BankGuard.canToggle(a) }) {
            val r = BankGuard.setup(a) { }
            val msg = when (r) { "install" -> R.string.perm_bank_install; "start" -> R.string.perm_bank_start; else -> R.string.perm_bank_ask }
            android.widget.Toast.makeText(a, msg, android.widget.Toast.LENGTH_LONG).show()
        } else null,
        Perm(R.string.perm_mic_title, R.string.perm_mic_why, false, { Ears.allowed(a) }) {
            ask(a, Manifest.permission.RECORD_AUDIO, MIC)
        },
        // (1.14.0) «Capri, llama a mamá»: only to look the name up; she never places the call herself
        Perm(R.string.perm_contacts_title, R.string.perm_contacts_why, false, { Contacts.allowed(a) }) {
            a.requestPermissions(arrayOf(Manifest.permission.READ_CONTACTS), CONTACTS)
        },
    )

    /**
     * (1.17 audit) Android stops showing its prompt after two refusals, and then requestPermissions() answers «no» at once
     * with nothing on the screen: the «Conceder» button looked dead. From the second ask on it opens this app's page in the
     * system settings instead (where the permission can be switched on).
     */
    /** (1.18.2) Android won't show its prompt again: asked before, and no rationale to show. */
    fun isBlocked(askedBefore: Boolean, rationale: Boolean) = askedBefore && !rationale
    fun blocked(a: Activity, permission: String) =
        isBlocked(a.getSharedPreferences("app", Context.MODE_PRIVATE).getBoolean("asked_$permission", false), a.shouldShowRequestPermissionRationale(permission))

    fun ask(a: Activity, permission: String, code: Int) {
        val prefs = a.getSharedPreferences("app", Context.MODE_PRIVATE)
        val key = "asked_$permission"
        if (blocked(a, permission)) {
            runCatching {
                a.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${a.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            return
        }
        prefs.edit().putBoolean(key, true).apply()
        a.requestPermissions(arrayOf(permission), code)
    }

    const val MIC = 2
    const val CONTACTS = 5 // (1.14.0: only if you want to say «llama a mamá»)
    const val CALENDAR = 3 // (1.9.0: only from «Tú», if you want her to read your calendar)
    const val WATCH = 6 // (1.18: only from Ajustes › Reloj, for her notifications on your watch)

    /** Its card (tag, title, why, and a GRANT plate or a mark) and how to redraw it. */
    fun row(a: Activity, ui: Ui, p: Perm, softened: Boolean = false): Pair<View, () -> Unit> {
        val req = p.required && !softened // (1.17) the welcome's folded ones read «opcional» even if the Permissions tab calls them required
        val card = ui.card()
        val top = ui.row()
        val tag = ui.text(a.getString(if (req) R.string.perm_required else R.string.perm_optional), 10f, Hud.INK, ui.mono).apply {
            letterSpacing = 0.12f
            setPadding(ui.dpi(6), ui.dpi(2), ui.dpi(6), ui.dpi(2))
            background = Hud.Plate(if (req) Hud.YELLOW else Hud.PAPER_3, 0, cut = 0f, stroke = 0f, offset = 0f)
        }
        top.addView(tag)
        top.addView(View(a), LinearLayout.LayoutParams(0, 1, 1f))
        val mark = ui.text("", 12f, Hud.GREEN, ui.mono).apply { letterSpacing = 0.1f }
        top.addView(mark)
        card.addView(top)
        val title = ui.text(a.getString(p.title), 17f, Hud.PAPER, ui.head)
        card.addView(title, ui.block(8))
        card.addView(ui.text(a.getString(p.why), 14f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.18f) }, ui.block(4))
        val grant = ui.button(a.getString(R.string.main_grant) + " ›", Ui.Kind.GREEN) { p.ask() }
        card.addView(grant, ui.block(12))
        val refresh = {
            val ok = p.granted()
            mark.text = if (ok) "✓ " + a.getString(R.string.main_granted) else ""
            grant.visibility = if (ok) View.GONE else View.VISIBLE
            card.background = ui.plate(if (ok) Hud.LINE_STRONG else if (req) Hud.YELLOW else Hud.LINE_STRONG)
        }
        refresh()
        return card to refresh
    }
}
