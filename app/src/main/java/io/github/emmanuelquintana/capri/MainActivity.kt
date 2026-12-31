package io.github.emmanuelquintana.capri

import android.animation.ValueAnimator
import android.app.Activity
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.ImageSpan
import android.text.TextPaint
import android.text.style.MetricAffectingSpan
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.accessibility.AccessibilityNodeInfo
import android.view.animation.LinearInterpolator
import android.view.animation.OvershootInterpolator
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import io.github.emmanuelquintana.capri.ears2.Ears2
import io.github.emmanuelquintana.capri.ears2.ModelPacks
import io.github.emmanuelquintana.capri.ears2.Recommended

/**
 * The app's screen, dressed as her HUD, with a pill bar at the bottom: What's new (her status,
 * Start, updates and what each version brought), Permissions (what each is for) and Settings
 * (what she calls you, her AI, the log). The first time, her welcome comes first.
 */
class MainActivity : Activity() {
    override fun attachBaseContext(newBase: android.content.Context) = super.attachBaseContext(Lang.wrap(newBase))

    private lateinit var ui: Ui
    private lateinit var content: FrameLayout
    private val tabs = mutableListOf<Tab>()
    private var current = 0

    // What's new
    private lateinit var statusDot: View
    private lateinit var statusWord: TextView
    private lateinit var statusText: TextView
    private lateinit var startBtn: TextView
    private lateinit var overlayBtn: TextView // (1.17) "Dar permiso" on Inicio, shown while the overlay permission is missing
    private lateinit var updateText: TextView
    private lateinit var updateBtn: TextView
    // Emma's beta channel (Beta.kt): only on a phone where her code was sent in the chat, hidden everywhere else
    private lateinit var betaBox: LinearLayout
    private lateinit var betaText: TextView
    private lateinit var betaBtn: TextView
    private var release: Updater.Release? = null
    private var downloading = false

    // Permissions
    private val permRows = mutableListOf<() -> Unit>()

    // Settings
    private lateinit var nameField: android.widget.EditText
    private lateinit var aiText: TextView
    private lateinit var memoryBox: LinearLayout
    private var shownFacts: List<String>? = null
    private lateinit var voiceText: TextView
    private lateinit var voiceBtn: TextView
    private lateinit var voiceState: TextView
    private lateinit var passiveState: TextView
    private lateinit var passiveBtn: TextView
    // (1.14) the optional neural ears (ears2/): their state and buttons, refreshed by showNeural()
    private lateinit var neuralState: TextView
    private lateinit var neuralBtn: TextView
    private lateinit var neuralDelete: TextView
    private lateinit var lookBtn: TextView
    private val choices = mutableListOf<() -> Unit>()

    /** A row of options, the chosen one in her green; a tap picks it (and saves it). */
    private fun <T> choice(options: List<Pair<Int, T>>, current: () -> T, same: (T, T) -> Boolean, pick: (T) -> Unit): LinearLayout =
        choiceText(options.map { (label, value) -> getString(label) to value }, current, same, pick)

    /** (1.13.0) A button showing the app you chose for [key] (a package in config.json) and a list to change it. */
    private fun appChoice(key: String, title: Int): View {
        val btn = ui.button("", Ui.Kind.LINE) {}
        fun draw() {
            val pkg = Store(this).configString(key)
            val label = pkg?.let { runCatching { packageManager.getApplicationLabel(packageManager.getApplicationInfo(it, 0)).toString() }.getOrNull() }
            btn.text = (getString(title) + ": " + (label ?: getString(R.string.settings_pref_default))).uppercase()
        }
        btn.setOnClickListener {
            val pm = packageManager
            val apps = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
                .filter { it.activityInfo.packageName != packageName }
                .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
                .distinctBy { it.first }.sortedBy { it.second.lowercase() }
            val names = (listOf(getString(R.string.settings_pref_default)) + apps.map { it.second }).toTypedArray()
            android.app.AlertDialog.Builder(this).setTitle(title).setItems(names) { _, i ->
                CapriSettings.set(this, key, if (i == 0) "" else apps[i - 1].first)
                // (1.13.4) the music app is also where the songs you ask for play: one setting, not two that disagree
                if (key == "musicPkg") CapriSettings.set(this, "musicApp", when (val pk = if (i == 0) "" else apps[i - 1].first) {
                    "" -> "youtube"; "com.spotify.music" -> "spotify"; "com.google.android.apps.youtube.music" -> "ytmusic"; "com.apple.android.music" -> "applemusic"; "com.aspiro.tidal" -> "tidal"; "com.amazon.mp3" -> "amazon"; "com.google.android.youtube" -> "youtube"; else -> "app" })
                btn.postDelayed({ draw() }, 300)
            }.show()
        }
        draw()
        return btn
    }

    /** Select which apps may prompt Capri to show or speak an announcement. */
    private fun noticeAppsChoice(): View {
        val btn = ui.button(getString(R.string.notice_choose_apps), Ui.Kind.LINE) {}
        btn.setOnClickListener {
            val pm = packageManager
            val launchers = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
                .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            val apps = (launchers + (CapriNotifications.instance?.noticeApps() ?: emptyList()))
                .filter { it.first != packageName }.distinctBy { it.first }.sortedBy { it.second.lowercase() }
            val chosen = NoticePolicy(this).selected.toMutableSet()
            val checked = apps.map { it.first in chosen }.toBooleanArray()
            android.app.AlertDialog.Builder(this).setTitle(R.string.notice_choose_apps)
                .setMultiChoiceItems(apps.map { it.second }.toTypedArray(), checked) { _, i, on ->
                    if (on) chosen.add(apps[i].first) else chosen.remove(apps[i].first)
                }.setPositiveButton(android.R.string.ok) { _, _ -> NoticePolicy(this).selected = chosen }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
        return btn
    }

    /** The same, with its labels as they are (a language's own name). */
    private fun <T> choiceText(options: List<Pair<String, T>>, current: () -> T, same: (T, T) -> Boolean, pick: (T) -> Unit): LinearLayout {
        // (1.17) an on/off pair (true first, false second) is drawn as one line with a switch instead of two buttons
        if (options.size == 2 && (options[0].second as? Boolean) == true && (options[1].second as? Boolean) == false) {
            return switchRow(options[0].second, options[1].second, current, pick)
        }
        val row = ui.row()
        val buttons = options.map { (label, value) ->
            ui.text(label.uppercase(), 11f, Hud.PAPER, ui.mono).apply {
                gravity = Gravity.CENTER
                letterSpacing = 0.02f
                // one line, equally tall: a long word («AUTOMÁTICO») shrinks instead of breaking in two
                maxLines = 1
                ellipsize = null
                // TextViewCompat: the real autosize on 26+; on 7.x the fixed 11 sp the label already has
                androidx.core.widget.TextViewCompat.setAutoSizeTextTypeUniformWithConfiguration(this, 8, 11, 1, android.util.TypedValue.COMPLEX_UNIT_SP)
                minHeight = ui.dpi(40)
                isClickable = true
                setPadding(ui.dpi(4), ui.dpi(10), ui.dpi(4), ui.dpi(10))
                setOnClickListener {
                    pick(value)
                    postDelayed({ choices.forEach { it() } }, 300)
                }
            } to value
        }
        for ((b, _) in buttons) row.addView(b, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) })
        val redraw = {
            val now = current()
            for ((b, v) in buttons) {
                val on = same(now, v)
                b.setTextColor(if (on) Hud.INK else Hud.PAPER_2)
                b.background = if (on) Hud.Plate(Hud.GREEN, 0, cut = ui.dp(6f), stroke = 0f, offset = 0f)
                else Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            }
        }
        redraw()
        choices.add(redraw)
        return row
    }

    /**
     * (1.17) An on/off choice as one line: the state word (On / Off) and a switch, the whole row a tap.
     * The same pick and save as the two buttons; the thumb glides to its place on a spring (or a plain glide when
     * the motion is lighter). Its redraw joins [choices], so refresh() keeps it true.
     */
    private fun <T> switchRow(onValue: T, offValue: T, current: () -> T, pick: (T) -> Unit): LinearLayout {
        val row = ui.row().apply {
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
            setPadding(0, ui.dpi(6), 0, ui.dpi(6))
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        }
        val word = ui.text("", 11f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.08f }
        row.addView(word, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = ui.dpi(10) })
        val track = FrameLayout(this)
        val thumb = View(this)
        track.addView(thumb, FrameLayout.LayoutParams(ui.dpi(20), ui.dpi(20), Gravity.START or Gravity.CENTER_VERTICAL).apply { leftMargin = ui.dpi(3) })
        row.addView(track, LinearLayout.LayoutParams(ui.dpi(46), ui.dpi(26)))
        // (1.17, accesibilidad) a screen reader hears a switch with its name and state ("Voz de Capri, interruptor, activado"), not
        // just "On": the name is the nearest text beside the row (its label sits next to it, in the row or the card above)
        row.accessibilityDelegate = object : View.AccessibilityDelegate() {
            override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
                super.onInitializeAccessibilityNodeInfo(host, info)
                info.className = "android.widget.Switch"
                info.isCheckable = true
                info.isChecked = (current() as? Boolean) == true
                var v: View = host
                var name = ""
                for (up in 0 until 3) {
                    val parent = v.parent as? ViewGroup ?: break
                    for (i in 0 until parent.childCount) {
                        val kid = parent.getChildAt(i)
                        if (kid === v) break
                        if (kid is TextView && kid.text.isNotBlank()) name = kid.text.toString()
                    }
                    if (name.isNotEmpty()) break
                    v = parent
                }
                if (name.isNotEmpty()) info.text = name
            }
        }
        var shown: Boolean? = null // the state last drawn (null: not drawn yet, so the thumb is set, not glided)
        val redraw = {
            val on = (current() as? Boolean) == true
            word.text = getString(if (on) R.string.on else R.string.off).uppercase()
            word.setTextColor(if (on) Hud.GREEN else Hud.PAPER_3)
            val track2 = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.RECTANGLE
                cornerRadius = ui.dp(13f)
                if (on) setColor(Hud.GREEN)
                else {
                    setColor(Hud.INK)
                    setStroke(ui.dp(1.5f).toInt(), Hud.LINE_STRONG)
                }
            }
            track.background = track2
            val knob = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.OVAL
                setColor(if (on) Hud.INK else Hud.PAPER_3)
            }
            thumb.background = knob
            val target = if (on) ui.dp(20f) else 0f
            val previous = shown
            if (previous == null) {
                thumb.translationX = target
            } else if (previous != on) {
                val glide: android.animation.TimeInterpolator =
                    if (ui.motionLevel == 2) Ui.SPRING_SOFT else android.view.animation.LinearInterpolator()
                thumb.animate().translationX(target).setDuration(180).setInterpolator(glide).start()
                row.announceForAccessibility(word.text)
            }
            shown = on
        }
        redraw()
        choices.add(redraw)
        row.setOnClickListener {
            val on = (current() as? Boolean) == true
            row.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK)
            pick(if (on) offValue else onValue)
            row.postDelayed({ choices.forEach { it() } }, 300)
        }
        return row
    }

    private val ticker = android.os.Handler(android.os.Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            showVoice()
            if (moodUpdaters.isNotEmpty()) moodUpdaters.forEach { it() }
            ticker.postDelayed(this, 1500)
        }
    }

    private lateinit var chat: ChatTab
    private lateinit var music: MusicTab

    // (1.17) a page of the 8 tabs (the bar's buttons are in barBtns, see barOf and primaryTab)
    private class Tab(val page: View)

    // (1.17) one button of the bar: its icon, its label (always shown) and the view that holds them
    private class BarBtn(val icon: Ui.Icon, val label: TextView, val button: LinearLayout)
    private val barBtns = ArrayList<BarBtn>()
    private val sectionViews = ArrayList<TextView>() // (1.17) the two segments of the section switch
    private var lastMine = TAB_STYLE // (1.17) the last of Mi Capri's two screens (Estilo, Funciones)
    private var lastFun = TAB_MUSIC // (1.17) the last of Ocio's two screens (Música, Juegos)
    private lateinit var sectionBar: LinearLayout // (1.17) the section switch under the search
    private lateinit var searchFab: FrameLayout // (1.17) the round search button of her chat
    private lateinit var callFab: FrameLayout // (1.17) the call button of her chat, beside the search
    private lateinit var callIcon: View

    // (1.11.0) the two screens of Ajustes, over the tabs, with their way back
    private lateinit var personal: View
    private lateinit var voice: View
    private var sub: View? = null

    // (1.11.0) Ajustes is a menu: each group a screen ("sub" names it, for the emulator's screenshots too)
    private class Group(val key: String, val icon: String, val color: Int, val title: Int, val how: Int, val page: View)
    private val groups = mutableListOf<Group>()
    private val entries = mutableMapOf<String, View>()

    // (1.11.0) the guided tour of what's new (Tour.kt + assets/android/tour.json): its frame, and the pill bar
    private lateinit var shell: FrameLayout
    private lateinit var pill: View

    // (1.16) the pill bar's motion: its indicator, the finger's lift on it, and the bolt when a tab changes (Ui.kt)
    private lateinit var bar: LinearLayout
    private lateinit var pillBar: Ui.PillBar
    private lateinit var boltWipe: BoltWipe
    private var pillTo = -1 // the tab the indicator goes to after the bar's next layout (its labels have settled)
    private var pillAnimate = false
    private var pillAnim: ValueAnimator? = null
    private var pillFlashAnim: ValueAnimator? = null
    private var glowAnim: ValueAnimator? = null
    private var lifted = -1 // the tab under the finger on the bar, risen
    private lateinit var barScrim: View // (1.16) the dark fade behind the bar

    // (1.12.0) a screen inside a screen of Ajustes (Ajustes de voz › Voz en la nube…): its way back is to that screen
    private val parentOf = HashMap<View, View>()
    private val spotPage = HashMap<String, View>() // (the voice tutorial: which screen holds each spot)
    private fun child(page: View, parent: View) {
        parentOf[page] = parent
        content.addView(page.apply { visibility = View.GONE }, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    private fun openSub(page: View, animate: Boolean = true) {
        val parent = parentOf[page]
        if (parent != null) {
            if (sub !== parent) openSub(parent, animate = false)
            sub?.visibility = View.GONE
        } else {
            if (current != TAB_SETTINGS || sub != null) show(TAB_SETTINGS, animate = false)
            tabs[current].page.visibility = View.GONE
        }
        hideKeyboard()
        sub = page
        (page as? ScrollView)?.scrollTo(0, 0)
        page.visibility = View.VISIBLE
        if (animate) ui.tabEnter(page, fromRight = true) // (1.16) forward: in from the right on a spring (the bolt is for tabs only)
        refresh()
    }

    private fun closeSub(animate: Boolean = true): Boolean {
        val open = sub ?: return false
        hideKeyboard()
        open.visibility = View.GONE
        parentOf[open]?.let { up ->
            sub = up
            up.visibility = View.VISIBLE
            if (animate) ui.tabEnter(up, fromRight = false) // (1.16) back: in from the left
            refresh()
            return true
        }
        sub = null
        tabs.getOrNull(current)?.page?.let { it.visibility = View.VISIBLE; if (animate) ui.tabEnter(it, fromRight = false) }
        return true
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        tour?.let { it.skip(); return }
        // (1.17) the search open on her chat (from the round button) closes first, even with nothing typed
        if (searchField.text.isNotEmpty() || (current == TAB_CHAT && searchBar.visibility == View.VISIBLE)) { closeSearch(); return }
        if (closeSub()) return
        if (current == TAB_CMDS) { show(TAB_NEWS); return }
        @Suppress("DEPRECATION")
        super.onBackPressed()
    }

    /** "‹ Ajustes": back from one of its screens. */
    private fun backRow() = ui.text("‹ " + getString(R.string.tab_settings).uppercase(), 13f, Hud.YELLOW, ui.mono).apply {
        letterSpacing = 0.1f
        isClickable = true
        setPadding(0, ui.dpi(4), ui.dpi(16), ui.dpi(14))
        setOnClickListener { closeSub() }
    }

    /** A row that opens a screen: its icon, its name and what's in it, and a chevron. */
    private fun entry(icon: String, color: Int, title: Int, how: Int, open: () -> Unit) = ui.card(color).apply {
        val row = ui.row().apply { gravity = Gravity.CENTER_VERTICAL }
        row.addView(View(this@MainActivity).apply { background = Ui.Icon(icon, color) }, LinearLayout.LayoutParams(ui.dpi(26), ui.dpi(26)).apply { rightMargin = ui.dpi(14) })
        val texts = ui.col()
        texts.addView(ui.text(getString(title), 16f, Hud.PAPER, ui.head))
        texts.addView(ui.text(getString(how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(3))
        row.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        row.addView(ui.text("›", 22f, color, ui.head).apply { setPadding(ui.dpi(10), 0, 0, 0) })
        addView(row)
        isClickable = true
        setOnClickListener { open() }
    }

    /** The language this screen was made in (Lang.get), to notice it changed. */
    private var madeIn: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        if (BuildConfig.DEBUG) android.webkit.WebView.setWebContentsDebuggingEnabled(true) // (CI only: tools/ci/breach-cdp.mjs drives the games tab in the emulator; never in the release)
        super.onCreate(savedInstanceState)
        madeIn = Lang.get(this)
        Diag.init(this)
        Perf.noteWebView(this) // (1.17) Android 7: her WebView's version, before the card and the modes read it
        Recap.bumpDay(this) // (1.16.0) Tu recap: one more day with Capri
        Perf.autoUltraOnce(this)
        AudioRoutes.loadOut(this)
        if (OnboardingActivity.needed(this)) {
            startActivity(Intent(this, OnboardingActivity::class.java))
            finish()
            return
        }
        UpdateJob.schedule(this)
        Agenda.plan(this)
        Threads.make { WatchTalk.refresh(applicationContext) }.start() // (1.18) her ongoing «Habla con Capri» for the watch, if you turned it on
        Weekly.plan(this) // (Weekly.kt) the Sunday note's alarm, set again
        wantsUpdate = intent?.getBooleanExtra(EXTRA_UPDATE, false) == true
        wantsBell = intent?.getBooleanExtra(EXTRA_BELL, false) == true
        window.statusBarColor = Hud.INK
        window.navigationBarColor = Hud.INK
        ui = Ui(this)
        ui.motionLevel = ui.motionFrom(this) // (1.16) how much the app moves (ui.motionLevel)

        val root = FrameLayout(this).apply { background = Hud.Backdrop(ui.dp(3f)) }
        content = FrameLayout(this)
        // (1.13.0, Emma: "añade hasta arriba un buscador que pueda buscar cualquier cosa de la app") the search sits
        // above every screen; its results replace the screen while you type
        buildSearch()
        sectionBar = buildSectionBar()
        mainCol = ui.col().apply {
            addView(searchBar, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(sectionBar, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
                setMargins(ui.dpi(20), ui.dpi(6), ui.dpi(20), ui.dpi(6))
            })
            addView(content, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
            addView(searchPanel, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        }
        root.addView(mainCol, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        // (1.16) the red bolt over the pages and under the pill bar; it never takes a touch
        boltWipe = BoltWipe(this)
        root.addView(boltWipe, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        // 1.9.0 (Emma: "necesitamos organizar mejor la UI"): you, her looks and the general settings
        // each in its own tab; the permissions moved into Ajustes.
        // 1.11.0 (Emma: "que el centro de la app sea un chat con ella… el menú de juegos debe tener su parte
        // en el menú de píldora"): her chat first, where the app opens; the games get a tab; Comunidad
        // went into Novedades (Discord, TikTok, Donar) and Comandos behind the «?» of her chat.
        // (1.11.0, Emma: "el menú de píldora está llegando a un nivel sobrecargado, debe haber novedades,
        // comunidad y personalizar Capri, y otro para comandos de voz, otro menú para ajustes"): Comunidad and
        // Comandos are tabs again; Tú became Ajustes › Ajustes personales, her voice Ajustes › Ajustes de voz.
        chat = ChatTab(this, ui, { showCmds() }) { groups.firstOrNull { it.key == "ai" }?.let { openSub(it.page) } }
        personal = youPage()
        voice = foldAll(voicePage())
        for (k in voiceKids) child(k, voice)
        for (k in personalKids) child(k, personal)
        groups += Group("personal", "person", Hud.YELLOW, R.string.settings_personal, R.string.settings_personal_how, personal)
        groups += Group("voice", "mic", Hud.MANE, R.string.settings_voice_screen, R.string.settings_voice_screen_how, voice)
        groups += Group("player", "music", Hud.CYAN, R.string.g_player, R.string.g_player_how, playerPage())
        child(spotifyGuide, groups.last().page)
        child(tidalGuide, groups.last().page)
        child(ytmGuide, groups.last().page)
        groups += Group("perms", "shield", Hud.GREEN, R.string.g_perms, R.string.g_perms_how, foldAll(permsPage()))
        groups += Group("ai", "globe", Hud.CYAN, R.string.g_ai, R.string.g_ai_how, foldAll(aiLangPage()))
        groups += Group("persona", "spark", Hud.RED, R.string.g_persona, R.string.g_persona_how, foldAll(personaPage(), openFirst = true)) // (1.15.3) everything about her personality, with the live mood bars
        groups += Group("her", "spark", Hud.MANE, R.string.settings_her, R.string.g_her_how, foldAll(herPage()))
        groups += Group("screen", "eye", Hud.GREEN, R.string.g_screen, R.string.g_screen_how, sectionize(screenPage()))
        groups += Group("modes", "pad", Hud.GREEN, R.string.g_modes_only, R.string.g_modes_only_how, sectionize(modesPage()))
        groups += Group("news", "globe", Hud.YELLOW, R.string.g_news, R.string.g_news_how, foldAll(newsPrefsPage())) // (1.16.0) the topics and sources of her news
        groups += Group("phone", "phone", Hud.YELLOW, R.string.g_phone, R.string.g_phone_how, foldAll(phonePage()))
        groups += Group("home", "home", Hud.CYAN, R.string.g_home, R.string.g_home_short, foldAll(homePage())) // (1.14.0) Home Assistant: her house, by voice
        groups += Group("watch", "bell", Hud.CYAN, R.string.g_watch, R.string.g_watch_short, foldAll(watchPage())) // (1.18) her notifications and a chat from any paired watch (WatchTalk.kt)
        groups += Group("lockscreen", "phone", Hud.CYAN, R.string.g_lockscreen, R.string.g_lockscreen_short, foldAll(lockScreenPage())) // (1.18) her screen over the lock screen (LockScreen.kt)
        groups += Group("report", "warn", Hud.RED, R.string.g_report, R.string.g_report_how, foldAll(reportPage()))
        groups += Group("guides", "spark", Hud.CYAN, R.string.guides_row, R.string.guides_row_how, guidesPage()) // (1.17) Ayuda: the setup guides, started by a tap only
        music = MusicTab(this)
        val pages = listOf(chat.build(), newsPage(), gamesPage(), funcsPage(), stylePage(), musicPage(), settingsPage(), communityPage())
        // (1.16) the bar's capsule, its yellow indicator and the glow of the lift are one drawable (Ui.PillBar)
        pillBar = Ui.PillBar(ui.dp(1.5f), ui.dp(2f))
        bar = ui.row().apply {
            background = pillBar
            setPadding(ui.dpi(6), ui.dpi(6), ui.dpi(6), ui.dpi(6))
            elevation = ui.dp(6f)
            clipChildren = false // the lifted item rises past the padding
        }
        // (1.12.0, Emma: "elimina lo de comunidad y deja esa pantalla solo a los comandos, cambia el icono"; "modo sueño,
        // tus clases y te cuida deben ser funciones… pon una pantalla nueva en el menú de píldora")
        // (1.13.0, Emma: "elimina del menú comandos… el reproductor ponlo antes de ajustes, ajustes debe estar al final siempre")
        // Comandos left the bar (a button in Novedades opens it); the player sits right before Ajustes
        // (1.17, Emma: "la gente no encuentra las opciones") five buttons, each with its name always shown: Chat, Inicio,
        // Mi Capri (Estilo or Funciones) and Ocio (Música or Juegos) hold two screens each, switched by sectionBar;
        // the eight pages are all still there (TAB_* constants), only the bar changed. Comandos is not in the bar.
        val barSpec = listOf(R.string.tab_chat to "chat", R.string.tab_news to "home", R.string.tab_mycapri to "hanger",
            R.string.tab_fun to "music", R.string.tab_settings to "sliders")
        for ((i, pair) in barSpec.withIndex()) {
            val (label, kind) = pair
            val icon = Ui.Icon(kind, Hud.PAPER_2)
            val btn = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                setPadding(ui.dpi(4), ui.dpi(6), ui.dpi(4), ui.dpi(6))
                contentDescription = getString(label)
            }
            // (1.16) not clickable: the bar's touch picks the tab (barTouch), so the finger can slide along it.
            // TalkBack still gets a click, here
            btn.accessibilityDelegate = object : View.AccessibilityDelegate() {
                override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
                    super.onInitializeAccessibilityNodeInfo(host, info)
                    info.isClickable = true
                    info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_CLICK)
                    info.isSelected = barOf(current) == i // (1.17) a screen reader says which one is open
                }

                override fun performAccessibilityAction(host: View, action: Int, args: Bundle?): Boolean {
                    if (action == AccessibilityNodeInfo.ACTION_CLICK) { show(primaryTab(i)); return true }
                    return super.performAccessibilityAction(host, action, args)
                }
            }
            btn.addView(View(this).apply { background = icon; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply {
                gravity = Gravity.CENTER_HORIZONTAL
            })
            // (1.17) the label is always shown (the bar used to show only the chosen one's name)
            val text = ui.text(getString(label), 10.5f, Hud.PAPER_2, ui.head).apply {
                maxLines = 1
                gravity = Gravity.CENTER
                minWidth = ui.dpi(56)
            }
            btn.addView(text, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply {
                topMargin = ui.dpi(3)
                gravity = Gravity.CENTER_HORIZONTAL
            })
            bar.addView(btn, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
            if (i !in Easy.barSlots(ui.easy)) btn.visibility = View.GONE // (1.18) «Modo fácil»: only Chat, Inicio and Ajustes
            barBtns.add(BarBtn(icon, text, btn))
        }
        for (page in pages) {
            content.addView(page, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            tabs.add(Tab(page))
        }
        for (sub in groups.map { it.page }) content.addView(sub.apply { visibility = View.GONE }, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        val barParams = FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply {
            bottomMargin = ui.dpi(16)
        }
        // (1.16, Emma: «mejora explícitamente la experiencia de usuario y la UI») a dark fade behind the pill bar: the page's
        // text no longer runs right under the bar (it read as one mess on Novedades); never takes a touch, and it follows the bar
        val scrim = View(this).apply {
            background = android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.BOTTOM_TOP,
                intArrayOf(Hud.INK, (Hud.INK and 0x00FFFFFF) or (0xD9 shl 24), Hud.INK and 0x00FFFFFF))
            isClickable = false
            isFocusable = false
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        root.addView(scrim, FrameLayout.LayoutParams(MATCH_PARENT, ui.dpi(96), Gravity.BOTTOM))
        root.addView(bar, barParams)
        bar.addOnLayoutChangeListener { v, _, top, _, _, _, _, _, _ ->
            val want = (v.parent as View).height - top + ui.dpi(18) // from a little above the bar to the bottom edge
            scrim.visibility = v.visibility
            if (want > 0 && scrim.layoutParams.height != want) { scrim.layoutParams.height = want; scrim.requestLayout() }
        }
        barScrim = scrim
        // (1.16) the finger on the bar lifts the tab under it and slides the indicator to the one it lets go on;
        // when the bar has laid out (its labels settle), the indicator is placed (placePill)
        bar.setOnTouchListener { _, e -> barTouch(e) }
        bar.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> if (pillTo >= 0) placePill() }
        // (1.13.0) Christmas mode's snow and lights, over everything, never taking a tap
        root.addView(xmasView, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        xmasView.enable(Store(this).configFlag("xmas", false))
        // (1.15.0, Emma: "una campanita arriba a la derecha… en toda la app como el buscador") the campanita over every
        // tab, the chat and the player too (the search field keeps clear of it); its number is what you haven't seen
        bellBadge = ui.text("", 10f, Hud.PAPER, ui.mono).apply {
            gravity = Gravity.CENTER
            minWidth = ui.dpi(18)
            setPadding(ui.dpi(5), 0, ui.dpi(5), 0)
            background = Ui.Pill(Hud.RED, Hud.INK, ui.dp(1.5f))
            visibility = View.GONE
        }
        bellBtn = FrameLayout(this).apply {
            background = Ui.Pill(Hud.INK, Hud.YELLOW, ui.dp(1.5f))
            isClickable = true
            contentDescription = getString(R.string.news_feed_title)
            setOnClickListener { openBell() }
            addView(View(this@MainActivity).apply { background = Ui.Icon("bell", Hud.YELLOW) },
                FrameLayout.LayoutParams(ui.dpi(24), ui.dpi(24), Gravity.CENTER))
            addView(bellBadge, FrameLayout.LayoutParams(WRAP_CONTENT, ui.dpi(18), Gravity.TOP or Gravity.END))
        }
        // (1.17) three round buttons now (call, search, campanita): a little smaller and closer on narrow screens, so the title keeps its room
        val fab = ui.dpi(if (resources.configuration.screenWidthDp < 360) 40 else 44)
        val fabGap = ui.dpi(if (resources.configuration.screenWidthDp < 360) 6 else 8)
        root.addView(bellBtn, FrameLayout.LayoutParams(fab, fab, Gravity.TOP or Gravity.END).apply {
            topMargin = ui.dpi(8)
            rightMargin = ui.dpi(12)
        })
        // (1.17) the search from her chat: a round button beside the campanita (her chat has no search bar of its own)
        searchFab = FrameLayout(this).apply {
            background = Ui.Pill(Hud.INK, Hud.YELLOW, ui.dp(1.5f))
            isClickable = true
            contentDescription = getString(R.string.search_hint)
            setOnClickListener { openSearchFromChat() }
            addView(View(this@MainActivity).apply { background = Ui.Icon("search", Hud.YELLOW) },
                FrameLayout.LayoutParams(ui.dpi(22), ui.dpi(22), Gravity.CENTER))
            visibility = View.GONE
        }
        root.addView(searchFab, FrameLayout.LayoutParams(fab, fab, Gravity.TOP or Gravity.END).apply {
            topMargin = ui.dpi(8)
            rightMargin = ui.dpi(12) + fab + fabGap // beside the campanita
        })
        // (1.17, Emma: "un botón para el modo llamada") the call: one tap talks to her out loud, green while it lasts (tap again to hang up)
        callIcon = View(this).apply { background = Ui.Icon("call", Hud.YELLOW) }
        callFab = FrameLayout(this).apply {
            isClickable = true
            setOnClickListener { callFromHeader() }
            addView(callIcon, FrameLayout.LayoutParams(ui.dpi(22), ui.dpi(22), Gravity.CENTER))
            visibility = View.GONE
        }
        root.addView(callFab, FrameLayout.LayoutParams(fab, fab, Gravity.TOP or Gravity.END).apply {
            topMargin = ui.dpi(8)
            rightMargin = ui.dpi(12) + (fab + fabGap) * 2 // beside the search
        })
        paintCallBtn()
        bellPage = buildBellPage()
        refreshBell()
        shell = root
        pill = bar
        // Android 15 draws the app under the status and navigation bars: her pages start below the
        // first and the pill bar sits above the second
        // (1.11.3, Emma: "la pantalla para elegir tapa la de los mensajes") her chat's line to write in always sits
        // above the pill bar, measured from the bar itself (a bigger font makes it taller). Before Android 15 the
        // system keeps the window off its bars and the insets below may never arrive here: then the keyboard is
        // found by how much of the window it covers, and nothing waits for insets to set the room under the chat.
        var insetsSeen = false
        var typingNow = false
        val roomUnderChat = {
            if (!typingNow) chat.setBottom(maxOf(ui.dpi(92), bar.height + barParams.bottomMargin + ui.dpi(12)))
        }
        bar.addOnLayoutChangeListener { _, _, top, _, bottom, _, oldTop, _, oldBottom -> if (bottom - top != oldBottom - oldTop) roomUnderChat() }
        roomUnderChat()
        root.viewTreeObserver.addOnGlobalLayoutListener {
            if (insetsSeen) return@addOnGlobalLayoutListener
            val r = android.graphics.Rect()
            root.getWindowVisibleDisplayFrame(r)
            val typing = root.rootView.height - r.bottom > ui.dpi(160)
            if (typing == typingNow) return@addOnGlobalLayoutListener
            typingNow = typing
            bar.visibility = if (typing) View.GONE else View.VISIBLE
            barScrim.visibility = bar.visibility
            if (typing) chat.setBottom(ui.dpi(8)) else roomUnderChat()
        }
        ui.underSystemBars(root) { top, bottom ->
            xmasView.inset = top
            mainCol.setPadding(0, top, 0, 0)
            (bellBtn.layoutParams as FrameLayout.LayoutParams).topMargin = top + ui.dpi(8) // the campanita under the status bar
            bellBtn.requestLayout()
            (searchFab.layoutParams as FrameLayout.LayoutParams).topMargin = top + ui.dpi(8) // (1.17) the search button beside it
            searchFab.requestLayout()
            (callFab.layoutParams as FrameLayout.LayoutParams).topMargin = top + ui.dpi(8) // (1.17) and the call button
            callFab.requestLayout()
            // (1.11.0) the keyboard up (writing to her): the pill bar steps aside, her chat sits right on it
            val typing = bottom > ui.dpi(160)
            if (top > 0 || bottom > 0) insetsSeen = true
            typingNow = typing
            bar.visibility = if (typing) View.GONE else View.VISIBLE
            barScrim.visibility = bar.visibility
            barParams.bottomMargin = ui.dpi(16) + bottom
            bar.layoutParams = barParams
            mainCol.setPadding(0, top, 0, if (typing) bottom else 0)
            if (typing) chat.setBottom(ui.dpi(8)) else roomUnderChat()
        }
        setContentView(root)
        intent?.getStringExtra(EXTRA_MUSIC_QUERY)?.let { music.find(it) }
        askContactsIfWanted(intent)
        val fromSpotify = intent?.let { spotifyBack(it) } == true
        show(savedInstanceState?.getInt("tab")?.takeIf { it in 0 until TABS } ?: (if (fromSpotify) TAB_MUSIC else null) ?: tabAsked(intent) ?: TAB_NEWS, animate = false) // (1.12.0, Emma: "que esa pestaña de novedades sea la principal")
        if (savedInstanceState == null && tabAsked(intent) == null) root.postDelayed({ if (!isFinishing && !recommendedOnce() && !selfTestOnce() && !tourOnce() && !offerVoiceOnce() && !xmasAskOnce() && !android7Once() && !recapOnce()) inviteOnce() }, 1500)
        intent?.getStringExtra("firstAsk")?.takeIf { it.isNotBlank() && savedInstanceState == null }?.let { ask -> root.postDelayed({ if (!isFinishing) chat.prefill(ask) }, 400) } // (1.17) the welcome's «prueba algo ya»: the question is typed in her chat, you only press send
        // (1.17) one small tip at a time, once each, a day apart
        if (savedInstanceState == null && tabAsked(intent) == null) root.postDelayed({ if (!isFinishing) hintOnce() }, 6000)
        // a screen of Ajustes to open on ("sub": a Group key): the emulator's screenshots ask for one
        intent?.getStringExtra(EXTRA_SUB)?.let { k -> groups.firstOrNull { it.key == k }?.let { openSub(it.page, animate = false) } }
        // (emulator screenshots) a guide to open on top of its screen: --es guide <id>
        intent?.getStringExtra("guide")?.let { g -> root.postDelayed({ if (!isFinishing) guideTour(g) }, 600) }
        // (Weekly.kt) the Sunday note's tap: Funciones, «Tu semana» open
        if (intent?.getBooleanExtra(EXTRA_WEEKLY, false) == true) root.postDelayed({ if (!isFinishing) openWeekly() }, 400)
        // (1.18) «Reportar con un toque» from a failed answer or the ears (HostBridge report:quick)
        quickReportAsked(intent)
        // (1.18) the app closed unexpectedly since last time: asked once per crash, once the screen is quiet (no other popup has the focus)
        root.postDelayed({ if (!isFinishing && !wantsUpdate && window.decorView.hasWindowFocus()) QuickReport.askCrash(this) }, 9000)
    }

    /** (1.18) The report dialog, opened from the page's «Reportar con un toque» (QuickReport.open): once per intent. */
    private fun quickReportAsked(intent: Intent?) {
        val i = intent ?: return
        val kind = i.getStringExtra(QuickReport.EXTRA_KIND) ?: return
        val code = i.getStringExtra(QuickReport.EXTRA_CODE).orEmpty()
        i.removeExtra(QuickReport.EXTRA_KIND)
        i.removeExtra(QuickReport.EXTRA_CODE)
        window.decorView.postDelayed({ if (!isFinishing) QuickReport.show(this, kind, code) }, 500)
    }

    /** Spotify's or TIDAL's page sent you back here with its code: hand it on (the tab then shows it connecting). */
    private fun spotifyBack(intent: Intent): Boolean {
        val uri = intent.data ?: return false
        if (uri.scheme != "capri") return false
        when (uri.host) {
            "spotify-callback" -> Spotify.callback(this, uri)
            "tidal-callback" -> Tidal.callback(this, uri)
            else -> return false
        }
        intent.data = null // not again if the screen is made anew
        return true
    }

    // a tab to open on ("tab", 0..4): the emulator's screenshots ask for one
    private fun tabAsked(intent: Intent?): Int? {
        // (1.17) the emulator's screenshots of «Sin Capri en el chat»: `--ez chatHide true|false`, only in a debug build
        if (intent?.hasExtra("chatHide") == true && applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0)
            CapriSettings.set(this, "chatHide", intent.getBooleanExtra("chatHide", false))
        return intent?.getIntExtra(EXTRA_TAB, -1)?.takeIf { it in 0 until TABS }
    }

    override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
        if (event.action == android.view.KeyEvent.ACTION_DOWN && event.isCtrlPressed && !event.isAltPressed &&
            !event.isShiftPressed && event.keyCode in android.view.KeyEvent.KEYCODE_1..android.view.KeyEvent.KEYCODE_7 &&
            packageManager.hasSystemFeature("org.chromium.arc")) {
            val index = event.keyCode - android.view.KeyEvent.KEYCODE_1
            show(index)
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putInt("tab", current)
    }

    /** One tab on: its icon and label in ink on a yellow capsule, the others quiet. */
    private fun show(i: Int, animate: Boolean = true) {
        while (closeSub(animate = false)) Unit
        if (searchField.text.isNotEmpty()) searchField.setText("")
        if (current == TAB_MUSIC && i != TAB_MUSIC) music.onHide()
        if (i != TAB_CHAT) endChatSession()
        if (i == TAB_STYLE || i == TAB_FUNCS) lastMine = i // (1.17) Mi Capri's last screen, for its button
        if (i == TAB_MUSIC || i == TAB_GAMES) lastFun = i // (1.17) Ocio's last screen, for its button
        val previous = current
        current = i
        searchBar.visibility = if (i == TAB_CHAT || i == TAB_MUSIC) View.GONE else View.VISIBLE // (her chat and the player need the room)
        searchFab.visibility = if (i == TAB_CHAT) View.VISIBLE else View.GONE // (1.17) her chat has the round search button instead
        callFab.visibility = searchFab.visibility // (1.17) and the call button
        syncChatShy()
        hideKeyboard()
        for ((j, t) in tabs.withIndex()) {
            t.page.visibility = if (i == j) View.VISIBLE else View.GONE
        }
        // (1.17) the bar: every button shows its name; the one this tab lies under is ink, the others quiet
        val slot = barOf(i)
        for ((k, b) in barBtns.withIndex()) {
            val on = k == slot
            // (1.16) no capsule on the button any more: the bar's indicator slides to the chosen one (placePill)
            b.icon.color = if (on) Hud.INK else Hud.PAPER_2
            b.icon.invalidateSelf()
            b.label.setTextColor(if (on) Hud.INK else Hud.PAPER_2)
            b.label.visibility = View.VISIBLE
        }
        // (1.17) the section switch: only on Mi Capri and Ocio, with their two screens (it fades in, not in modo ligero)
        val sectionOn = i == TAB_STYLE || i == TAB_FUNCS || i == TAB_MUSIC || i == TAB_GAMES
        val sectionWas = sectionBar.visibility == View.VISIBLE
        sectionBar.animate().cancel()
        sectionBar.alpha = 1f
        sectionBar.visibility = if (sectionOn) View.VISIBLE else View.GONE
        // (1.17) with no search bar above it (the player), the switch keeps clear of the campanita
        (sectionBar.layoutParams as? LinearLayout.LayoutParams)?.let { lp ->
            val want = if (searchBar.visibility == View.VISIBLE) ui.dpi(20) else ui.dpi(64)
            if (lp.rightMargin != want) { lp.rightMargin = want; sectionBar.layoutParams = lp }
        }
        if (sectionOn) {
            val mine = i == TAB_STYLE || i == TAB_FUNCS
            val pair = if (mine) listOf(TAB_STYLE to R.string.tab_style, TAB_FUNCS to R.string.tab_funcs) else listOf(TAB_MUSIC to R.string.tab_music, TAB_GAMES to R.string.tab_games)
            for ((k, v) in sectionViews.withIndex()) {
                val (tab, name) = pair[k]
                val on = tab == i
                v.tag = tab
                v.text = getString(name).uppercase()
                v.setTextColor(if (on) Hud.INK else Hud.PAPER_2)
                v.background = if (on) Hud.Plate(Hud.YELLOW, 0, cut = ui.dp(6f), stroke = 0f, offset = 0f)
                else Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            }
            // first time on a screen with a second one beside it: say so, once
            val hintPrefs = getSharedPreferences("app", MODE_PRIVATE)
            if (!sectionWas && !hintPrefs.getBoolean("sectionHint", false)) {
                hintPrefs.edit().putBoolean("sectionHint", true).apply()
                Toast.makeText(this, getString(R.string.hint_section, getString(pair[0].second), getString(pair[1].second)), Toast.LENGTH_LONG).show()
            }
            if (!sectionWas && animate && ui.motionLevel > 0) {
                sectionBar.alpha = 0f
                sectionBar.animate().alpha(1f).setDuration(220).start()
            }
        }
        // 1.9.0 ("cuando cambio entre pestañas se traba un poco"): a short smooth slide on the GPU, and
        // the page brought up to date once it's in, not in the middle of it
        if (i == TAB_SETTINGS) (tabs[i].page as? ScrollView)?.scrollTo(0, 0)
        // (1.17) the tip that belongs to this moment, once: her settings have the search above them
        if (i == TAB_SETTINGS && animate && !OnboardingActivity.needed(this)) tabs[i].page.postDelayed({ if (current == TAB_SETTINGS && !isFinishing) hintOnce("search") }, 1200)
        if (i == TAB_CHAT) chat.onShow()
        if (i == TAB_MUSIC) music.onShow()
        // (1.16) the indicator goes to the tab once the labels have settled (the bar's layout); the bolt and the page come in
        // from the side the tab lies on, relative to the one we left
        pillTo = barOf(i) // (1.17) the indicator goes to the bar button this tab lies under
        pillAnimate = animate
        bar.requestLayout()
        if (animate) {
            val fromRight = i > previous
            if (i != previous && ui.motionLevel == 2) boltWipe.play(toRight = fromRight) // (only with everything on: not in modo ligero)
            ui.tabEnter(tabs[i].page, fromRight = fromRight)
            if (i == TAB_NEWS && i != previous) cascade(tabs[i].page)
            content.removeCallbacks(refreshLater)
            // (1.16) the page brought up to date once its glide has ended, never in the middle of it (that hitch read as a stutter)
            content.postDelayed(refreshLater, if (ui.motionLevel == 2) 440L else 200L)
        } else refresh()
    }

    /** (1.17) Inicio's blocks rise in one after the other (a short, soft stagger; nothing in ultra ligero). */
    private fun cascade(page: View) {
        if (ui.motionLevel == 0) return
        val col = (page as? ScrollView)?.getChildAt(0) as? LinearLayout ?: return
        val rise = ui.dp(12f)
        for (k in 0 until minOf(col.childCount, 8)) {
            val v = col.getChildAt(k)
            v.animate().cancel()
            v.alpha = 0f
            v.translationY = rise
            v.animate().alpha(1f).translationY(0f).setStartDelay(60L + k * 40L).setDuration(300)
                .setInterpolator(android.view.animation.DecelerateInterpolator(1.6f)).start()
        }
    }

    /** (1.17) The bar button a tab lies under: 0 Chat, 1 Inicio, 2 Mi Capri, 3 Ocio, 4 Ajustes. */
    private fun barOf(tab: Int): Int = when (tab) {
        TAB_CHAT -> 0
        TAB_NEWS, TAB_CMDS -> 1
        TAB_STYLE, TAB_FUNCS -> 2
        TAB_MUSIC, TAB_GAMES -> 3
        else -> 4
    }

    /** (1.17) The tab a bar button opens: Mi Capri and Ocio open the screen they were on last. */
    private fun primaryTab(slot: Int): Int = when (slot) {
        0 -> TAB_CHAT
        1 -> TAB_NEWS
        2 -> lastMine
        3 -> lastFun
        else -> TAB_SETTINGS
    }

    /** (1.16) The indicator goes to the chosen tab's button: a spring that stretches (the leading edge runs a little ahead). */
    private fun placePill() {
        val i = pillTo
        pillTo = -1
        val b = barBtns[i].button
        val l = b.left.toFloat()
        val r = b.right.toFloat()
        val t = b.top.toFloat()
        val bo = b.bottom.toFloat()
        val pb = pillBar
        pillAnim?.cancel()
        val level = ui.motionLevel
        if (!pillAnimate || level == 0 || pb.indRight <= pb.indLeft) {
            // the first placement, or animations off: it's there
            pb.indLeft = l; pb.indRight = r; pb.indTop = t; pb.indBottom = bo
            return
        }
        val sl = pb.indLeft
        val sr = pb.indRight
        val movingRight = (l + r) / 2 > (sl + sr) / 2
        pillAnim = ValueAnimator.ofFloat(0f, 1f).apply {
            // (1.16) a real spring (Ui.SPRING_PILL), the leading edge a little ahead so it stretches as it goes; modo ligero: a short glide
            duration = if (level == 2) 460 else 180
            interpolator = LinearInterpolator()
            val glide = android.view.animation.DecelerateInterpolator(2f)
            addUpdateListener { a ->
                val f = a.animatedFraction
                val lead = if (level == 2) Ui.SPRING_PILL.getInterpolation(minOf(1f, f * 1.18f)) else glide.getInterpolation(f) // the edge it moves toward
                val trail = if (level == 2) Ui.SPRING_PILL.getInterpolation(maxOf(0f, (f - 0.12f) / 0.88f)) else glide.getInterpolation(f) // the edge it leaves
                pb.indLeft = pillMix(sl, l, if (movingRight) trail else lead)
                pb.indRight = pillMix(sr, r, if (movingRight) lead else trail)
            }
            start()
        }
        pb.indTop = t
        pb.indBottom = bo
        if (level == 2) flashBorder()
    }

    private fun pillMix(a: Float, b: Float, t: Float) = a + (b - a) * t

    /** (1.16) The bar's border flashes red once (0 to 1 and back in 200 ms) on a change of tab. */
    private fun flashBorder() {
        pillFlashAnim?.cancel()
        pillFlashAnim = ValueAnimator.ofFloat(0f, 1f, 0f).apply {
            duration = 200
            addUpdateListener { pillBar.flash = it.animatedValue as Float }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: android.animation.Animator) { pillBar.flash = 0f }
            })
            start()
        }
    }

    /** (1.16) The red glow under the lifted item fades to [to], inside the bar. */
    private fun glowTo(to: Float, ms: Long) {
        glowAnim?.cancel()
        glowAnim = ValueAnimator.ofFloat(pillBar.glowAlpha, to).apply {
            duration = ms
            addUpdateListener { pillBar.glowAlpha = it.animatedValue as Float }
            start()
        }
    }

    /** (1.16, 1.17) The bar button under the finger (its index in the bar): the nearest one to x (the bar's own padding counts as its edge). */
    private fun tabUnder(x: Float): Int {
        var best: View? = null
        var bestD = Float.MAX_VALUE
        for (k in 0 until bar.childCount) {
            val b = bar.getChildAt(k)
            if (b.visibility == View.GONE) continue // (1.18) a button hidden by «Modo fácil» has no place under the finger
            val d = if (x < b.left) b.left - x else if (x > b.right) x - b.right else 0f
            if (d < bestD) { bestD = d; best = b }
        }
        return barBtns.indexOfFirst { it.button === best }
    }

    /**
     * (1.16, Emma: «al poner el dedo sobre el menú se alce… dentro del mismo elemento») the finger on the bar: the item under it
     * rises inside the bar (and the bar with it, a little), the glow shows under it; sliding moves the lift, with a tick each
     * time. Let go: that item is chosen. Above the bar by more than 80 dp: cancelled, nothing changes.
     */
    private fun barTouch(e: MotionEvent): Boolean {
        val above = e.y < -ui.dp(80f)
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> liftTab(tabUnder(e.x))
            MotionEvent.ACTION_MOVE -> if (above) dropLift() else liftTab(tabUnder(e.x))
            MotionEvent.ACTION_UP -> {
                val pick = if (above) -1 else tabUnder(e.x)
                dropLift()
                // (1.16) the tab you're already on, tapped again: back to its top with a glide (no replay of its entrance)
                // (1.17) Mi Capri or Ocio tapped again while on its other screen: that button's section goes to its top instead
                if (pick >= 0 && pick == barOf(current) && sub == null) toTop(current)
                else if (pick >= 0) show(primaryTab(pick))
            }
            MotionEvent.ACTION_CANCEL -> dropLift()
        }
        return true
    }

    private fun toTop(t: Int) {
        flashBorder()
        val page = tabs[t].page
        (page as? ScrollView)?.smoothScrollTo(0, 0)
    }

    /** The item rises (a tick of haptics); the one it leaves goes back down with a spring. */
    private fun liftTab(t: Int) {
        if (t < 0 || t == lifted) return
        if (lifted >= 0) sinkTab(lifted)
        lifted = t
        val btn = barBtns[t].button
        bar.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
        val level = ui.motionLevel
        if (level == 0) return // ultra ligero: the tick, nothing moves
        btn.animate().cancel()
        // (1.16) it pops up on a bouncy spring (its own curve each time: a previous one would stick to the animator)
        btn.animate().translationY(-ui.dp(6f)).scaleX(1.14f).scaleY(1.14f).setDuration(if (level == 2) 340 else 120)
            .setInterpolator(if (level == 2) Ui.SPRING_BOUNCY else android.view.animation.DecelerateInterpolator(2f)).start()
        pillBar.glowLeft = btn.left + ui.dp(8f)
        pillBar.glowRight = btn.right - ui.dp(8f)
        glowTo(1f, 120)
        if (level == 2) {
            bar.animate().cancel()
            bar.animate().translationY(-ui.dp(3f)).setDuration(340).setInterpolator(Ui.SPRING_SOFT).start()
        }
    }

    private fun sinkTab(t: Int) {
        barBtns[t].button.animate().cancel()
        val level = ui.motionLevel
        barBtns[t].button.animate().translationY(0f).scaleX(1f).scaleY(1f).setDuration(if (level == 2) 420 else 140)
            .setInterpolator(if (level == 2) Ui.SPRING_BOUNCY else android.view.animation.DecelerateInterpolator(2f)).start()
    }

    /** Lets go of the lifted item: it springs back, the bar settles, the glow goes. */
    private fun dropLift() {
        if (lifted < 0) return
        sinkTab(lifted)
        lifted = -1
        glowTo(0f, 200)
        bar.animate().cancel()
        bar.animate().translationY(0f).setDuration(if (ui.motionLevel == 2) 420 else 140)
            .setInterpolator(if (ui.motionLevel == 2) Ui.SPRING_BOUNCY else android.view.animation.DecelerateInterpolator(2f)).start()
    }
    private val refreshLater = Runnable { if (!isFinishing) refresh() }

    override fun onStart() {
        super.onStart()
        AppLock.secure(window, this)
        AppLock.onStart(this) // (1.17) the lock screen goes over her if the lock is on and the grace has run out
    }

    override fun onStop() {
        AppLock.onStop(this)
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        inFront = true
        if (::callFab.isInitialized) { paintCallBtn(); syncChatShy() }
        // (1.12.2) the language changed while you were away (her own menu): the app in it now
        if (madeIn != null && Lang.get(this) != madeIn) { recreate(); return }
        if (!::ui.isInitialized) return
        if (voiceAfterSettings) {
            voiceAfterSettings = false
            if (Ears.allowed(this) && !Ears.enabled(this)) { wantVoice = false; turnVoiceOn() } else if (!Ears.allowed(this)) wantVoice = false
        }
        CapriVoice.keepFresh(this) // (1.17) her phrases, current, on their own in the background
        gamesRecentRefresh?.invoke() // (1.17) «Seguir jugando» after coming back from a game
        ui.motionLevel = ui.motionFrom(this) // (1.16) ultra ligero / ligero / her animations: how much the app moves
        // back in the app: her service can take the microphone again if her ears are on (Android
        // only lets it while the app is in front)
        if (Ears.requested(this)) CapriService.current?.voiceChanged()
        refresh()
        checkUpdate()
        newsFeedBox?.let { NewsFeed.show(this, ui, it, onDone = { refreshBell() }) } // (NewsFeed: at most once per 10 minutes)
        refreshBell()
        if (wantsBell && ::bellPage.isInitialized) { wantsBell = false; window.decorView.post { openBell() } } // (1.15.7)
        Stats.maybePing(this)
        ticker.post(tick)
        cloudNewer()
    }

    override fun onPause() {
        super.onPause()
        inFront = false
        syncChatShy() // (1.17) out of the app she's back
        endChatSession()
        ticker.removeCallbacks(tick)
        // (1.12.0) your classes, games, sleep… saved to your account too (only what changed goes up, a little later)
        if (Account.signedIn(this)) Account.changed(this)
    }

    // (1.12.0, community: "sincronizar sus conversaciones en diferentes dispositivos") your other phone saved
    // something newer to your account: offered here when you open the app (your chats here stay, joined with those)
    private var cloudCheckedAt = 0L
    private fun cloudNewer() {
        if (!Account.signedIn(this) || System.currentTimeMillis() - cloudCheckedAt < 6 * 60 * 60_000L) return
        cloudCheckedAt = System.currentTimeMillis()
        Threads.make {
            val copy = runCatching { Account.download(this) }.getOrNull() ?: return@make
            val here = android.os.Build.MODEL.take(40)
            if (copy.first <= Account.lastSaved(this) + 60_000L || copy.second == here) return@make
            runOnUiThread {
                if (isFinishing) return@runOnUiThread
                val day = java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.MEDIUM, java.text.DateFormat.SHORT).format(java.util.Date(copy.first))
                android.app.AlertDialog.Builder(this)
                    .setMessage(getString(R.string.account_newer, copy.second.ifEmpty { "?" }, day))
                    .setPositiveButton(R.string.account_found_yes) { _, _ -> restoreCopy(copy.third) }
                    .setNegativeButton(R.string.account_found_no) { _, _ -> inBackground({ Account.upload(this) }) { say(R.string.account_ok) } }
                    .show()
            }
        }.start()
    }

    override fun onDestroy() {
        if (::music.isInitialized) music.destroy()
        guideVoice.shutdown() // (1.17) the phone's voice for the guides
        AppChat.listener = null
        AppChat.spokenListener = null
        AppChat.partialListener = null
        AppChat.undoneListener = null
        Ears.voiceListener = null
        super.onDestroy()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        // the audio library just allowed from the music tab: her import goes on
        if (requestCode == 408 && ::music.isInitialized) {
            music.permissionAnswered(grantResults.firstOrNull() == android.content.pm.PackageManager.PERMISSION_GRANTED)
            return
        }
        // the microphone just allowed from "Turn on": her ears go on with it
        if (requestCode == Permissions.MIC) {
            if (wantVoice && Ears.allowed(this)) turnVoiceOn()
            if (wantChat && current == TAB_CHAT) {
                if (Ears.allowed(this)) toggleChatSession()
                else Toast.makeText(this, R.string.settings_voice_nomic, Toast.LENGTH_LONG).show()
            }
            if (wantVoice && !Ears.allowed(this)) Toast.makeText(this, R.string.settings_voice_nomic, Toast.LENGTH_LONG).show()
            wantVoice = false
            wantChat = false
        }
        // (1.18) the notification permission just allowed from Ajustes › Reloj: her notification for the watch goes up
        if (requestCode == WatchTalk.ASK) Threads.make { WatchTalk.refresh(applicationContext) }.start()
        // your calendar just allowed from «Tú»: her reminders from it go on with it
        if (requestCode == Permissions.CALENDAR) {
            Agenda.setCalendar(this, Agenda.calendarAllowed(this))
            if (!Agenda.calendarAllowed(this)) Toast.makeText(this, R.string.you_calendar_denied, Toast.LENGTH_LONG).show()
        }
        if (requestCode == Permissions.CONTACTS && !Contacts.allowed(this)) Toast.makeText(this, R.string.you_contacts_denied, Toast.LENGTH_LONG).show()
        // (Emma: "se abre a cada rato") denied for good (Android won't ask again): her "llama a…" stops bringing the app up for it
        if (requestCode == Permissions.CONTACTS) getSharedPreferences("app", MODE_PRIVATE).edit()
            .putBoolean("contactsNoMore", !Contacts.allowed(this) && !shouldShowRequestPermissionRationale(android.Manifest.permission.READ_CONTACTS)).apply()
        CapriService.current?.voiceChanged()
        refresh()
    }

    private var wantVoice = false
    /** (1.18.2) the switch was tapped with the microphone blocked and the system's settings page opened: finish on coming back. */
    private var voiceAfterSettings = false
    private var wantChat = false
    private var chatSession = false

    private fun endChatSession() {
        if (chatSession && Ears.conversation) Ears.setConversation(this, false)
        chatSession = false
    }

    // A tap is permission for this conversation only. Never flip the persistent wake switch here.
    fun toggleChatSession() {
        when {
            Ears.conversation -> {
                Ears.setConversation(this, false)
                chatSession = false
            }
            !CapriService.running -> Toast.makeText(this, R.string.chat_voice_start_capri, Toast.LENGTH_LONG).show()
            !Ears.allowed(this) -> {
                wantChat = true
                Permissions.ask(this, android.Manifest.permission.RECORD_AUDIO, Permissions.MIC)
            }
            else -> {
                Ears.setConversation(this, true)
                chatSession = Ears.conversation
                if (!chatSession) Toast.makeText(this, R.string.voice_busy, Toast.LENGTH_LONG).show()
            }
        }
    }
    /**
     * (1.17, Emma) The call button of her chat. Whatever is missing, it helps instead of failing: her voice off turns on
     * (a call is spoken), her service off starts (when Android lets her draw), the microphone is asked right there.
     * Tapped again while it lasts, it hangs up.
     */
    private fun callFromHeader() {
        if (Ears.conversation) { toggleChatSession(); paintCallBtn(); return }
        if (!Store(this).configFlag("speak", true)) {
            CapriSettings.set(this, "speak", true)
            Toast.makeText(this, R.string.chat_call_voice_on, Toast.LENGTH_SHORT).show()
        }
        if (!CapriService.running) {
            if (!Settings.canDrawOverlays(this)) {
                Toast.makeText(this, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
                Vendor.overlay(this)
                return
            }
            Toast.makeText(this, R.string.chat_call_starting, Toast.LENGTH_SHORT).show()
            CapriService.start(this)
            shell.postDelayed({
                if (CapriService.running) toggleChatSession() else Toast.makeText(this, R.string.chat_voice_start_capri, Toast.LENGTH_LONG).show()
                paintCallBtn()
            }, 2000)
            return
        }
        toggleChatSession()
        callFab.postDelayed({ paintCallBtn() }, 400)
    }

    /** (1.17) The call button: yellow outline at rest, a green plate while in the call (the chat's line says «En llamada» too). */
    fun paintCallBtn() {
        if (!::callFab.isInitialized) return
        val live = Ears.conversation
        callFab.background = if (live) Ui.Pill(Hud.GREEN, Hud.GREEN, ui.dp(1.5f))
            else Ui.Pill(Hud.INK, Hud.YELLOW, ui.dp(1.5f))
        callIcon.background = Ui.Icon(if (live) "hangup" else "call", if (live) Hud.INK else Hud.YELLOW) // the handset, laid down while in the call
        callFab.contentDescription = getString(if (live) R.string.chat_call_hang else R.string.chat_call_btn)
    }

    /**
     * (1.17, Emma: "que no aparezca el avatar mientras usamos el chat") with the switch on, her window steps aside while
     * the Chat tab is in front (she goes on answering, in writing and with her voice); anywhere else she's as ever.
     */
    fun syncChatShy() {
        val want = inFront && current == TAB_CHAT && Store(this).configFlag("chatHide", false)
        Overlay.chatShy = want
        CapriService.current?.overlay?.shy(want, "chat")
    }

    /** (1.14.0) She wanted to call someone by name and can't see your contacts yet: Android's prompt, here. */
    private fun askContactsIfWanted(i: Intent?) {
        if (i?.getBooleanExtra(EXTRA_ASK_CONTACTS, false) != true) return
        i.removeExtra(EXTRA_ASK_CONTACTS)
        if (!Contacts.allowed(this)) requestPermissions(arrayOf(android.Manifest.permission.READ_CONTACTS), Permissions.CONTACTS)
    }

    private var wantsBell = false // (1.15.7) opened from the news notification: the campanita opens once the app is built
    private var wantsUpdate = false // opened from the "new version" notification: straight into it

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // (1.13.0) "pon música" / a song to look for: the music tab, with it already searched
        intent.getStringExtra(EXTRA_MUSIC_QUERY)?.let { if (::music.isInitialized) music.find(it) }
        askContactsIfWanted(intent)
        // (1.13.0) back from Spotify's authorization (capri://spotify-callback): the music tab, connecting
        if (spotifyBack(intent) && ::ui.isInitialized) show(TAB_MUSIC)
        if (intent.getBooleanExtra(EXTRA_BELL, false)) {
            intent.removeExtra(EXTRA_BELL)
            if (::bellPage.isInitialized) window.decorView.post { openBell() }
        }
        if (intent.getBooleanExtra(EXTRA_UPDATE, false)) {
            wantsUpdate = true
            if (::ui.isInitialized) show(TAB_NEWS)
        } else tabAsked(intent)?.let { if (::ui.isInitialized) show(it) }
        if (::ui.isInitialized) intent.getStringExtra(EXTRA_SUB)?.let { k -> groups.firstOrNull { it.key == k }?.let { openSub(it.page) } }
        if (::ui.isInitialized && intent.getBooleanExtra(EXTRA_WEEKLY, false)) openWeekly() // (Weekly.kt) the Sunday note's tap
        quickReportAsked(intent) // (1.18) «Reportar con un toque» while the app was already open
    }

    private fun toggleVoice() {
        if (Ears.enabled(this)) return Ears.setEnabled(this, false, "switch").also { refresh() }
        // Los motores locales y sus descargas no dependen del servicio de voz del sistema.
        if (Lang.current(this) !in WakeWord.Models.NAMES && !Ears2.wanted(this) &&
            !Ears.hasPlatformEngine(this)) {
            Toast.makeText(this, if (Vendor.huawei) R.string.settings_voice_none_huawei else R.string.settings_voice_none, Toast.LENGTH_LONG).show()
            return
        }
        if (!Ears.allowed(this)) {
            wantVoice = true
            // (1.18.2) Android no longer shows its prompt (refused twice, or the system took the permission back): the switch used to
            // stay off and the app's settings page opened with no word. Now she says why, and turns on by herself when you come back with it allowed.
            if (Permissions.blocked(this, android.Manifest.permission.RECORD_AUDIO)) {
                voiceAfterSettings = true
                Toast.makeText(this, R.string.settings_voice_nomic, Toast.LENGTH_LONG).show()
            }
            Permissions.ask(this, android.Manifest.permission.RECORD_AUDIO, Permissions.MIC)
            return
        }
        turnVoiceOn()
    }

    /** The voice switch goes on. (1.17) On phones with the neural ears, the packs come down with it (startVoiceDownload). */
    private fun turnVoiceOn() {
        Ears.setEnabled(this, true)
        refresh()
        if (Ears2.supported() && Ears2.appLang(this) != null) startVoiceDownload()
    }

    /** (1.17) Everything the voice needs, the best engine for this phone: ready already, or asked on mobile data, or downloaded now. */
    private fun startVoiceDownload() {
        if (Ears2.ready(this)) {
            CapriService.current?.ears?.restartPassive()
            return
        }
        val cm = getSystemService(android.net.ConnectivityManager::class.java)
        if (cm?.isActiveNetworkMetered == true) {
            // mobile data: she asks first; Cancelar keeps the switch on, and the Wi-Fi-only download comes later
            android.app.AlertDialog.Builder(this).setMessage(getString(R.string.voice_dl_metered, ears2Mb()))
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(R.string.voice_dl_continue) { _, _ -> runVoiceDownload() }
                .show()
            return
        }
        runVoiceDownload()
    }

    private fun runVoiceDownload() {
        setupSay("setup.s4")
        Toast.makeText(this, getString(R.string.voice_dl_start, ears2Mb()), Toast.LENGTH_LONG).show()
        showVoice()
        Ears2.enableAll(this) { ok ->
            CapriService.current?.ears?.restartPassive()
            showNeural()
            if (ok) setupSay("setup.s5") else {
                setupSay("setup.s6")
                Toast.makeText(this, R.string.voice_dl_fail, Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun page(build: LinearLayout.() -> Unit): View {
        val col = ui.col().apply {
            setPadding(ui.dpi(20), ui.dpi(24), ui.dpi(20), ui.dpi(110)) // room for the pill bar
            build()
        }
        return ScrollView(this).apply { isFillViewport = true; addView(col) }
    }

    // ---------- What's new ----------

    private fun newsPage() = page {
        // header: her face in a cut frame, the project line in cyan, her name in yellow
        val header = ui.row()
        val face = FrameLayout(this@MainActivity).apply {
            background = Hud.Plate(Hud.INK_2, Hud.YELLOW, Hud.MANE, cut = ui.dp(12f), stroke = ui.dp(2f), offset = ui.dp(4f))
            setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(8), ui.dpi(8))
            addView(ImageView(this@MainActivity).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                ui.face("grin")?.let { setImageBitmap(it) }
            }, FrameLayout.LayoutParams(ui.dpi(72), ui.dpi(72)))
        }
        header.addView(face)
        header.addView(ui.col().apply {
            setPadding(ui.dpi(16), 0, 0, 0)
            addView(ui.text("/// PROJECT CAPRICORN", 11f, Hud.MANE, ui.mono).apply { letterSpacing = 0.12f })
            addView(ui.text("CAPRI", 44f, Hud.YELLOW, ui.head).apply { letterSpacing = 0.06f; includeFontPadding = false })
            addView(ui.text("ANDROID // v${Beta.shown(this@MainActivity)}", 10f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.1f })
        }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        addView(header)
        // a WebView too old for her page (1.9.0): she can't show up at all until it's updated
        if (Perf.webViewTooOld()) addView(ui.card(Hud.RED).apply {
            addView(ui.label(getString(R.string.webview_old_title), Hud.RED))
            addView(ui.text(getString(R.string.webview_old_how, Perf.webView()), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.button(getString(R.string.webview_update) + " ↗", Ui.Kind.MAIN) {
                val pkg = Perf.webViewPackage()
                Vendor.store(this@MainActivity, pkg) // (1.11.0: AppGallery on a Huawei without Play)
            }, ui.block(10))
        }, ui.block(16))

        // (1.17) the community in ONE folded card, at the very top (Emma: «súbelo al principio»): Discord, Donar, TikTok, X
        if (Easy.homeKeeps("community", ui.easy)) addView(fold(ui.card(Hud.RED).apply {
            addView(ui.label(getString(R.string.community_title), Hud.RED))
            addView(ui.text(getString(R.string.community_how_short), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.button(getString(R.string.community_discord) + " ↗", Ui.Kind.LINE) { openLink(DISCORD) }, ui.block(10))
            addView(ui.button(getString(R.string.community_tiktok) + " ↗", Ui.Kind.LINE) { openLink(TIKTOK) }, ui.block(8))
            addView(ui.button(getString(R.string.community_x) + " ↗", Ui.Kind.LINE) { openLink(X) }, ui.block(8))
        }), ui.block(14))
        // (Emma: «saca el botón de donar, es importante») Donar always in sight, outside the folded card
        // (no en la versión de Play: Google pide su propio sistema de pagos para donaciones)
        // (1.17) as a green outline, not a filled block: it stays in sight, but «Iniciar Capri» is the one loud button of the screen
        if (BuildConfig.DONATE) addView(ui.button(getString(R.string.main_donate), Ui.Kind.LINE) { showSupport(asked = true) }.apply {
            // the heart is a drawn icon on the button's left, not a glyph in its text
            setTextColor(Hud.GREEN)
            compoundDrawablePadding = ui.dpi(8)
            setCompoundDrawablesRelative(ui.glyph("heart", Hud.GREEN, 16f), null, null, null)
        }, ui.block(10))
        // status and Start
        val status = ui.card()
        val statusRow = ui.row()
        statusDot = View(this@MainActivity)
        statusRow.addView(statusDot, LinearLayout.LayoutParams(ui.dpi(10), ui.dpi(10)).apply { rightMargin = ui.dpi(10) })
        statusWord = ui.text("", 13f, Hud.PAPER, ui.mono).apply { letterSpacing = 0.14f }
        statusRow.addView(statusWord)
        status.addView(statusRow)
        // (1.17) the ON/OFF word says it all: the sentence under it is kept (refresh() fills it) but no longer shown
        statusText = ui.text("", 14f, Hud.PAPER_2, ui.body)
        addView(status, ui.block(14))
        // (1.17) the overlay permission, right here while it is missing (refresh() hides it once granted)
        overlayBtn = ui.button(getString(R.string.home_perm_btn), Ui.Kind.MAIN) { Vendor.overlay(this@MainActivity) }
        addView(overlayBtn, ui.block(10))
        startBtn = ui.button("", Ui.Kind.MAIN) {
            if (!Settings.canDrawOverlays(this@MainActivity)) {
                // (1.17) no detour through Ajustes: straight to Android's overlay screen
                Toast.makeText(this@MainActivity, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
                Vendor.overlay(this@MainActivity)
                return@button
            }
            if (CapriService.running) CapriService.send(this@MainActivity, CapriService.ACTION_QUIT) else CapriService.start(this@MainActivity)
            startBtn.postDelayed({ refresh() }, 700)
        }
        addView(startBtn, ui.block(14))
        // (1.17) Tu recap, right under the Start button
        // (one main button per screen: Iniciar is it; her recap is the second voice, an outline)
        if (Easy.homeKeeps("recap", ui.easy)) addView(ui.button(getString(R.string.recap_top_button), Ui.Kind.LINE) { PageActivity.open(this@MainActivity, "recap") }, ui.block(14))
        // (1.18) Su cuarto: always one tap from Inicio (also in easy mode, where Mi Capri is not in the bar)
        addView(ui.button(getString(R.string.room_title), Ui.Kind.LINE) { PageActivity.open(this@MainActivity, "room") }, ui.block(14))
        // (1.17) Te falta: what is still not set up (her ears, her own AI), each one a tap away; gone when there is nothing
        todoBox = ui.card(Hud.YELLOW)
        if (Easy.homeKeeps("todo", ui.easy)) addView(todoBox, ui.block(14))
        if (Easy.homeKeeps("todo", ui.easy)) drawTodo()
        // (1.17) Descubre: the things she can do, so people find the options they already have
        if (Easy.homeKeeps("discover", ui.easy)) addView(discoverCard().also { spots["news:store"] = it }, ui.block(14))
        // (1.18) «Modo fácil»: three big buttons instead of all of the above
        if (ui.easy) easyHome()

        // (1.17.0) «Capri, revísate»: she looks at her mic, ears, permissions, internet and AI, says what fails and offers the fix
        if (Easy.homeKeeps("selfcheck", ui.easy)) addView(ui.button(getString(R.string.selfcheck_button), Ui.Kind.LINE) { runSelfTest() }, ui.block(14))
        // (1.17) Comandos and the voice tutorial: one row of two quiet buttons instead of a card and a paragraph
        if (Easy.homeKeeps("commands", ui.easy)) addView(ui.row().apply {
            addView(ui.button(getString(R.string.tab_cmds) + " ›", Ui.Kind.LINE) { show(TAB_CMDS) }.also { spots["news:cmds"] = it },
                LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(6) })
            addView(ui.button(getString(R.string.vt_open_short), Ui.Kind.LINE) { voiceTutorial() },
                LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = ui.dpi(6) })
        }, ui.block(16))
        updatesBody()
        // (1.8.2, Emma: no credit line here) the license and its Required Notice stay a tap away, as on the web
        addView(ui.text(getString(R.string.main_license_link), 11f, Hud.PAPER_3, ui.mono).apply {
            letterSpacing = 0.08f
            isClickable = true
            setPadding(0, ui.dpi(6), 0, ui.dpi(6))
            setOnClickListener { showLicense() }
        }, ui.block(24))
    }

    /** (1.17) Descubre: eight things she can do. Three show at a time (the day picks which), the rest a tap away. */
    private fun discoverCard(): LinearLayout {
        val tips = listOf(
            Triple(R.string.d_voice, R.string.d_voice_how, { openGroup("voice") }),
            Triple(R.string.d_ai, R.string.d_ai_how, { openGroup("ai") }),
            Triple(R.string.d_account, R.string.d_account_how, { openGroup("personal") }),
            Triple(R.string.d_news, R.string.d_news_how, { openGroup("news") }),
            Triple(R.string.d_style, R.string.d_style_how, { show(TAB_STYLE) }),
            Triple(R.string.d_cmds, R.string.d_cmds_how, { show(TAB_CMDS) }),
            Triple(R.string.d_games, R.string.d_games_how, { show(TAB_GAMES) }),
            Triple(R.string.d_home, R.string.d_home_how, { openGroup("home") })
        )
        val start = java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_YEAR) % tips.size
        var showAll = false
        val tipList = ui.col()
        lateinit var toggle: TextView
        fun redraw() {
            tipList.removeAllViews()
            val picked = if (showAll) tips.indices.toList() else (0 until 3).map { (start + it) % tips.size }
            val tipIcons = listOf("mic" to Hud.MANE, "globe" to Hud.GREEN, "person" to Hud.CYAN, "bell" to Hud.YELLOW, "hanger" to Hud.RED, "terminal" to Hud.GREEN, "pad" to Hud.MANE, "home" to Hud.YELLOW)
            for (i in picked) tipList.addView(discoverRow(tips[i].first, tips[i].second, tips[i].third, hint = false, icon = tipIcons[i].first, color = tipIcons[i].second), ui.block(2))
            toggle.text = getString(if (showAll) R.string.discover_less else R.string.discover_more).uppercase()
        }
        return ui.card(Hud.CYAN).apply {
            addView(ui.label(getString(R.string.discover_title), Hud.CYAN))
            addView(weekBlock(), ui.block(8)) // (1.18) the one thing of the week
            addView(tipList, ui.block(6))
            toggle = ui.button(getString(R.string.discover_more), Ui.Kind.LINE) { showAll = !showAll; redraw() }
            addView(toggle, ui.block(8))
        }.also { redraw() }
    }

    /** (1.18) One thing Capri can do, for «Descubre a Capri»: its title, one line, icon, colour and what opens. */
    private class DiscItem(val title: Int, val how: Int, val icon: String, val color: Int, val go: () -> Unit)

    /** (1.18) The catalog of «Descubre a Capri» (ids in Discover.ORDER). A new feature = its id there + a case here. */
    private fun discoverItem(id: String): DiscItem? = when (id) {
        "agenda" -> DiscItem(R.string.calendar_title, R.string.p_calendar_how, "spark", Hud.CYAN) { PageActivity.open(this, "calendar") }
        "lists" -> DiscItem(R.string.lists_title, R.string.p_lists_how, "chat", Hud.CYAN) { PageActivity.open(this, "lists") }
        "habits" -> DiscItem(R.string.habits_title, R.string.p_habits_how, "spark", Hud.GREEN) { PageActivity.open(this, "habits") }
        "bills" -> DiscItem(R.string.bills_title, R.string.p_bills_how, "spark", Hud.YELLOW) { PageActivity.open(this, "bills") }
        "routines" -> DiscItem(R.string.routines_title, R.string.p_routines_how, "spark", Hud.GREEN) { PageActivity.open(this, "routines") }
        "automations" -> DiscItem(R.string.automations_title, R.string.p_automations_how, "spark", Hud.GREEN) { PageActivity.open(this, "automations") }
        "widgets" -> DiscItem(R.string.widgets_title, R.string.p_widgets_how, "chat", Hud.CYAN) { PageActivity.open(this, "widgets") }
        "meetings" -> DiscItem(R.string.meetings_title, R.string.p_meetings_how, "chat", Hud.GREEN) { PageActivity.open(this, "meetings") }
        "places" -> DiscItem(R.string.places_title, R.string.p_places_how, "spark", Hud.YELLOW) { PageActivity.open(this, "places") }
        "moments" -> DiscItem(R.string.moments_title, R.string.p_moments_how, "spark", Hud.RED) { PageActivity.open(this, "moments") }
        "selfcheck" -> DiscItem(R.string.selfcheck_button, R.string.disc_selfcheck_how, "shield", Hud.GREEN) { runSelfTest() }
        "easy" -> DiscItem(R.string.easy_title, R.string.easy_how, "person", Hud.MANE) { Easy.set(this, true); recreate() }
        "cook" -> DiscItem(R.string.cook_title, R.string.p_cook_how, "spark", Hud.YELLOW) { PageActivity.open(this, "cook") }
        "mood" -> DiscItem(R.string.mood_title, R.string.p_mood_how, "spark", Hud.GREEN) { PageActivity.open(this, "mood") }
        "journal" -> DiscItem(R.string.journal_title, R.string.p_journal_how, "spark", Hud.CYAN) { PageActivity.open(this, "journal") }
        "breathe" -> DiscItem(R.string.breathe_title, R.string.p_breathe_how, "spark", Hud.GREEN) { PageActivity.open(this, "breathe") }
        "stories" -> DiscItem(R.string.stories_title, R.string.p_stories_how, "spark", Hud.MANE) { PageActivity.open(this, "stories") }
        "room" -> DiscItem(R.string.room_title, R.string.p_room_how, "spark", Hud.CYAN) { PageActivity.open(this, "room") }
        "recap" -> DiscItem(R.string.disc_recap, R.string.disc_recap_how, "spark", Hud.MANE) { PageActivity.open(this, "recap") }
        else -> null
    }

    /** (1.18) «Descubre a Capri»: this week's one thing, with a button that opens it and «Ya la uso». Never a notification. */
    private fun weekBlock(): LinearLayout {
        val box = ui.col()
        fun redraw() {
            box.removeAllViews()
            val id = Discover.current(this@MainActivity, { it != "easy" || !Easy.on(this@MainActivity) })
            val item = id?.let { discoverItem(it) }
            if (id == null || item == null) {
                if (Discover.tried(this@MainActivity).isNotEmpty()) box.addView(ui.text(getString(R.string.disc_done), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) })
                return
            }
            box.addView(ui.text(getString(R.string.disc_week).uppercase(), 11f, Hud.YELLOW, ui.mono).apply { letterSpacing = 0.12f })
            box.addView(discoverRow(item.title, item.how, { Discover.markTried(this@MainActivity, id); item.go(); redraw() }, icon = item.icon, color = item.color), ui.block(4))
            box.addView(ui.button(getString(R.string.disc_known), Ui.Kind.LINE) { Discover.markTried(this@MainActivity, id); redraw() }, ui.block(6))
            box.addView(ui.text(getString(R.string.disc_count, Discover.triedCount(Discover.tried(this@MainActivity)), Discover.ORDER.size), 11f, Hud.PAPER_3, ui.mono), ui.block(6))
        }
        redraw()
        return box
    }

    /** (1.18) «Modo fácil»: Inicio keeps «Iniciar», the update card and these three big buttons. */
    private fun LinearLayout.easyHome() {
        addView(ui.button(getString(R.string.easy_talk), Ui.Kind.MAIN) { show(TAB_CHAT) }, ui.block(14))
        addView(ui.button(getString(R.string.easy_help), Ui.Kind.LINE) { openGroup("guides") }, ui.block(14))
        addView(ui.button(getString(R.string.easy_off), Ui.Kind.LINE) { Easy.set(this@MainActivity, false); recreate() }, ui.block(14))
    }

    private lateinit var todoBox: LinearLayout

    /**
     * Once, on Android 7 (below 26): the few things that are simpler there, said plainly. Only what Capri really changes:
     * modo ligero by itself (Perf.modest), no screenshot command below 9 (ControlService), no neural voice below 10 (CapriNeural).
     */
    private fun android7Once(): Boolean {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O || wantsUpdate || prefs.getBoolean("android7Told", false) || OnboardingActivity.needed(this)) return false
        prefs.edit().putBoolean("android7Told", true).apply()
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(getString(R.string.android7_title)))
            addView(ui.text(getString(R.string.android7_body), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
            addView(ui.button(getString(R.string.main_ok), Ui.Kind.MAIN) { dialog.dismiss() }, ui.block(12))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.setCancelable(true)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
        return true
    }

    /**
     * (1.17) One small tip, once ever, a day apart (Hints picks it). A small card low on the screen that does not block
     * anything: it goes away by itself after 12 s, and «Entendido» or its button closes it too. Never throws.
     */
    private fun hintOnce(moment: String? = null) {
        if (wantsUpdate || OnboardingActivity.needed(this) || !window.decorView.hasWindowFocus()) return
        runCatching {
            val c = Hints.Ctx(
                menuOk = Settings.canDrawOverlays(this),
                sizeAsked = SizePicker.asked(this),
                earsOn = Ears.enabled(this),
                notifyMissing = Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED,
                searchSeen = false
            )
            val id = (if (moment != null) moment.takeIf { Hints.moment(this, it) } else Hints.next(this, c)) ?: return@runCatching
            Hints.markShown(this, id)
            val action = Hints.actionOf(id)
            val dialog = android.app.Dialog(this)
            val card = ui.card(Hud.CYAN, Hud.MANE).apply {
                addView(ui.label(getString(R.string.hint_label), Hud.CYAN))
                addView(ui.text(getString(Hints.textOf(id)), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
                val buttons = ui.row()
                if (action != null) {
                    buttons.addView(ui.button(getString(action), Ui.Kind.MAIN) {
                        dialog.dismiss()
                        hintDo(id)
                    }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(8) })
                }
                buttons.addView(ui.button(getString(R.string.hint_ok), Ui.Kind.LINE) { dialog.dismiss() }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(buttons, ui.block(10))
            }
            val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
            dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
            dialog.setContentView(pad)
            dialog.setCancelable(true)
            dialog.window?.apply {
                setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
                // no dim, and touches outside the card still reach the screen; it sits above the bottom bar
                clearFlags(android.view.WindowManager.LayoutParams.FLAG_DIM_BEHIND)
                addFlags(android.view.WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL)
                attributes = attributes.apply {
                    gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                    y = ui.dpi(90)
                }
            }
            dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
            dialog.show()
            card.postDelayed({ runCatching { if (dialog.isShowing && !isFinishing && !isDestroyed) dialog.dismiss() } }, 12000L) // (1.18.1) the window may be gone by then
        }
    }

    /** (1.17) The button of a tip: the screen it talks about, or the permission it asks for. */
    private fun hintDo(id: String) {
        when (id) {
            "size" -> {
                show(TAB_SETTINGS)
                openGroup("screen")
            }
            "ears" -> {
                show(TAB_SETTINGS)
                openGroup("voice")
            }
            "notify" -> {
                if (Build.VERSION.SDK_INT >= 33) Permissions.ask(this, android.Manifest.permission.POST_NOTIFICATIONS, 1)
            }
        }
    }

    /**
     * (1.17.0) Once, on the opening after the recommended settings (and so after the keys of the welcome): she offers to test the
     * setup herself, in the same card style as the other asks. «Ahora no» leaves it on Inicio («Te falta») and the button.
     */
    private fun selfTestOnce(): Boolean {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        if (wantsUpdate || Doctor.tested(this) || prefs.getBoolean("selftestOffered", false) || OnboardingActivity.needed(this)) return false
        prefs.edit().putBoolean("selftestOffered", true).apply()
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(getString(R.string.selftest_title)))
            addView(ui.text(getString(R.string.selftest_body), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
            addView(ui.button(getString(R.string.selftest_go), Ui.Kind.MAIN) { dialog.dismiss(); runSelfTest() }, ui.block(12))
            addView(ui.button(getString(R.string.selftest_later), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.setCancelable(true) // back = leave things as they are
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
        return true
    }

    /** (1.17.0) The tests, in this window with a bar each (SelfTest.kt): nothing needs her service, so Capri stays off. */
    private fun runSelfTest() = SelfTest.show(this, ui, onFish = {
        startActivity(Intent(this, MainActivity::class.java).putExtra("tab", 6).putExtra(EXTRA_SUB, "voice"))
    }) { refresh() }

    /** (1.17) «Te falta»: the setup still undone, as tappable rows. Redrawn by refresh(); hidden when nothing is missing. */
    private fun drawTodo() {
        if (!::todoBox.isInitialized) return
        todoBox.removeAllViews()
        val items = ArrayList<Triple<Int, Int, () -> Unit>>()
        if (!Ears.enabled(this)) items += Triple(R.string.todo_ears, R.string.todo_ears_how, { openGroup("voice") })
        if (!Account.signedIn(this)) items += Triple(R.string.todo_account, R.string.todo_account_how, { openGroup("personal") })
        if (CapriSettings.provider(this) == "pollinations") items += Triple(R.string.todo_ai, R.string.todo_ai_how, { openGroup("ai") })
        todoBox.visibility = if (items.isEmpty()) View.GONE else View.VISIBLE
        if (items.isEmpty()) return
        todoBox.addView(ui.label(getString(R.string.todo_title), Hud.YELLOW))
        for ((t, h, a) in items) {
            val ic = when (t) { R.string.todo_ears -> "mic" to Hud.MANE; R.string.todo_account -> "person" to Hud.CYAN; R.string.todo_test -> "mic" to Hud.GREEN; else -> "globe" to Hud.GREEN }
            todoBox.addView(discoverRow(t, h, a, icon = ic.first, color = ic.second), ui.block(8))
        }
    }

    /** (1.17) One row of Descubre: its title, one line of how, a chevron; a tap does its action. */
    private fun discoverRow(title: Int, how: Int, act: () -> Unit, hint: Boolean = true, icon: String = "spark", color: Int = Hud.CYAN): LinearLayout = ui.row().apply {
        isClickable = true
        minimumHeight = ui.dpi(48) // a thumb-sized row
        gravity = Gravity.CENTER_VERTICAL
        setPadding(0, ui.dpi(6), 0, ui.dpi(6))
        ui.pressRow(this)
        setOnClickListener { act() }
        addView(View(this@MainActivity).apply { background = Ui.Icon(icon, color) }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply { rightMargin = ui.dpi(12) }) // (1.17 audit) coloured icon, like Ajustes
        val texts = ui.col()
        texts.addView(ui.text(getString(title), 15f, Hud.PAPER, ui.head))
        if (hint) texts.addView(ui.text(getString(how), 12f, Hud.PAPER_2, ui.body).apply {
            setLineSpacing(0f, 1.15f); maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END // (1.17) two lines at most (audit: one line cut the sentence mid-word)
        }, ui.block(2))
        addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        addView(ui.text("›", 20f, color, ui.mono).apply { setPadding(ui.dpi(10), 0, 0, 0) })
    }

    /** (1.17) Opens one of Ajustes' groups by its key (from Descubre). */
    private fun openGroup(key: String) {
        groups.firstOrNull { it.key == key }?.let { openSub(it.page) }
    }

    /** (1.15.0) The campanita's popup, built once (openBell shows it): the update card, the guided tour, what each
     * version brought and the news. Its fields keep the names checkUpdate/showUpdate/showBeta use. */
    private fun buildBellPage(): ScrollView = ScrollView(this).apply {
        isFillViewport = true
        addView(ui.col().apply { setPadding(0, 0, 0, ui.dpi(4)); bellBody() })
    }

    private fun LinearLayout.bellBody() {
        // (1.17, Emma: «cuando salga una update debe marcar la campanita e indicar que haya update y llevar al apartado de siempre»)
        bellUpdateBox = ui.col()
        addView(bellUpdateBox)
        fillBellUpdate()
        // (1.16.0) Tu recap: the first card, until you've opened it once (Recap.kt)
        if (Recap.unseen(this@MainActivity)) addView(recapCard(), ui.block(14))
        // "Noticias y avances": Emma's announcements and roadmap, from the website (NewsFeed.kt)
        val box = ui.col()
        addView(box)
        newsFeedBox = box
        NewsFeed.show(this@MainActivity, ui, box, onDone = { refreshBell() })
    }


    private fun LinearLayout.updatesBody() {
        // updates
        updateText = ui.text("", 13f, Hud.PAPER_2, ui.mono).apply { letterSpacing = 0.02f; setLineSpacing(0f, 1.15f) }
        updateBtn = ui.button(getString(R.string.update_go), Ui.Kind.GREEN) { update() }.apply { visibility = View.GONE }
        // (la versión de Play se actualiza desde la tienda: sin esta placa)
        if (Updater.ENABLED) addView(ui.card().also { spots["news:updates"] = it }.apply {
            addView(ui.label(getString(R.string.update_head)))
            addView(updateText, ui.block(6))
            addView(updateBtn, ui.block(10))
            // (1.15.4) look right now, whatever the 3-hour timer says, and show what it found
            addView(ui.button(getString(R.string.update_check_now), Ui.Kind.LINE) {
                if (!downloading) { release = null; checkUpdate() }
            }, ui.block(10))
            betaText = ui.text("", 12f, Hud.MANE, ui.mono).apply { letterSpacing = 0.04f; setLineSpacing(0f, 1.15f) }
            betaBtn = ui.button("", Ui.Kind.LINE) {
                Beta.setOn(this@MainActivity, !Beta.on(this@MainActivity))
                release = null
                checkUpdate()
            }
            betaBox = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL
                visibility = View.GONE
                addView(betaText)
                addView(betaBtn, ui.block(8))
                addView(ui.button("Elegir rama de la beta", Ui.Kind.LINE) {
                    val labels = arrayOf("next", "Música y ajustes", "Chromebook")
                    val branches = arrayOf("next", "codex", "chromebook")
                    val selected = branches.indexOf(Beta.branch(this@MainActivity)).coerceAtLeast(0)
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Rama de la beta")
                        .setSingleChoiceItems(labels, selected) { dialog, which ->
                            Beta.setBranch(this@MainActivity, branches[which])
                            release = null
                            dialog.dismiss()
                            checkUpdate()
                        }
                        .setNegativeButton(android.R.string.cancel, null)
                        .show()
                }, ui.block(8))
                // (1.12.0, Emma: "en las actualizaciones beta … tenga acceso al registro del teléfono para enviártelo
                // y detectar fallos") only where the beta code was sent
                addView(ui.button("Guardar registro del teléfono", Ui.Kind.GREEN) { saveLog() }, ui.block(8))
                addView(ui.button("Enviar registro a Discord", Ui.Kind.LINE) { sendLog() }, ui.block(6))
                addView(ui.button("Olvidar código en este teléfono", Ui.Kind.LINE) {
                    Beta.forget(this@MainActivity)
                    release = null
                    checkUpdate()
                }, ui.block(6))
            }
            addView(betaBox, ui.block(14))
        }, ui.block(22))

        // what each version brought (CHANGELOG.md)
        // (1.11.0) the guided tour of what's new, again whenever you want (tour.json)
        addView(ui.button(getString(R.string.tour_again), Ui.Kind.LINE) { tourOnce(force = true) }, ui.block(16))
        addView(ui.label(getString(R.string.news_head)), ui.block(26))
        // folded: just the version and how many changes; a tap opens it (and folds it again)
        for ((i, v) in changelog().take(8).withIndex()) {
            val card = ui.card(if (i == 0) Hud.YELLOW else Hud.LINE_STRONG, if (i == 0) Hud.MANE else 0)
            val head = ui.row().apply { gravity = Gravity.CENTER_VERTICAL }
            head.addView(ui.text("v" + v.first, 13f, if (i == 0) Hud.YELLOW else Hud.PAPER_2, ui.mono).apply { letterSpacing = 0.08f })
            // (1.12.0, Emma: "sepáralas por puntos, como listas de cambios y bugs") a line that's only a bold title heads a list
            val heading = { item: String -> Regex("^\\*\\*[^*]+\\*\\*$").matches(item.trim()) }
            val count = v.second.count { !heading(it) }
            head.addView(ui.text(resources.getQuantityString(R.plurals.news_changes, count, count), 12f, Hud.PAPER_3, ui.body).apply {
                setPadding(ui.dpi(10), 0, 0, 0)
            }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            val chevron = ui.text("▾", 16f, if (i == 0) Hud.MANE else Hud.PAPER_3, ui.mono)
            head.addView(chevron)
            card.addView(head)
            val items = ui.col().apply { visibility = View.GONE }
            for (item in v.second) items.addView(
                if (heading(item)) ui.label(item.trim().removePrefix("**").removeSuffix("**")) else bullet(item, i == 0),
                ui.block(if (heading(item)) 16 else 8))
            card.addView(items)
            card.isClickable = true
            card.setOnClickListener {
                val open = items.visibility != View.VISIBLE
                items.visibility = if (open) View.VISIBLE else View.GONE
                chevron.text = if (open) "▴" else "▾"
                if (open) ui.glitchIn(items)
            }
            addView(card, ui.block(10))
        }

    }

    /** The "Noticias y avances" box of the popup, to refresh when it's opened or the app comes back (NewsFeed: once per 10 minutes). */
    private var newsFeedBox: LinearLayout? = null

    // (1.15.0) the campanita: a round button over every tab (its number of what's unseen), and the popup it opens
    private lateinit var bellBtn: FrameLayout
    private lateinit var bellBadge: TextView
    private lateinit var bellPage: ScrollView
    private var bellDialog: android.app.Dialog? = null
    private var bellUpdateBox: LinearLayout? = null

    /** (1.17) The campanita's first card while a newer version is waiting: says so, and the button goes to Inicio › Actualizaciones. */
    private fun fillBellUpdate() {
        val box = bellUpdateBox ?: return
        box.removeAllViews()
        val v = Updater.pendingVersion(this) ?: return
        box.addView(ui.card(Hud.GREEN, Hud.MANE).apply {
            addView(ui.label(getString(R.string.bell_update_title, v), Hud.GREEN))
            addView(ui.button(getString(R.string.bell_update_go).uppercase() + " ›", Ui.Kind.GREEN) { goToUpdates() }, ui.block(10))
        }, ui.block(14))
    }

    /** (1.17) Closes the campanita and shows Inicio at its «Actualizaciones» card (the update button is there). */
    private fun goToUpdates() {
        bellDialog?.dismiss()
        show(TAB_NEWS)
        val card = spots["news:updates"] ?: return
        val page = tabs[TAB_NEWS].page as? ScrollView ?: return
        page.post {
            val r = android.graphics.Rect(0, 0, card.width, card.height)
            page.offsetDescendantRectToMyCoords(card, r)
            page.smoothScrollTo(0, (r.top - ui.dpi(70)).coerceAtLeast(0))
        }
    }

    /** The changelog's versions shown, newest first: the campanita counts the ones newer than the last you saw. */
    private fun bellVersions(): List<String> = changelog().take(8).map { it.first }

    /** The campanita's number: what you haven't seen yet (Bell.kt). No number, no badge. */
    private fun refreshBell() {
        if (!::bellBadge.isInitialized) return
        val n = Bell.unseen(this, emptyList(), NewsFeed.items(this), Updater.pendingVersion(this))
        bellBadge.text = if (n > 9) "9+" else n.toString()
        bellBadge.visibility = if (n > 0) View.VISIBLE else View.GONE
    }

    /**
     * (1.15.0) The campanita's popup: updates, the guided tour, what each version brought and the news, in a dialog
     * (✕, tapping outside or Back close it). Opening it has seen all of it: the number goes away.
     */
    private fun openBell() {
        if (isFinishing || bellDialog?.isShowing == true) return
        val news = NewsFeed.items(this)
        Bell.unseen(this, emptyList(), news, null) // (1.16.1) counted here for its side effect only: the "nothing new" line went (it showed before the feed loaded)
        Bell.markSeen(this, emptyList(), news, null)
        refreshBell()
        fillBellUpdate()
        val dialog = android.app.Dialog(this)
        val close = ui.iconText("close", Hud.PAPER_2, 18f).apply {
            gravity = Gravity.CENTER
            minimumWidth = ui.dpi(44); minimumHeight = ui.dpi(44) // (1.17) thumb-sized
            setPadding(ui.dpi(8), ui.dpi(4), ui.dpi(8), ui.dpi(4))
            contentDescription = getString(android.R.string.cancel)
            isClickable = true
            setOnClickListener { dialog.dismiss() }
        }
        // (1.15.11, Emma: «añade un botón que refresque las noticias manualmente») looks at the website again right now
        val refresh = ui.text("↻", 22f, Hud.YELLOW, ui.mono).apply {
            gravity = Gravity.CENTER
            minimumWidth = ui.dpi(44); minimumHeight = ui.dpi(44)
            setPadding(ui.dpi(8), ui.dpi(4), ui.dpi(8), ui.dpi(4))
            contentDescription = getString(R.string.news_refresh)
            isClickable = true
            setOnClickListener {
                Toast.makeText(this@MainActivity, R.string.news_refreshing, Toast.LENGTH_SHORT).show()
                newsFeedBox?.let { box -> NewsFeed.show(this@MainActivity, ui, box, force = true, onDone = { refreshBell() }) }
            }
        }
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.row().apply {
                addView(ui.text(getString(R.string.news_feed_title).uppercase(), 18f, Hud.YELLOW, ui.head).apply { letterSpacing = 0.06f },
                    LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(refresh)
                addView(close)
            })
            (bellPage.parent as? ViewGroup)?.removeView(bellPage)
            addView(bellPage, LinearLayout.LayoutParams(MATCH_PARENT, (resources.displayMetrics.heightPixels * 0.62).toInt()).apply { topMargin = ui.dpi(10) })
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.setOnDismissListener {
            (bellPage.parent as? ViewGroup)?.removeView(bellPage) // back to being built, for the next time
            bellDialog = null
            Bell.markSeen(this, emptyList(), NewsFeed.items(this), null)
            refreshBell()
        }
        bellDialog = dialog
        dialog.show()
        if (ui.motionLevel > 0) { // (1.17) it drops in from the bell: a short rise and fade, not a pop
            pad.alpha = 0f; pad.translationY = -ui.dp(16f)
            pad.animate().alpha(1f).translationY(0f).setDuration(200).setInterpolator(android.view.animation.DecelerateInterpolator(1.8f)).start()
        }
        newsFeedBox?.let { NewsFeed.show(this, ui, it, force = true, onDone = { refreshBell() }) } // (1.15.11) always a fresh look when you open it
    }

    /** The license (assets/capri/LICENSE, with its Required Notice), in full. */
    private fun showLicense() {
        val text = runCatching { assets.open("capri/LICENSE").bufferedReader().use { it.readText() } }.getOrDefault("")
        val body = ui.text(text, 11f, Hud.PAPER_2, ui.mono).apply {
            setPadding(ui.dpi(20), ui.dpi(16), ui.dpi(20), ui.dpi(16))
            setTextIsSelectable(true)
        }
        android.app.AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle(getString(R.string.main_license_link))
            .setView(ScrollView(this).apply { setBackgroundColor(Hud.INK); addView(body) })
            .setPositiveButton(android.R.string.ok, null)
            .show()
    }

    /** "- **Title:** the rest" → a spark, the title in her display face, the rest as body text. */
    private fun bullet(item: String, fresh: Boolean): TextView {
        val clean = item.replace("`", "")
        val m = Regex("^\\*\\*(.+?)\\*\\*\\s*(.*)$", RegexOption.DOT_MATCHES_ALL).find(clean)
        val plain = { t: String -> t.replace("*", "") } // *italics* and any ** left: just the words
        // the spark is a drawn icon over the first character (an ImageSpan), not a glyph
        val s = SpannableStringBuilder("  ")
        s.setSpan(ImageSpan(ui.glyph("sparkle", if (fresh) Hud.MANE else Hud.PAPER_3, 14f), ImageSpan.ALIGN_BASELINE), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        if (m != null) {
            val start = s.length
            s.append(plain(m.groupValues[1]))
            s.setSpan(FaceSpan(ui.head), start, s.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            s.setSpan(ForegroundColorSpan(Hud.PAPER), start, s.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            s.append(" ").append(plain(m.groupValues[2]))
        } else s.append(plain(clean))
        return ui.text(s, 14f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.18f) }
    }

    /**
     * CHANGELOG.md, from the APK: [(version, [items])], newest first. In the app's language when
     * changelog/<lang>.md has that version (Spanish, the original, otherwise).
     */
    private fun changelog(): List<Pair<String, List<String>>> {
        val spanish = changelog("CHANGELOG.md")
        val lang = Lang.current(this)
        if (lang == "es") return spanish
        val mine = changelog("changelog/$lang.md").toMap()
        // (1.11.8) a language added later has only its newest notes: the older ones in English, not Spanish
        val english = if (lang == "en") emptyMap() else changelog("changelog/en.md").toMap()
        return spanish.map { (v, items) -> v to (mine[v]?.takeIf { it.isNotEmpty() } ?: english[v]?.takeIf { it.isNotEmpty() } ?: items) }
    }

    private fun changelog(file: String): List<Pair<String, List<String>>> = runCatching {
        val out = mutableListOf<Pair<String, MutableList<String>>>()
        assets.open(file).bufferedReader().useLines { lines ->
            for (raw in lines) {
                val line = raw.trimEnd()
                when {
                    line.startsWith("## ") -> out.add(line.removePrefix("## ").trim() to mutableListOf())
                    out.isEmpty() -> Unit
                    line.startsWith("- ") -> out.last().second.add(line.removePrefix("- "))
                    line.isNotBlank() && out.last().second.isNotEmpty() -> {
                        val items = out.last().second
                        items[items.size - 1] = items.last() + " " + line.trim()
                    }
                }
            }
        }
        out.map { it.first to it.second.toList() }
    }.getOrDefault(emptyList())

    // ---------- Commands: what she can do, so you know what to ask ----------

    // (1.12.0, Emma: "unifica el menú de comunidad y de comandos de voz, siento muy cargado el menú de píldora"):
    // her voice commands live in the Comunidad tab now, under the community card (the «?» of her chat jumps there)
    private var cmdsTop: View? = null
    private fun cmdsInto(box: LinearLayout) = box.run {
        // (1.13.0) not in the bar anymore: a way back to Novedades, where its button is
        // (1.17) a thumb-sized target (48 dp tall), the title big and quiet under it
        addView(ui.text("‹ " + getString(R.string.tab_news).uppercase(), 13f, Hud.YELLOW, ui.mono).apply {
            letterSpacing = 0.1f
            gravity = Gravity.CENTER_VERTICAL
            minHeight = ui.dpi(48)
            isClickable = true
            setPadding(0, 0, ui.dpi(24), 0)
            setOnClickListener { show(TAB_NEWS) }
            ui.pressRow(this)
        })
        addView(ui.text(getString(R.string.tab_cmds), 26f, Hud.PAPER, ui.head).also { cmdsTop = it }, ui.block(2))
        addView(ui.text(getString(R.string.cmds_intro), 14f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
        // (1.11.0) her ears and her voice are one tap away: Ajustes › Ajustes de voz
        addView(entry("mic", Hud.MANE, R.string.settings_voice_screen, R.string.cmds_voice_how) { openSub(voice) }.also { ui.pressRow(it) }, ui.block(16))
        // (1.17) the examples are tappable: one tap writes it in her chat, ready to send
        addView(ui.text(getString(R.string.cmds_try), 12f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.04f }, ui.block(18))
        var card: LinearLayout? = null
        var n = 0
        val quote = Regex("[«“\"]([^»”\"]+)[»”\"]")
        val cmdItems = resources.getStringArray(R.array.cmds)
        var opened = false
        var groupColor = Hud.YELLOW
        for ((at, item) in cmdItems.withIndex()) {
            if (item.startsWith("#")) {
                // (1.12.0, Emma: "que sean colapsables…") a tap on its title opens it
                // (1.17) one calm frame for all of them (the colors made it loud), the first one open, the arrow turns
                n++
                // the first group that has examples opens (a group of only a note stays closed)
                val first = !opened && cmdItems.getOrNull(at + 1)?.let { quote.find(it) != null && (it.startsWith("«") || it.startsWith("“")) } == true
                if (first) opened = true
                val shell = ui.card(Hud.LINE_STRONG)
                val body = ui.col().apply { visibility = if (first) View.VISIBLE else View.GONE }
                // (1.17 audit, Emma: «en todos lados debe haber colores, como en Ajustes») one icon and one colour per group
                val gIcon = listOf("mic", "moon", "music", "home", "phone", "globe", "heart", "eye").getOrElse(n - 1) { "spark" }
                val gColor = listOf(Hud.MANE, Hud.CYAN, Hud.GREEN, Hud.YELLOW, Hud.CYAN, Hud.GREEN, Hud.RED, Hud.GREEN).getOrElse(n - 1) { Hud.CYAN }
                groupColor = gColor
                val arrow = ui.text("›", 22f, gColor, ui.head).apply { rotation = if (first) 90f else 0f }
                val count = ui.text("", 12f, Hud.PAPER_3, ui.mono).apply { setPadding(0, 0, ui.dpi(12), 0) }
                body.tag = Fold { body.visibility = View.VISIBLE; arrow.rotation = 90f }
                shell.addView(ui.row().apply {
                    gravity = Gravity.CENTER_VERTICAL
                    minimumHeight = ui.dpi(48)
                    addView(View(this@MainActivity).apply { background = Ui.Icon(gIcon, gColor) }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply { rightMargin = ui.dpi(12) })
                    addView(ui.text(item.removePrefix("#"), 16f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                    addView(count)
                    addView(arrow)
                    isClickable = true
                    setOnClickListener {
                        val open = body.visibility != View.VISIBLE
                        if (open) {
                            body.visibility = View.VISIBLE
                            if (ui.motionLevel > 0) { body.alpha = 0f; body.animate().alpha(1f).setDuration(180).start() }
                        } else body.visibility = View.GONE
                        if (ui.motionLevel > 0) arrow.animate().rotation(if (open) 90f else 0f).setDuration(160).start()
                        else arrow.rotation = if (open) 90f else 0f
                    }
                    ui.pressRow(this)
                })
                shell.addView(body, ui.block(4))
                card = body
                shell.tag = count
                addView(shell, ui.block(10))
            } else {
                val m = quote.find(item)
                val quoted = m != null && (item.startsWith("«") || item.startsWith("“"))
                val holder = card ?: continue
                val count = (holder.parent as? View)?.tag as? TextView
                if (quoted) count?.let { it.text = ((it.text.toString().toIntOrNull() ?: 0) + 1).toString() }
                if (quoted) {
                    val phrase = m!!.groupValues[1].replace(Regex("^(?i)capri[,:]?\\s+"), "").trim()
                    holder.addView(ui.row().apply {
                        minimumHeight = ui.dpi(46)
                        isClickable = true
                        addView(ui.text("›", 16f, groupColor, ui.mono).apply { setPadding(0, 0, ui.dpi(10), 0) })
                        addView(ui.text(item, 15f, Hud.PAPER, ui.head).apply { setLineSpacing(0f, 1.15f) }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                        setPadding(0, ui.dpi(6), 0, ui.dpi(6))
                        setOnClickListener { show(TAB_CHAT); chat.prefill(phrase) }
                        ui.pressRow(this)
                    }, ui.block(2))
                } else {
                    holder.addView(ui.text(item, 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.18f) }, ui.block(8))
                }
            }
        }
    }

    // ---------- You (1.9.0): what she calls you, your birthday, what she remembers, how she looks after you ----------

    // (1.12.0, Emma: "ajustemos en pantallas los ajustes… y así aplicar esa misma lógica para todos los ajustes")
    // Ajustes personales: your name here, and each of the rest on its own screen
    private val personalKids = ArrayList<View>()
    private var funcsCare: LinearLayout.() -> Unit = {} // (built with Ajustes personales, shown in Funciones)
    private fun youPage(): View {
        fun kid(build: LinearLayout.() -> Unit) = page {
            addView(ui.text("‹ " + getString(R.string.settings_personal).uppercase(), 13f, Hud.YELLOW, ui.mono).apply {
                letterSpacing = 0.1f
                isClickable = true
                setPadding(0, ui.dpi(4), ui.dpi(16), ui.dpi(14))
                setOnClickListener { closeSub() }
            })
            build()
        }.also { personalKids += it }
        val account = kid { addView(accountCard(), ui.block(4)); addView(vaultCard(), ui.block(12)); addView(privateCard(), ui.block(12)); addView(lockCard(), ui.block(12)) }
        val memoryPage = kid {
        // what she remembers about you from her chats (memory.js): on or off, and each thing, to forget
        addView(ui.card(Hud.MANE).apply {
            addView(ui.label(getString(R.string.settings_memory)))
            addView(ui.text(getString(R.string.settings_memory_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("longMemory", true) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "longMemory", it) }, ui.block(8))
            memoryBox = ui.col()
            addView(memoryBox, ui.block(12))
        }, ui.block(16))

        }
        val neuroPage = kid {
        // (1.11.0) her neurodanzas: braindances she records for you after a lot of affection (Neuro.kt)
        addView(ui.card(Hud.MANE, Hud.CYAN).apply {
            addView(ui.label(getString(R.string.neuro_title), Hud.MANE))
            addView(ui.text(getString(R.string.neuro_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val count = ui.text("", 14f, Hud.PAPER, ui.body)
            addView(count, ui.block(8))
            addView(ui.button(getString(R.string.neuro_open), Ui.Kind.LINE) { PageActivity.open(this@MainActivity, "neuro") }, ui.block(10))
            neuroDraw = {
                val all = Neuro.all(this@MainActivity).length()
                val fresh = Neuro.unseen(this@MainActivity)
                count.text = when {
                    all == 0 -> getString(R.string.neuro_none)
                    fresh > 0 -> resources.getQuantityString(R.plurals.neuro_new, fresh, fresh)
                    else -> resources.getQuantityString(R.plurals.neuro_count, all, all)
                }
            }
            neuroDraw()
        }, ui.block(16))
        }
        val birthday = kid { addView(birthdayCard(), ui.block(4)) }
        // (1.13.0, community suggestions) how she talks about you, her personality, a double tap, missing you
        val treat = kid {
            val store = Store(this@MainActivity)
            fun on(key: String, default: Boolean, title: Int, how: Int) {
                addView(ui.card(Hud.MANE).apply {
                    addView(ui.label(getString(title)))
                    addView(ui.text(getString(how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                    addView(choice(listOf(R.string.off to false, R.string.on to true),
                        { store.configFlag(key, default) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, key, it) }, ui.block(8))
                }, ui.block(12))
            }
            addView(ui.card(Hud.CYAN).apply {
                addView(ui.label(getString(R.string.pron_title)))
                addView(ui.text(getString(R.string.pron_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                addView(choiceText(listOf(getString(R.string.pron_auto) to "auto", getString(R.string.pron_she) to "she", getString(R.string.pron_he) to "he",
                    getString(R.string.pron_they) to "they", getString(R.string.pron_none) to "none"),
                    { store.configString("userPronouns") ?: "auto" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "userPronouns", it) }, ui.block(8))
            }, ui.block(12))
            on("petDouble", true, R.string.pet_title, R.string.pet_how)
            on("lore", true, R.string.lore_title, R.string.lore_how)
            // (Emma: "que deje de abrir su app a cada rato") on: she only brings the app up when you open it or ask for it
            on("quietApp", true, R.string.noopen_title, R.string.noopen_how)
        }
        foldAll(treat) // (1.17) its cards folded like the rest
        funcsCare = {
        // she looks after you: the battery (charged, low), the battery saver and a break now and then (phone-care.js)
        // (1.13.0) three cards, each folded
        val store = Store(this@MainActivity)
        addView(foldCalm(ui.card(Hud.YELLOW).apply {
            addView(ui.label(getString(R.string.settings_care)))
            addView(ui.text(getString(R.string.settings_battery_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.text(getString(R.string.settings_battery), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { store.configFlag("batteryAlerts", true) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "batteryAlerts", it) }, ui.block(6))
            addView(ui.text(getString(R.string.settings_battery_full), 13f, Hud.PAPER_2, ui.mono), ui.block(10))
            addView(choiceText(listOf(80, 85, 90, 95, 100).map { "$it%" to it.toDouble() },
                { store.configNumber("batteryFull", 100.0) }, { a, b -> Math.abs(a - b) < 0.5 }) { CapriSettings.set(this@MainActivity, "batteryFull", it) }, ui.block(6))
            addView(ui.text(getString(R.string.settings_battery_low), 13f, Hud.PAPER_2, ui.mono), ui.block(10))
            addView(choiceText(listOf(5, 10, 15, 20, 30).map { "$it%" to it.toDouble() },
                { store.configNumber("batteryLow", 15.0) }, { a, b -> Math.abs(a - b) < 0.5 }) { CapriSettings.set(this@MainActivity, "batteryLow", it) }, ui.block(6))
        }, Hud.GREEN, icon = "heart"), ui.block(8))
        // (1.10.0) battery saver: below your %, what costs the most battery rests (saver.js)
        addView(foldCalm(ui.card(Hud.YELLOW).apply {
            addView(ui.label(getString(R.string.settings_saver)))
            addView(ui.text(getString(R.string.settings_saver_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(choiceText(listOf(getString(R.string.off) to 0.0, "15%" to 15.0, "20%" to 20.0, "30%" to 30.0),
                { if (!store.configFlag("saver", false)) 0.0 else store.configNumber("saverAt", 20.0) }, { a, b -> Math.abs(a - b) < 0.5 }) {
                CapriSettings.set(this@MainActivity, "saver", it > 0)
                if (it > 0) CapriSettings.set(this@MainActivity, "saverAt", it.toInt())
            }, ui.block(6))
        }, Hud.CYAN, icon = "phone"), ui.block(8))
        addView(foldCalm(ui.card(Hud.YELLOW).apply {
            addView(ui.label(getString(R.string.settings_breaks)))
            addView(ui.text(getString(R.string.settings_breaks_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(choiceText(listOf(getString(R.string.off) to 0.0, "1 h" to 1.0, "2 h" to 2.0, "3 h" to 3.0),
                { if (!store.configFlag("breaks", true)) 0.0 else store.configNumber("breakHours", 2.0) }, { a, b -> Math.abs(a - b) < 0.1 }) {
                CapriSettings.set(this@MainActivity, "breaks", it > 0)
                if (it > 0) CapriSettings.set(this@MainActivity, "breakHours", it)
            }, ui.block(6))
        }, Hud.MANE, icon = "bell"), ui.block(8))
        }
        return page {
            addView(backRow())
            addView(ui.label(getString(R.string.settings_personal)))
            addView(ui.text(getString(R.string.you_intro), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(avatarPicker(), ui.block(14))
        // what she calls you
        addView(ui.card(Hud.YELLOW).apply {
            addView(ui.label(getString(R.string.settings_name)))
            nameField = ui.field(getString(R.string.ob_name_hint)).apply {
                setText(CapriSettings.name(this@MainActivity))
                filters = arrayOf(android.text.InputFilter.LengthFilter(24))
                setOnEditorActionListener { _, _, _ -> saveName(); true }
            }
            addView(nameField, ui.block(6))
            addView(ui.button(getString(R.string.settings_save), Ui.Kind.GREEN) { saveName() }, ui.block(12))
        }, ui.block(16))

            addView(entry("spark", Hud.CYAN, R.string.room_title, R.string.p_room_how) { PageActivity.open(this@MainActivity, "room") }, ui.block(10)) // (1.18.0) her room: decoration, weather and what the days together open
            addView(ui.label(getString(R.string.you_g_self)), ui.block(6))
            addView(entry("person", Hud.CYAN, R.string.account_title, R.string.p_account_how) { openSub(account) }, ui.block(10))
            addView(entry("eye", Hud.MANE, R.string.settings_memory, R.string.p_memory_how) { openSub(memoryPage) }, ui.block(10))
            addView(entry("chat", Hud.GREEN, R.string.you_chatlog_title, R.string.p_chatlog_how) { PageActivity.open(this@MainActivity, "chatlog") }, ui.block(10))
            addView(ui.label(getString(R.string.you_g_day)), ui.block(6))
            addView(entry("spark", Hud.CYAN, R.string.calendar_title, R.string.p_calendar_how) { PageActivity.open(this@MainActivity, "calendar") }, ui.block(10)) // (1.17.0) Mi agenda: tus eventos y tu calendario por día
            addView(entry("chat", Hud.CYAN, R.string.lists_title, R.string.p_lists_how) { PageActivity.open(this@MainActivity, "lists") }, ui.block(10)) // (1.17.0) your voice lists
            addView(entry("chat", Hud.CYAN, R.string.widgets_title, R.string.p_widgets_how) { PageActivity.open(this@MainActivity, "widgets") }, ui.block(10)) // (1.18) Mis widgets: the ones you described to Capri
            addView(entry("chat", Hud.GREEN, R.string.meetings_title, R.string.p_meetings_how) { PageActivity.open(this@MainActivity, "meetings") }, ui.block(10)) // (1.18) your class and meeting notes (meetings.html)
            addView(entry("spark", Hud.YELLOW, R.string.cook_title, R.string.p_cook_how) { PageActivity.open(this@MainActivity, "cook") }, ui.block(10)) // (1.18) cook together, «¿qué cocino?» (cook.html)
            addView(entry("spark", Hud.CYAN, R.string.school_title, R.string.p_school_how) { PageActivity.open(this@MainActivity, "school") }, ui.block(10)) // (1.18) Escuela: tarjetas, ensayos, entrevista y proyectos (school.html)
            addView(entry("spark", Hud.YELLOW, R.string.bills_title, R.string.p_bills_how) { PageActivity.open(this@MainActivity, "bills") }, ui.block(10)) // (1.17.0) fixed payments and budgets
            addView(entry("spark", Hud.GREEN, R.string.money_care_title, R.string.p_money_care_how) { PageActivity.open(this@MainActivity, "care") }, ui.block(10)) // (1.18) savings goals, warranties and subscriptions (care.html)
            addView(entry("spark", Hud.RED, R.string.meds_title, R.string.p_meds_how) { PageActivity.open(this@MainActivity, "meds") }, ui.block(10)) // (1.18) medicines: schedules, pills left
            addView(entry("spark", Hud.CYAN, R.string.leave_title, R.string.p_leave_how) { PageActivity.open(this@MainActivity, "leave") }, ui.block(10)) // (1.18) when to leave for your appointment
            addView(entry("spark", Hud.GREEN, R.string.breaks_title, R.string.p_breaks_how) { PageActivity.open(this@MainActivity, "breaks") }, ui.block(10)) // (1.18) active breaks
            addView(entry("spark", Hud.GREEN, R.string.habits_title, R.string.p_habits_how) { PageActivity.open(this@MainActivity, "habits") }, ui.block(10)) // (1.17.0) habits with streaks
            addView(entry("spark", Hud.RED, R.string.moments_title, R.string.p_moments_how) { PageActivity.open(this@MainActivity, "moments") }, ui.block(10)) // (1.18.0) special dates and the album of memories
            addView(entry("chat", Hud.CYAN, R.string.journal_title, R.string.p_journal_how) { PageActivity.open(this@MainActivity, "journal") }, ui.block(10)) // (1.18) voice diary
            addView(entry("spark", Hud.YELLOW, R.string.mood_title, R.string.p_mood_how) { PageActivity.open(this@MainActivity, "mood") }, ui.block(10)) // (1.18) your mood
            addView(entry("spark", Hud.GREEN, R.string.breathe_title, R.string.p_breathe_how) { PageActivity.open(this@MainActivity, "breathe") }, ui.block(10)) // (1.18) breathing together
            addView(entry("eye", Hud.RED, R.string.stories_title, R.string.p_stories_how) { PageActivity.open(this@MainActivity, "stories") }, ui.block(10)) // (1.18) bedtime stories
            addView(entry("spark", Hud.CYAN, R.string.friends_title, R.string.p_friends_how) { PageActivity.open(this@MainActivity, "friends") }, ui.block(10)) // (1.18) visits and challenges with friends, by code (no server)
            addView(entry("spark", Hud.GREEN, R.string.routines_title, R.string.p_routines_how) { PageActivity.open(this@MainActivity, "routines") }, ui.block(10)) // (1.17.0) your own routines by name
            addView(entry("spark", Hud.GREEN, R.string.automations_title, R.string.p_automations_how) { PageActivity.open(this@MainActivity, "automations") }, ui.block(10)) // (1.18.0) «cuando X, haz Y»
            addView(ui.label(getString(R.string.you_g_things)), ui.block(6))
            addView(entry("eye", Hud.CYAN, R.string.places_title, R.string.p_places_how) { PageActivity.open(this@MainActivity, "places") }, ui.block(10)) // (1.17.0) where you left things
            addView(entry("spark", Hud.MANE, R.string.neuro_title, R.string.p_neuro_how) { openSub(neuroPage) }, ui.block(10))
            addView(ui.label(getString(R.string.you_g_you)), ui.block(6))
            addView(entry("spark", Hud.RED, R.string.you_birthday, R.string.p_birthday_how) { openSub(birthday) }, ui.block(10))
            addView(entry("person", Hud.CYAN, R.string.treat_title, R.string.p_treat_how) { openSub(treat) }, ui.block(10))
        }
    }

    // your birthday: a date (no year: only the day matters to her), or none

    // ---------- Escáner de seguridad (1.13.0, Scanner.kt) ----------

    private fun reasonText(code: String, item: Scanner.Item): String {
        return getString(when (code) {
        "sideload" -> R.string.scan_r_sideload
        "sms" -> R.string.scan_r_sms
        "overlay" -> R.string.scan_r_overlay
        "installs" -> R.string.scan_r_installs
        "allfiles" -> R.string.scan_r_allfiles
        "calls" -> R.string.scan_r_calls
        "access" -> R.string.scan_r_access
        "notifs" -> R.string.scan_r_notifs
        "admin" -> R.string.scan_r_admin
        "vt_bad" -> return getString(R.string.scan_r_vt_bad, item.vtBad, item.vtTotal)
        "vt_few" -> return getString(R.string.scan_r_vt_few, item.vtBad, item.vtTotal)
        "vt_clean" -> R.string.scan_r_vt_clean
        "vt_unknown" -> R.string.scan_r_vt_unknown
        "vt_badkey" -> R.string.scan_r_vt_badkey
        "vt_quota" -> R.string.scan_r_vt_quota
        "type_runs" -> R.string.scan_r_type_runs
        "type_disguised" -> R.string.scan_r_type_disguised
        else -> R.string.scan_r_vt_error
        })
    }

    private fun levelText(level: Int) = getString(when (level) { Scanner.BAD -> R.string.scan_lvl_bad; Scanner.LOOK -> R.string.scan_lvl_look; else -> R.string.scan_lvl_ok })

    private fun scanCard(): LinearLayout = ui.card(Hud.GREEN).apply {
        addView(ui.label(getString(R.string.scan_title)))
        addView(ui.text(getString(R.string.scan_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val state = ui.text("", 12f, Hud.PAPER_2, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        val buttons = ui.col()
        fun draw() {
            state.text = getString(if (Scanner.hasKey(this@MainActivity)) R.string.scan_vt_on else R.string.scan_vt_off)
            buttons.removeAllViews()
            buttons.addView(ui.button(getString(R.string.scan_apps), Ui.Kind.GREEN) { scanApps(state) { draw() } }, ui.block(4))
            buttons.addView(ui.button(getString(R.string.scan_file) + " ›", Ui.Kind.LINE) { pickFile(PICK_SCAN) }, ui.block(8))
            if (Scanner.hasKey(this@MainActivity)) {
                buttons.addView(ui.button(getString(R.string.scan_key_forget), Ui.Kind.LINE) { Scanner.forgetKey(this@MainActivity); draw() }, ui.block(8))
            } else {
                buttons.addView(ui.button(getString(R.string.scan_key) + " ›", Ui.Kind.LINE) { scanKeyDialog { draw() } }, ui.block(8))
                buttons.addView(ui.text(getString(R.string.scan_key_how), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
                buttons.addView(ui.button(getString(R.string.scan_get_key) + " ↗", Ui.Kind.LINE) { openLink("https://www.virustotal.com/gui/my-apikey") }, ui.block(8))
            }
        }
        addView(state, ui.block(8))
        addView(buttons, ui.block(4))
        draw()
    }

    private fun scanKeyDialog(done: () -> Unit) {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        val key = ui.field(getString(R.string.scan_key_hint), secret = true)
        box.addView(ui.withPaste(key), ui.block(4))
        android.app.AlertDialog.Builder(this).setTitle(R.string.scan_key).setView(box)
            .setPositiveButton(android.R.string.ok) { _, _ ->
                val ok = runCatching { Scanner.setKey(this, key.text.toString()) }.getOrDefault(false)
                Toast.makeText(this, if (ok) R.string.scan_key_ok else R.string.scan_key_bad, Toast.LENGTH_LONG).show()
                done()
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    private var scanning = false

    private fun scanApps(state: TextView, done: () -> Unit) {
        if (scanning) { Scanner.cancelled = true; return }
        scanning = true
        Threads.make {
            val report = runCatching { Scanner.scanApps(this) { i, n, name ->
                runOnUiThread { if (name.isNotEmpty()) state.text = getString(R.string.scan_progress, name, i + 1, n) }
            } }
            runOnUiThread {
                scanning = false
                done()
                if (isFinishing) return@runOnUiThread
                val r = report.getOrNull() ?: return@runOnUiThread Toast.makeText(this, R.string.scan_failed, Toast.LENGTH_LONG).show()
                val msg = StringBuilder()
                msg.append(getString(if (r.items.isEmpty()) R.string.scan_done_clean else R.string.scan_done, r.checked, r.items.size)).append("\n")
                when (r.stopped) {
                    "quota" -> msg.append("\n").append(getString(R.string.scan_stop_quota)).append("\n")
                    "badkey" -> msg.append("\n").append(getString(R.string.scan_stop_badkey)).append("\n")
                    "cancelled" -> msg.append("\n").append(getString(R.string.scan_cancelled)).append("\n")
                }
                r.items.forEach { it2 ->
                    msg.append("\n").append(levelText(it2.level)).append(" · ").append(it2.name).append("\n")
                    it2.reasons.forEach { c -> msg.append("  · ").append(reasonText(c, it2)).append("\n") }
                }
                msg.append("\n").append(getString(R.string.scan_note))
                val dlg = android.app.AlertDialog.Builder(this).setTitle(R.string.scan_title).setMessage(msg.toString())
                    .setPositiveButton(android.R.string.ok, null)
                r.items.firstOrNull()?.pkg?.let { pkg ->
                    dlg.setNeutralButton(getString(R.string.scan_open_app, r.items.first().name)) { _, _ ->
                        runCatching { startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$pkg"))) }
                    }
                }
                dlg.show()
            }
        }.start()
        state.text = getString(R.string.scan_progress, "…", 0, 0)
    }

    private fun scanPicked(uri: Uri) {
        Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
        Threads.make {
            val r = runCatching { Scanner.scanFile(this, uri) }
            runOnUiThread {
                if (isFinishing) return@runOnUiThread
                val item = r.getOrNull() ?: return@runOnUiThread Toast.makeText(this, R.string.scan_failed, Toast.LENGTH_LONG).show()
                val msg = StringBuilder(levelText(item.level)).append(" · ").append(item.name).append("\n\nSHA-256:\n").append(item.sha).append("\n")
                item.reasons.forEach { c -> msg.append("\n· ").append(reasonText(c, item)) }
                msg.append("\n\n").append(getString(R.string.scan_note))
                android.app.AlertDialog.Builder(this).setTitle(R.string.scan_title).setMessage(msg.toString())
                    .setPositiveButton(android.R.string.ok, null).show()
            }
        }.start()
    }

    // ---------- Modo sueño (1.11.0) ----------

    private var sleepAlarm = -1 // minutes after midnight for her alarm; -1 none
    private fun sleepCard() = ui.card(Hud.CYAN, Hud.MANE).apply {
        val prefs = getSharedPreferences("sleep", MODE_PRIVATE)
        sleepAlarm = prefs.getInt("lastAlarm", 7 * 60)
        addView(ui.label(getString(R.string.sleep_title), Hud.CYAN))
        addView(ui.text(getString(R.string.sleep_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        val state = ui.text("", 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.15f) }
        addView(state, ui.block(10))
        val alarmBtn = ui.button("", Ui.Kind.LINE) {}
        val goBtn = ui.button(getString(R.string.sleep_go), Ui.Kind.MAIN) {}
        val exactBtn = ui.button(getString(R.string.sleep_exact_btn) + " ›", Ui.Kind.LINE) { Sleep.askExact(this@MainActivity) }
        addView(alarmBtn, ui.block(10))
        addView(goBtn, ui.block(10))
        addView(exactBtn, ui.block(8))
        val time = { m: Int ->
            val cal = java.util.Calendar.getInstance().apply { set(java.util.Calendar.HOUR_OF_DAY, m / 60); set(java.util.Calendar.MINUTE, m % 60) }
            android.text.format.DateFormat.getTimeFormat(this@MainActivity).format(cal.time)
        }
        fun draw() {
            val on = Sleep.on(this@MainActivity)
            alarmBtn.visibility = if (on) View.GONE else View.VISIBLE
            exactBtn.visibility = if (!on && sleepAlarm >= 0 && !Sleep.exact(this@MainActivity)) View.VISIBLE else View.GONE
            alarmBtn.text = (if (sleepAlarm >= 0) getString(R.string.sleep_alarm_at, time(sleepAlarm)) else getString(R.string.sleep_alarm_none)).uppercase()
            goBtn.text = getString(if (on) R.string.sleep_woke else R.string.sleep_go).uppercase()
            val nights = Sleep.nights(this@MainActivity)
            state.text = when {
                on -> getString(R.string.sleep_now, android.text.format.DateFormat.getTimeFormat(this@MainActivity).format(java.util.Date(Sleep.startedAt(this@MainActivity))), Sleep.wakes(this@MainActivity).length())
                nights.length() > 0 -> getString(R.string.sleep_last) + "\n" + Sleep.describe(this@MainActivity, nights.getJSONObject(nights.length() - 1))
                else -> ""
            }
            state.visibility = if (state.text.isEmpty()) View.GONE else View.VISIBLE
        }
        alarmBtn.setOnClickListener {
            // a time, or none (Cancel on the clock = no alarm)
            val start = if (sleepAlarm >= 0) sleepAlarm else 7 * 60
            android.app.TimePickerDialog(this@MainActivity, { _, h, m ->
                sleepAlarm = h * 60 + m
                prefs.edit().putInt("lastAlarm", sleepAlarm).apply()
                draw()
            }, start / 60, start % 60, android.text.format.DateFormat.is24HourFormat(this@MainActivity)).apply {
                setButton(android.content.DialogInterface.BUTTON_NEUTRAL, getString(R.string.sleep_alarm_none)) { _, _ ->
                    sleepAlarm = -1
                    prefs.edit().putInt("lastAlarm", -1).apply()
                    draw()
                }
            }.show()
        }
        goBtn.setOnClickListener {
            if (Sleep.on(this@MainActivity)) {
                val night = Sleep.stop(this@MainActivity)
                if (night != null) Toast.makeText(this@MainActivity, Sleep.describe(this@MainActivity, night), Toast.LENGTH_LONG).show()
            } else {
                val at = if (sleepAlarm < 0) 0L else java.util.Calendar.getInstance().run {
                    set(java.util.Calendar.HOUR_OF_DAY, sleepAlarm / 60); set(java.util.Calendar.MINUTE, sleepAlarm % 60)
                    set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
                    if (timeInMillis <= System.currentTimeMillis() + 60_000) add(java.util.Calendar.DAY_OF_YEAR, 1)
                    timeInMillis
                }
                // she sleeps on your screen: on, if she wasn't
                if (!CapriService.running && Settings.canDrawOverlays(this@MainActivity)) CapriService.start(this@MainActivity)
                Sleep.start(this@MainActivity, at)
            }
            draw()
        }
        sleepDraw = { draw() }
        draw()
    }
    private var sleepDraw: () -> Unit = {}

    // ---------- Modo Zen (Zen.kt): her count of your unlocks, and of the apps you chose to leave alone ----------

    private var zenDraw: () -> Unit = {}
    private fun startZen(minutes: Int) {
        if (!CapriService.running && Settings.canDrawOverlays(this)) CapriService.start(this)
        Zen.start(this, minutes)
        zenDraw()
    }

    private fun zenCard() = ui.card(Hud.GREEN, Hud.MANE).apply {
        addView(ui.label(getString(R.string.zen_title), Hud.GREEN))
        addView(ui.text(getString(R.string.zen_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        val state = ui.text("", 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.15f) }
        addView(state, ui.block(10))
        val startBtns = ArrayList<View>()
        for ((minutes, label) in listOf(30 to R.string.zen_dur_30, 60 to R.string.zen_dur_60, 120 to R.string.zen_dur_120, 0 to R.string.zen_dur_none)) {
            val b = ui.button(getString(label), Ui.Kind.LINE) { startZen(minutes) }
            startBtns.add(b)
            addView(b, ui.block(8))
        }
        val offBtn = ui.button(getString(R.string.zen_off), Ui.Kind.MAIN) {
            Zen.stop(this@MainActivity)
            zenDraw()
        }
        addView(offBtn, ui.block(10))
        val appsBtn = ui.button("", Ui.Kind.LINE) { Zen.pickApps(this@MainActivity) }
        addView(appsBtn, ui.block(12))
        // the apps you chose need Android's "Acceso de uso" to be noticed; until then only the unlocks count
        val permNote = ui.text(getString(R.string.zen_perm_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
        addView(permNote, ui.block(12))
        val permBtn = ui.button(getString(R.string.zen_perm), Ui.Kind.LINE) { Vendor.usageAccess(this@MainActivity) }
        addView(permBtn, ui.block(8))
        val history = ui.text("", 13f, Hud.PAPER_2, ui.mono).apply { setLineSpacing(0f, 1.2f) }
        addView(history, ui.block(12))
        fun draw() {
            val on = Zen.on(this@MainActivity)
            startBtns.forEach { it.visibility = if (on) View.GONE else View.VISIBLE }
            offBtn.visibility = if (on) View.VISIBLE else View.GONE
            val picked = Zen.apps(this@MainActivity).size
            appsBtn.text = getString(R.string.zen_apps, picked).uppercase()
            val watching = picked > 0 && !GameWatch.allowed(this@MainActivity)
            permNote.visibility = if (watching) View.VISIBLE else View.GONE
            permBtn.visibility = if (watching) View.VISIBLE else View.GONE
            val until = Zen.until(this@MainActivity)
            state.text = when {
                on && until > 0 -> getString(R.string.zen_now_until, android.text.format.DateFormat.getTimeFormat(this@MainActivity).format(java.util.Date(until)))
                on -> getString(R.string.zen_now)
                else -> getString(R.string.zen_off_now)
            }
            state.setTextColor(if (on) Hud.GREEN else Hud.PAPER_2)
            val s = Zen.summary(this@MainActivity)
            history.text = getString(R.string.zen_history, s.optInt("unlocks"), s.optInt("opens"), s.optInt("sessions")) + "\n" +
                getString(R.string.zen_streak, s.optInt("streak"))
        }
        zenDraw = { draw() }
        draw()
    }

    // ---------- (lote 2) Tu semana con Capri (Weekly.kt): the last 7 days, and her Sunday note ----------

    private fun weeklyCard() = ui.card(Hud.YELLOW, Hud.MANE).apply {
        addView(ui.label(getString(R.string.weekly_title), Hud.YELLOW))
        addView(ui.text(getString(R.string.weekly_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        val lines = ui.col()
        addView(lines, ui.block(10))
        addView(ui.text(getString(R.string.weekly_bars_title), 12f, Hud.PAPER_3, ui.mono), ui.block(12))
        val bars = Weekly.Bars(this@MainActivity)
        addView(bars, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, ui.dpi(104)).apply { topMargin = ui.dpi(4) })
        addView(ui.text(getString(R.string.weekly_streaks_title), 14f, Hud.PAPER, ui.head), ui.block(14))
        val streaks = ui.col()
        addView(streaks, ui.block(4))
        // (1.17) the week as a picture to share: numbers, her mood and her skin only (WeekCard.kt)
        val preview = ImageView(this@MainActivity).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.FIT_CENTER }
        addView(preview, LinearLayout.LayoutParams(ui.dpi(180), ui.dpi(320)).apply { topMargin = ui.dpi(16); gravity = android.view.Gravity.CENTER_HORIZONTAL })
        addView(ui.text(getString(R.string.weekcard_priv), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        addView(ui.button(getString(R.string.weekcard_share), Ui.Kind.GREEN) {
            weekWork({ WeekCard.share(this@MainActivity) }) { ok -> if (!ok) say(R.string.weekcard_fail) }
        }, ui.block(8))
        addView(ui.button(getString(R.string.weekcard_save), Ui.Kind.LINE) {
            weekWork({ WeekCard.save(this@MainActivity) }) { ok -> say(if (ok) R.string.weekcard_saved else R.string.weekcard_fail) }
        }, ui.block(8))
        addView(ui.text(getString(R.string.weekly_remind), 14f, Hud.PAPER, ui.head), ui.block(18))
        addView(choice(listOf(R.string.off to false, R.string.on to true), { Weekly.on(this@MainActivity) }, { a, b -> a == b }) { on ->
            Weekly.setRemind(this@MainActivity, on)
        }, ui.block(6))
        fun line(t: String, color: Int = Hud.PAPER) {
            lines.addView(ui.text(t, 14f, color, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        }
        fun draw() {
            val c = this@MainActivity
            val s = Weekly.compute(c)
            lines.removeAllViews()
            val avg = s.avgH
            if (avg == null) line(getString(R.string.weekly_sleep_none), Hud.PAPER_2)
            else {
                line(getString(R.string.weekly_sleep_avg, Weekly.decimal(c, avg)))
                line(getString(R.string.weekly_sleep_best, Weekly.decimal(c, s.bestNight?.second ?: 0.0), Weekly.decimal(c, s.worstNight?.second ?: 0.0)))
            }
            line(getString(R.string.weekly_zen_line, s.unlocks, Weekly.decimal(c, s.unlocksAvg), s.clean, s.sessions))
            line(getString(R.string.weekly_focus_line, s.minutes, s.done, s.activeDays))
            for ((k, min) in s.byKind.entries.sortedByDescending { it.value }) line(getString(R.string.weekly_kind_min, Agenda.kindName(c, k), min), Hud.PAPER_2)
            fun plural(n: Int) = resources.getQuantityString(R.plurals.weekly_days, n, n)
            streaks.removeAllViews()
            for ((name, now, best) in listOf(Triple(R.string.weekly_k_act, s.streakAct, s.best.activity),
                Triple(R.string.weekly_k_sleep, s.streakSleep, s.best.sleep), Triple(R.string.weekly_k_zen, s.zenStreak, s.best.zen))) {
                streaks.addView(ui.text(getString(R.string.weekly_streak_row, getString(name), plural(now), plural(best)), 14f, Hud.YELLOW, ui.body)
                    .apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            }
            bars.set(s.days.map { it.focusMin }, s.days.map { Weekly.dayLabel(c, it.key) })
            Threads.make {
                val small = runCatching { WeekCard.render(c, WeekCard.data(c)).let { b -> android.graphics.Bitmap.createScaledBitmap(b, 360, 640, true).also { b.recycle() } } }.getOrNull()
                runOnUiThread { if (!isFinishing && small != null) preview.setImageBitmap(small) }
            }.start()
        }
        draw()
    }

    // ---------- (1.18) Foto con Capri (PhotoCapri.kt) and her stickers for WhatsApp (StickerPack.kt) ----------

    private fun photoCapriCard() = ui.card(Hud.MANE).apply {
        addView(ui.label(getString(R.string.photo_title), Hud.MANE))
        addView(ui.text(getString(R.string.photo_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(ui.button(getString(R.string.photo_take), Ui.Kind.GREEN) { takeWithCapri() }, ui.block(10))
        addView(ui.button(getString(R.string.photo_pick), Ui.Kind.LINE) {
            runCatching {
                @Suppress("DEPRECATION")
                startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), PHOTO_PICK)
            }.onFailure { say(R.string.photo_fail) }
        }, ui.block(8))
        addView(ui.text(getString(R.string.photo_skin_note), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
    }

    /** The phone's own camera app takes the picture into our private provider: no camera permission is asked. */
    private fun takeWithCapri() {
        runCatching {
            val uri = ApkProvider.photo(this)
            java.io.File(java.io.File(cacheDir, "inbox"), "photo.jpg").delete()
            val shot = Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE)
                .putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            shot.clipData = android.content.ClipData.newRawUri("", uri)
            @Suppress("DEPRECATION")
            startActivityForResult(shot, PHOTO_SHOT)
        }.onFailure { say(R.string.photo_fail) }
    }

    /** The photo with her in it, to place (left, center, right; smaller, bigger; mirrored), then share or save. */
    private fun openPhotoEditor(uri: android.net.Uri) {
        Threads.make {
            val photo = PhotoCapri.load(this, uri)
            runOnUiThread {
                if (isFinishing) return@runOnUiThread
                if (photo == null) { say(R.string.photo_fail); return@runOnUiThread }
                var pos = 2
                var size = 2
                var flip = false
                val preview = ImageView(this).apply { adjustViewBounds = true; scaleType = ImageView.ScaleType.FIT_CENTER }
                val small = android.graphics.Bitmap.createScaledBitmap(photo, 720, maxOf(1, photo.height * 720 / photo.width), true)
                fun redraw() {
                    val b = PhotoCapri.compose(this, small, pos, size, flip)
                    preview.setImageBitmap(b)
                }
                val box = ui.col(16).apply { setBackgroundColor(Hud.INK) }
                box.addView(preview, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, ui.dpi(360)))
                fun pair(a: Int, aTap: () -> Unit, b: Int, bTap: () -> Unit, c: Int, cTap: () -> Unit) {
                    val r = ui.row()
                    for ((t, f) in listOf(a to aTap, b to bTap, c to cTap)) {
                        r.addView(ui.button(getString(t), Ui.Kind.LINE) { f(); redraw() }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = ui.dpi(6) })
                    }
                    box.addView(r, ui.block(10))
                }
                pair(R.string.photo_left, { pos = 0 }, R.string.photo_center, { pos = 1 }, R.string.photo_right, { pos = 2 })
                pair(R.string.photo_smaller, { size = maxOf(0, size - 1) }, R.string.photo_bigger, { size = minOf(PhotoLayout.SIZES - 1, size + 1) }, R.string.photo_flip, { flip = !flip })
                if (CapriArt.body(this).community) box.addView(ui.text(getString(R.string.photo_community_used), 12f, Hud.YELLOW, ui.body), ui.block(8))
                val dlg = android.app.AlertDialog.Builder(this).setView(ScrollView(this).apply { setBackgroundColor(Hud.INK); addView(box) }).create()
                fun full(then: (android.graphics.Bitmap) -> Boolean, done: (Boolean) -> Unit) = weekWork({
                    val b = PhotoCapri.compose(this, photo, pos, size, flip)
                    try { then(b) } finally { b.recycle() }
                }, done)
                box.addView(ui.button(getString(R.string.photo_share), Ui.Kind.GREEN) {
                    full({ Recap.share(this, "more", imageBytes(it, false), getString(R.string.photo_text)) }) { ok -> if (!ok) say(R.string.photo_fail) }
                }, ui.block(12))
                box.addView(ui.button(getString(R.string.photo_save), Ui.Kind.LINE) {
                    full({ Recap.saveImage(this, imageBytes(it, false), "capri-foto-" + System.currentTimeMillis() + ".png") }) { ok -> say(if (ok) R.string.photo_saved else R.string.photo_fail) }
                }, ui.block(8))
                redraw()
                dlg.show()
            }
        }.start()
    }

    private fun imageBytes(b: android.graphics.Bitmap, jpeg: Boolean): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        b.compress(if (jpeg) android.graphics.Bitmap.CompressFormat.JPEG else android.graphics.Bitmap.CompressFormat.PNG, if (jpeg) 92 else 100, out)
        return out.toByteArray()
    }

    private fun stickersCard() = ui.card(Hud.GREEN).apply {
        addView(ui.label(getString(R.string.sticker_title), Hud.GREEN))
        addView(ui.text(getString(R.string.sticker_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val preview = ui.row()
        addView(preview, ui.block(10))
        addView(ui.text(getString(R.string.photo_skin_note), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
        addView(ui.button(getString(R.string.sticker_add), Ui.Kind.GREEN) {
            weekWork({ StickerPack.build(this@MainActivity) }) { ok ->
                if (!ok) { say(R.string.sticker_fail); return@weekWork }
                val intent = Intent("com.whatsapp.intent.action.ENABLE_STICKER_PACK")
                    .putExtra("sticker_pack_id", StickerSpec.PACK_ID)
                    .putExtra("sticker_pack_authority", StickerProvider.authority(this@MainActivity))
                    .putExtra("sticker_pack_name", getString(R.string.sticker_pack_name))
                val sent = listOf("com.whatsapp", "com.whatsapp.w4b").any { pkg ->
                    runCatching {
                        @Suppress("DEPRECATION")
                        startActivityForResult(Intent(intent).setPackage(pkg), STICKERS_ADD)
                    }.isSuccess
                }
                if (!sent) say(R.string.sticker_no_wa)
            }
        }, ui.block(10))
        // a few of them, so you see what you're adding
        Threads.make {
            val c = this@MainActivity
            val shots = runCatching {
                val body = CapriArt.body(c).bitmap
                StickerSpec.ITEMS.take(4).map { StickerPack.render(c, body, it).let { b -> android.graphics.Bitmap.createScaledBitmap(b, 160, 160, true).also { b.recycle() } } }
            }.getOrNull()
            runOnUiThread {
                if (isFinishing || shots == null) return@runOnUiThread
                for (b in shots) preview.addView(ImageView(c).apply { setImageBitmap(b) }, LinearLayout.LayoutParams(0, ui.dpi(72), 1f))
            }
        }.start()
    }

    /** (1.17) the weekly picture's work (drawing, saving, sharing) off the main thread; [then] runs back on it with the result. */
    private fun weekWork(work: () -> Boolean, then: (Boolean) -> Unit) {
        Threads.make {
            val ok = runCatching(work).getOrDefault(false)
            runOnUiThread { if (!isFinishing) then(ok) }
        }.start()
    }

    /** The Sunday note's tap (or the card's own): Funciones, with «Tu semana» open. */
    private fun openWeekly() {
        show(TAB_FUNCS, animate = false)
        val card = spots["funcs:weekly"] as? LinearLayout ?: return
        (card.getChildAt(1)?.tag as? Fold)?.open?.invoke()
        (tabs[TAB_FUNCS].page as? ScrollView)?.post { (tabs[TAB_FUNCS].page as? ScrollView)?.smoothScrollTo(0, maxOf(0, card.top - ui.dpi(12))) }
    }

    // ---------- (1.12.0) your account (Account.kt) ----------

    private fun accountCard() = ui.card(Hud.CYAN).apply {
        addView(ui.label(getString(R.string.account_title), Hud.CYAN))
        addView(ui.text(getString(R.string.account_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val status = ui.text("", 14f, Hud.PAPER, ui.body)
        addView(status, ui.block(8))
        val google = ui.button(getString(R.string.account_google) + " ›", Ui.Kind.GREEN) {
            say(R.string.account_working)
            Account.withGoogle(this@MainActivity) { why -> if (why == null) afterSignIn() else if (why != 0) say(why) }
        }
        val mail = ui.button(getString(R.string.account_email), Ui.Kind.LINE) { emailDialog() }
        val save = ui.button(getString(R.string.account_save), Ui.Kind.GREEN) {
            say(R.string.account_working)
            inBackground({ Account.upload(this@MainActivity, force = true) }) { say(R.string.account_ok); accountDraw() }
        }
        val bring = ui.button(getString(R.string.account_bring), Ui.Kind.LINE) { offerCopy(askFirst = true) }
        // (1.16.2) the copy as a ZIP file you keep: with or without an account (the card is always shown)
        val zipOut = ui.button(getString(R.string.account_zip_export), Ui.Kind.LINE) { exportZip() }
        val zipIn = ui.button(getString(R.string.account_zip_import), Ui.Kind.LINE) { pickZip() }
        val out = ui.button(getString(R.string.account_out), Ui.Kind.LINE) {
            android.app.AlertDialog.Builder(this@MainActivity).setMessage(R.string.account_out_sure)
                .setPositiveButton(R.string.account_out) { _, _ -> Account.signOut(this@MainActivity); accountDraw() }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
        // (Google Play: the account can be deleted from the app, with everything saved in it)
        val erase = ui.button(getString(R.string.account_delete), Ui.Kind.LINE) {
            android.app.AlertDialog.Builder(this@MainActivity).setMessage(R.string.account_delete_sure)
                .setPositiveButton(R.string.account_delete) { _, _ ->
                    say(R.string.account_working)
                    inBackground({ Account.delete(this@MainActivity) }) { say(R.string.account_deleted); accountDraw() }
                }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
        // (1.17) the two or three things you do each time stay in view; the file copy, signing out and deleting fold under «Más»
        listOf(google, mail, save, bring).forEach { addView(it, ui.block(8)) }
        val more = ui.col().apply { visibility = View.GONE }
        listOf(zipOut, zipIn, out, erase).forEach { more.addView(it, ui.block(8)) }
        val moreHead = ui.row().apply {
            isClickable = true
            minimumHeight = ui.dpi(48)
            val arrow = ui.text("▸", 16f, Hud.YELLOW, ui.mono)
            addView(ui.text(getString(R.string.ui17_more), 14f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(arrow)
            setOnClickListener {
                glide(this@apply)
                val on = more.visibility != View.VISIBLE
                more.visibility = if (on) View.VISIBLE else View.GONE
                arrow.text = if (on) "▾" else "▸"
            }
            ui.pressRow(this)
        }
        addView(moreHead, ui.block(8))
        addView(more)
        accountDraw = {
            val inside = Account.signedIn(this@MainActivity)
            val at = Account.lastSaved(this@MainActivity)
            status.text = if (!inside) getString(R.string.account_none) else getString(R.string.account_as, Account.email(this@MainActivity).ifEmpty { "Google" }) + "\n" +
                (if (at > 0) getString(R.string.account_saved, android.text.format.DateUtils.getRelativeTimeSpanString(at)) else getString(R.string.account_never))
            google.visibility = if (inside) View.GONE else View.VISIBLE
            mail.visibility = google.visibility
            listOf(save, bring, out, erase).forEach { it.visibility = if (inside) View.VISIBLE else View.GONE }
        }
        accountDraw()
        choices.add { accountDraw() }
    }
    private var accountDraw: () -> Unit = {}

    // ---------- (1.17) your keys in your account, locked with a secret only you have (Vault.kt) ----------

    private fun vaultCard() = ui.card(Hud.YELLOW).apply {
        addView(ui.label(getString(R.string.vault_title), Hud.YELLOW))
        addView(ui.text(getString(R.string.vault_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val save = ui.button(getString(R.string.vault_save), Ui.Kind.GREEN) { vaultSave() }
        val bring = ui.button(getString(R.string.vault_bring), Ui.Kind.LINE) { vaultAsk(R.string.vault_bring) { secret -> vaultRun({ Vault.bring(this@MainActivity, secret) }) { n -> say(if (n > 0) getString(R.string.vault_ok_brought, n) else getString(R.string.vault_ok_none)) } } }
        val change = ui.button(getString(R.string.vault_change), Ui.Kind.LINE) { vaultChange() }
        val erase = ui.button(getString(R.string.vault_erase), Ui.Kind.LINE) {
            android.app.AlertDialog.Builder(this@MainActivity).setMessage(R.string.vault_erase_sure)
                .setPositiveButton(R.string.vault_erase) { _, _ -> vaultRun({ Vault.remove(this@MainActivity); 0 }) { say(getString(R.string.vault_ok_erased)) } }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
        listOf(save, bring, change, erase).forEach { addView(it, ui.block(8)) }
        val previous = accountDraw
        accountDraw = {
            previous()
            visibility = if (Account.signedIn(this@MainActivity)) View.VISIBLE else View.GONE
            save.text = getString(if (Vault.remembered(this@MainActivity) != null) R.string.vault_update else R.string.vault_save).uppercase()
        }
        accountDraw()
    }


    // ---------- (1.17) private account: the whole copy in your account locked with your secret (Account.kt, PrivateCrypto) ----------

    private fun privateCard() = ui.card(Hud.YELLOW).apply {
        addView(ui.label(getString(R.string.private_title), Hud.YELLOW))
        addView(ui.text(getString(R.string.private_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val state = ui.text("", 13f, Hud.PAPER, ui.body)
        addView(state, ui.block(6))
        val enable = ui.button(getString(R.string.private_enable), Ui.Kind.GREEN) { privateEnableAsk() }
        val open = ui.button(getString(R.string.private_open), Ui.Kind.LINE) { privateOpen() }
        val change = ui.button(getString(R.string.vault_change), Ui.Kind.LINE) { privateChange() }
        val off = ui.button(getString(R.string.private_disable), Ui.Kind.LINE) {
            android.app.AlertDialog.Builder(this@MainActivity).setMessage(R.string.private_disable_sure)
                .setPositiveButton(R.string.private_disable) { _, _ -> vaultRun({ Account.privateDisable(this@MainActivity); 0 }) { say(R.string.private_ok_off) } }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
        val lost = ui.button(getString(R.string.private_lost), Ui.Kind.LINE) {
            android.app.AlertDialog.Builder(this@MainActivity).setMessage(R.string.private_lost_sure)
                .setPositiveButton(R.string.private_lost) { _, _ -> vaultRun({ Account.privateDisable(this@MainActivity, lost = true); 0 }) { say(R.string.private_ok_off) } }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
        listOf(enable, open, change, off, lost).forEach { addView(it, ui.block(8)) }
        val previous = accountDraw
        accountDraw = {
            previous()
            val on = Account.privateOn(this@MainActivity)
            visibility = if (Account.signedIn(this@MainActivity)) View.VISIBLE else View.GONE
            state.text = getString(if (on) R.string.private_state_on else R.string.private_state_off)
            enable.visibility = if (on) View.GONE else View.VISIBLE
            open.visibility = if (on) View.GONE else View.VISIBLE
            listOf(change, off, lost).forEach { it.visibility = if (on) View.VISIBLE else View.GONE }
        }
        accountDraw()
    }

    /** The warning first (a lost secret is a lost cloud copy), then the secret (the one already used for the keys, or a new one), then the move. */
    private fun privateEnableAsk() {
        android.app.AlertDialog.Builder(this).setTitle(R.string.private_title).setMessage(R.string.private_warn)
            .setPositiveButton(R.string.private_understood) { _, _ ->
                vaultSave { secret -> vaultRun({ Account.privateEnable(this, secret); 0 }) { say(R.string.private_ok_on) } }
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    /** This phone has no secret for a private copy (a new phone, or after signing out): typed once, the copy opens and comes here. */
    private fun privateOpen() = vaultAsk(R.string.private_open) { secret ->
        say(R.string.account_working)
        var copy: Triple<Long, String, org.json.JSONObject>? = null
        inBackground({
            copy = Account.download(this, secret)
            if (copy != null) Vault.keep(this, secret)
        }) {
            val c = copy
            if (c == null) say(R.string.account_empty) else restoreCopy(c.third)
        }
    }

    private fun privateChange() = vaultChange()

    // ---------- (1.17) lock with your fingerprint, face or the phone's PIN (AppLock.kt) ----------

    private fun lockCard() = ui.card(Hud.CYAN).apply {
        addView(ui.label(getString(R.string.lock_title), Hud.CYAN))
        addView(ui.text(getString(R.string.lock_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val state = ui.text("", 13f, Hud.PAPER, ui.body)
        addView(state, ui.block(6))
        val toggle = ui.button("", Ui.Kind.GREEN) {
            if (AppLock.enabled(this@MainActivity)) AppLock.confirm(this@MainActivity) { AppLock.setEnabled(this@MainActivity, false); lockDraw() }
            else if (!AppLock.canLock(this@MainActivity)) say(R.string.lock_need_secure)
            else AppLock.confirm(this@MainActivity) { AppLock.setEnabled(this@MainActivity, true); AppLock.unlockNow(); lockDraw(); say(R.string.lock_on_done) }
        }
        val grace = ui.button("", Ui.Kind.LINE) { AppLock.nextGrace(this@MainActivity); lockDraw() }
        addView(toggle, ui.block(8))
        addView(grace, ui.block(8))
        lockDraw = {
            val on = AppLock.enabled(this@MainActivity)
            state.text = getString(if (on) R.string.lock_state_on else R.string.lock_state_off)
            toggle.text = getString(if (on) R.string.lock_disable else R.string.lock_enable).uppercase()
            grace.visibility = if (on) View.VISIBLE else View.GONE
            grace.text = getString(R.string.lock_grace, AppLock.graceLabel(this@MainActivity))
        }
        lockDraw()
    }
    private var lockDraw: () -> Unit = {}

    private fun say(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    /** Account work with a number to tell (how many keys); a failure shows its reason like the rest of the account card. */
    private fun vaultRun(work: () -> Int, then: (Int) -> Unit) {
        say(R.string.account_working)
        var n = 0
        inBackground({ n = work() }) { then(n) }
    }

    /** One secret, typed (to open what is saved). */
    private fun vaultAsk(title: Int, go: (String) -> Unit) {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        val field = ui.field(getString(R.string.vault_secret_hint), secret = true)
        box.addView(field, ui.block(8))
        android.app.AlertDialog.Builder(this).setTitle(title).setView(box)
            .setPositiveButton(android.R.string.ok) { _, _ -> go(field.text.toString()) }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    /** Lock and save. With a secret remembered on this phone it's one tap; the first time Capri makes a recovery code (or you give your own). */
    private fun vaultSave(fresh: Boolean = false, use: ((String) -> Unit)? = null) {
        (if (fresh) null else Vault.remembered(this))?.let { secret ->
            if (use != null) { use(secret); return }
            vaultRun({ Vault.save(this, secret) }) { n -> say(getString(R.string.vault_ok_saved, n)) }
            return
        }
        val code = VaultCrypto.newCode()
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        box.addView(ui.text(getString(R.string.vault_explain), 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
        box.addView(ui.text(code, 18f, Hud.YELLOW, ui.mono).apply { setTextIsSelectable(true) }, ui.block(8))
        box.addView(ui.button(getString(R.string.vault_copy), Ui.Kind.LINE) {
            val cm = getSystemService(android.content.ClipboardManager::class.java)
            cm.setPrimaryClip(android.content.ClipData.newPlainText("Capri", code).apply {
                description.extras = android.os.PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
            })
            say(R.string.vault_copied)
        }, ui.block(4))
        android.app.AlertDialog.Builder(this).setTitle(R.string.vault_save).setView(box)
            .setPositiveButton(R.string.vault_noted) { _, _ -> vaultConfirm(code, use) }
            .setNeutralButton(R.string.vault_own) { _, _ -> vaultOwn(use) }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    /** The code typed back once, so it's really been written down. */
    private fun vaultConfirm(code: String, use: ((String) -> Unit)? = null) {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        val field = ui.field(getString(R.string.vault_secret_hint), secret = true)
        box.addView(ui.text(getString(R.string.vault_confirm), 14f, Hud.PAPER, ui.body), ui.block(8))
        box.addView(field, ui.block(8))
        android.app.AlertDialog.Builder(this).setTitle(R.string.vault_save).setView(box)
            .setPositiveButton(R.string.vault_save) { _, _ ->
                if (VaultCrypto.canon(field.text.toString()) != VaultCrypto.canon(code)) say(R.string.vault_mismatch)
                else if (use != null) use(code)
                else vaultRun({ Vault.save(this, code) }) { n -> say(getString(R.string.vault_ok_saved, n)) }
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    /** Your own password (at least 10 characters), typed twice. */
    private fun vaultOwn(after: ((String) -> Unit)? = null) {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        val a = ui.field(getString(R.string.vault_own_hint), secret = true)
        val b = ui.field(getString(R.string.vault_own_again), secret = true)
        box.addView(ui.text(getString(R.string.vault_own_how), 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
        box.addView(a, ui.block(4)); box.addView(b, ui.block(8))
        android.app.AlertDialog.Builder(this).setTitle(R.string.vault_own).setView(box)
            .setPositiveButton(android.R.string.ok) { _, _ ->
                val x = a.text.toString()
                when {
                    x != b.text.toString() -> say(R.string.vault_mismatch)
                    !Vault.acceptable(x) -> say(R.string.vault_err_short)
                    after != null -> after(x)
                    else -> vaultRun({ Vault.save(this, x) }) { n -> say(getString(R.string.vault_ok_saved, n)) }
                }
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    /** The current secret, then a new one of your own, or a new recovery code. */
    private fun vaultChange() = vaultAsk(R.string.vault_change) { old ->
        android.app.AlertDialog.Builder(this).setTitle(R.string.vault_change).setMessage(R.string.vault_change_how)
            .setPositiveButton(R.string.vault_new_code) { _, _ ->
                val code = VaultCrypto.newCode()
                val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
                box.addView(ui.text(getString(R.string.vault_explain), 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
                box.addView(ui.text(code, 18f, Hud.YELLOW, ui.mono).apply { setTextIsSelectable(true) }, ui.block(8))
                android.app.AlertDialog.Builder(this).setTitle(R.string.vault_new_code).setView(box)
                    .setPositiveButton(R.string.vault_noted) { _, _ -> vaultRun({ Vault.changeAll(this, old, code); 0 }) { say(R.string.vault_ok_changed) } }
                    .setNegativeButton(android.R.string.cancel, null).show()
            }
            .setNeutralButton(R.string.vault_own) { _, _ -> vaultOwn { new -> vaultRun({ Vault.changeAll(this, old, new); 0 }) { say(R.string.vault_ok_changed) } } }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    private fun say(what: Int) = Toast.makeText(this, what, Toast.LENGTH_LONG).show()

    /** Runs [work] off the main thread; an Account.Failed shows its reason, anything else "no connection". */
    private fun inBackground(work: () -> Unit, then: () -> Unit) {
        Threads.make {
            val why = try { work(); null } catch (f: Account.Failed) { f.why } catch (_: Exception) { R.string.account_err_other }
            runOnUiThread { if (isFinishing) return@runOnUiThread; if (why == null) then() else say(why); accountDraw() }
        }.start()
    }

    private fun emailDialog() {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        val email = ui.field(getString(R.string.account_mail_hint)).apply { inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS }
        val pass = ui.field(getString(R.string.account_pass_hint), secret = true)
        box.addView(email, ui.block(4))
        box.addView(pass, ui.block(8))
        val go = { create: Boolean ->
            say(R.string.account_working)
            inBackground({ Account.withEmail(this, email.text.toString(), pass.text.toString(), create) }) { afterSignIn() }
        }
        android.app.AlertDialog.Builder(this).setTitle(R.string.account_email).setView(box)
            .setPositiveButton(R.string.account_enter) { _, _ -> go(false) }
            .setNeutralButton(R.string.account_create) { _, _ -> go(true) }
            .setNegativeButton(R.string.account_forgot) { _, _ ->
                inBackground({ Account.resetPassword(email.text.toString()) }) { say(R.string.account_reset_sent) }
            }.show()
    }

    /** Just signed in: a copy in the account is offered to this phone; with none, this phone's is saved. */
    private fun afterSignIn() {
        accountDraw()
        offerCopy(askFirst = true)
    }

    private fun offerCopy(askFirst: Boolean) {
        say(R.string.account_working)
        var found: Triple<Long, String, org.json.JSONObject>? = null
        var needSecret = false
        inBackground({
            // (1.17) a private account: this phone doesn't have the secret yet, it's asked for (nothing is saved over the private copy)
            try { found = Account.download(this) } catch (f: Account.Failed) { if (f.why == R.string.private_err_secret) { needSecret = true; return@inBackground } else throw f }
            if (found == null) Account.upload(this)
        }) {
            if (needSecret) { privateOpen(); return@inBackground }
            val copy = found
            if (copy == null) { say(R.string.account_empty); accountDraw(); return@inBackground }
            val day = java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.MEDIUM, java.text.DateFormat.SHORT).format(java.util.Date(copy.first))
            val bring = { restoreCopy(copy.third) }
            if (!askFirst) bring() else android.app.AlertDialog.Builder(this)
                .setMessage(getString(R.string.account_found, day, copy.second.ifEmpty { "?" }))
                .setPositiveButton(R.string.account_found_yes) { _, _ -> bring() }
                .setNegativeButton(R.string.account_found_no) { _, _ -> inBackground({ Account.upload(this) }) { say(R.string.account_ok) } }
                .show()
        }
    }

    /** (1.16.2) Tu cuenta › Exportar copia (ZIP): you choose where; the file is written in the background. */
    private fun exportZip() = runCatching {
        val stamp = java.text.SimpleDateFormat("yyyyMMdd", java.util.Locale.US).format(java.util.Date())
        @Suppress("DEPRECATION")
        startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/zip")
            .putExtra(Intent.EXTRA_TITLE, "capri-copia-$stamp.zip"), ZIP_SAVE)
    }.onFailure { say(R.string.account_zip_fail) }

    private fun writeZip(uri: Uri) {
        say(R.string.account_working)
        Threads.make {
            val ok = runCatching {
                val json = Account.snapshot(this).toString()
                contentResolver.openOutputStream(uri)?.use { out ->
                    java.util.zip.ZipOutputStream(out).use { zip ->
                        zip.putNextEntry(java.util.zip.ZipEntry("copia.json"))
                        zip.write(json.toByteArray(Charsets.UTF_8))
                        zip.closeEntry()
                        zip.putNextEntry(java.util.zip.ZipEntry("LEEME.txt"))
                        zip.write(ZIP_README.toByteArray(Charsets.UTF_8))
                        zip.closeEntry()
                    }
                } != null
            }.getOrDefault(false)
            runOnUiThread { say(if (ok) R.string.account_zip_done else R.string.account_zip_fail) }
        }.start()
    }

    /** (1.16.2) Tu cuenta › Importar copia (ZIP): any file, but only a ZIP with a copia.json of Capri counts. */
    private fun pickZip() = runCatching {
        @Suppress("DEPRECATION")
        startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/octet-stream")), ZIP_OPEN)
    }.onFailure { say(R.string.account_err_other) }

    /** The snapshot inside a Capri ZIP, or null when it's not one. Unsafe entry names (".." or absolute) refuse the file;
     *  copia.json is read up to 30 MB unpacked. */
    private fun readCopyZip(uri: Uri): org.json.JSONObject? {
        val text = contentResolver.openInputStream(uri)?.use { raw ->
            java.util.zip.ZipInputStream(raw).use { zip ->
                var found: String? = null
                while (true) {
                    val entry = zip.nextEntry ?: break
                    val name = entry.name
                    if (name.contains("..") || name.startsWith("/") || name.contains('\\')) return null
                    if (name == "copia.json" && !entry.isDirectory) {
                        val out = java.io.ByteArrayOutputStream()
                        val buf = ByteArray(16 * 1024)
                        while (true) {
                            val n = zip.read(buf)
                            if (n < 0) break
                            if (out.size() + n > ZIP_MAX) return null
                            out.write(buf, 0, n)
                        }
                        found = out.toString(Charsets.UTF_8.name())
                    }
                }
                found
            }
        } ?: return null
        val snap = runCatching { org.json.JSONObject(text) }.getOrNull() ?: return null
        // what Account.snapshot always puts in: when it was made and by which Capri
        return snap.takeIf { it.has("at") && it.has("app") && it.has("v") }
    }

    private fun readZip(uri: Uri) {
        say(R.string.account_working)
        var snap: org.json.JSONObject? = null
        inBackground({
            snap = readCopyZip(uri) ?: throw Account.Failed(R.string.account_zip_not_capri)
        }) {
            val copy = snap ?: return@inBackground
            android.app.AlertDialog.Builder(this)
                .setMessage(R.string.account_zip_ask)
                .setPositiveButton(R.string.account_found_yes) { _, _ -> restoreCopy(copy, R.string.account_zip_imported) }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
        }
    }

    /** Her page keeps its own copy of her memory and saves it over the files: she rests while it comes back. */
    private fun restoreCopy(snap: org.json.JSONObject, done: Int = R.string.account_restored) {
        val wasOn = CapriService.running
        if (wasOn) CapriService.send(this, CapriService.ACTION_QUIT)
        inBackground({
            var waited = 0
            while (CapriService.running && waited < 8000) { Thread.sleep(200); waited += 200 }
            Thread.sleep(400)
            Account.restore(this, snap)
        }) {
            say(done)
            nameField.setText(CapriSettings.name(this))
            choices.forEach { it() }
            if (wasOn && Settings.canDrawOverlays(this)) CapriService.start(this)
        }
    }
    private var neuroDraw: () -> Unit = {}

    private fun birthdayCard() = ui.card(Hud.RED).apply {
        addView(ui.label(getString(R.string.you_birthday), Hud.RED))
        addView(ui.text(getString(R.string.you_birthday_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        val shown = ui.text("", 17f, Hud.PAPER, ui.head)
        addView(shown, ui.block(10))
        val clear = ui.button(getString(R.string.you_birthday_clear), Ui.Kind.LINE) {}
        val show = {
            val b = Store(this@MainActivity).configObject("birthday")
            val m = b?.optInt("m") ?: 0
            val d = b?.optInt("d") ?: 0
            shown.text = if (m in 1..12 && d in 1..31) {
                val locale = resources.configuration.locales[0]
                val cal = java.util.Calendar.getInstance().apply { set(2000, m - 1, d) }
                java.text.SimpleDateFormat(android.text.format.DateFormat.getBestDateTimePattern(locale, "dMMMM"), locale).format(cal.time)
            } else getString(R.string.you_birthday_none)
            clear.visibility = if (m in 1..12) View.VISIBLE else View.GONE
        }
        show()
        choices.add(show)
        addView(ui.button(getString(R.string.you_birthday_pick) + " ›", Ui.Kind.GREEN) {
            val b = Store(this@MainActivity).configObject("birthday")
            val now = java.util.Calendar.getInstance()
            val m = b?.optInt("m")?.takeIf { it in 1..12 } ?: (now.get(java.util.Calendar.MONTH) + 1)
            val d = b?.optInt("d")?.takeIf { it in 1..31 } ?: now.get(java.util.Calendar.DAY_OF_MONTH)
            android.app.DatePickerDialog(this@MainActivity, { _, _, month, day ->
                CapriSettings.set(this@MainActivity, "birthday", org.json.JSONObject().put("m", month + 1).put("d", day))
                shown.postDelayed({ show() }, 400) // (her page saves it first, when she's on)
            }, now.get(java.util.Calendar.YEAR), m - 1, d).show()
        }, ui.block(12))
        clear.setOnClickListener {
            CapriSettings.set(this@MainActivity, "birthday", org.json.JSONObject.NULL)
            shown.postDelayed({ show() }, 400)
        }
        addView(clear, ui.block(8))
    }

    /** Your activities (classes, study, work, gym, focus: days and time, pomodoro) and your calendar (optional). */
    private fun agendaCard() = ui.card(Hud.CYAN).apply {
        addView(ui.label(getString(R.string.act_title), Hud.CYAN))
        addView(ui.text(getString(R.string.act_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        val list = ui.col()
        addView(list, ui.block(8))
        val locale = resources.configuration.locales[0]
        val names = java.text.DateFormatSymbols(locale).shortWeekdays
        val week = listOf(2, 3, 4, 5, 6, 7, 1) // (Monday first)
        fun draw() {
            list.removeAllViews()
            val lessons = Agenda.lessons(this@MainActivity)
            if (lessons.isEmpty()) list.addView(ui.text(getString(R.string.you_classes_none), 13f, Hud.PAPER_3, ui.mono), ui.block(4))
            lessons.forEachIndexed { i, l ->
                val cal = java.util.Calendar.getInstance().apply { set(java.util.Calendar.HOUR_OF_DAY, l.h); set(java.util.Calendar.MINUTE, l.m) }
                val time = android.text.format.DateFormat.getTimeFormat(this@MainActivity).format(cal.time)
                val days = week.filter { it in l.days }.joinToString(", ") { names[it].trimEnd('.') }
                val row = ui.row()
                val more = (if (l.dur > 0) " · ${l.dur} min" else "") + (if (l.pf > 0 && l.pb > 0) " · ${l.pf}/${l.pb}" else "")
                val what = ui.col().apply {
                    addView(ui.text(Agenda.label(this@MainActivity, l), 15f, Hud.PAPER, ui.head))
                    addView(ui.text("$days · $time$more", 12f, Hud.CYAN, ui.mono), ui.block(2))
                }
                // (1.12.0, community: "un botón para editar las clases"): a tap on it, and it's edited in place
                what.isClickable = true
                what.setOnClickListener { addLesson(i) { draw() } }
                row.addView(what, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
                row.addView(ui.button(getString(R.string.you_birthday_clear), Ui.Kind.LINE) {
                    Agenda.setLessons(this@MainActivity, Agenda.lessons(this@MainActivity).filterIndexed { j, _ -> j != i })
                    draw()
                })
                list.addView(row, ui.block(if (i == 0) 4 else 10))
            }
        }
        draw()
        addView(ui.text(getString(R.string.you_class_edit_how), 12f, Hud.PAPER_3, ui.body), ui.block(6))
        addView(ui.button(getString(R.string.act_add) + " ›", Ui.Kind.GREEN) { addLesson { draw() } }, ui.block(12))
        // «Empezar ahora»: a pomodoro right now, not programmed (its ongoing notification counts the time)
        val nowBox = ui.col()
        fun drawNow() {
            nowBox.removeAllViews()
            if (Agenda.rushing(this@MainActivity)) {
                nowBox.addView(ui.text(getString(R.string.act_now_on), 13f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                nowBox.addView(ui.button(getString(R.string.act_now_stop), Ui.Kind.LINE) {
                    Agenda.stopNow(this@MainActivity)
                    drawNow()
                }, ui.block(8))
            } else nowBox.addView(ui.button(getString(R.string.act_now) + " ›", Ui.Kind.LINE) { startNowDialog { drawNow() } })
        }
        drawNow()
        addView(nowBox, ui.block(4))

        // (Pw) «No molestar» while a focus block runs: off until you turn it on; Android's access is asked for first
        addView(ui.text(getString(R.string.pw_dnd_title), 14f, Hud.PAPER, ui.head), ui.block(18))
        addView(ui.text(getString(R.string.pw_dnd_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(choice(listOf(R.string.off to false, R.string.on to true), { Agenda.focusDnd(this@MainActivity) }, { a, b -> a == b }) { on ->
            when {
                !on -> Agenda.setFocusDnd(this@MainActivity, false)
                Agenda.dndAllowed(this@MainActivity) -> Agenda.setFocusDnd(this@MainActivity, true)
                else -> askDndAccess()
            }
        }, ui.block(6))

        // your calendar: off until you turn it on (then Android asks)
        addView(ui.text(getString(R.string.you_calendar), 14f, Hud.PAPER, ui.head), ui.block(18))
        addView(ui.text(getString(R.string.you_calendar_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(choice(listOf(R.string.off to false, R.string.on to true), { Agenda.calendarOn(this@MainActivity) }, { a, b -> a == b }) { on ->
            if (on && !Agenda.calendarAllowed(this@MainActivity)) requestPermissions(arrayOf(android.Manifest.permission.READ_CALENDAR), Permissions.CALENDAR)
            else Agenda.setCalendar(this@MainActivity, on)
        }, ui.block(6))

        // (1.14.0) your contacts, for "Capri, llama a mamá": off until you turn it on (then Android asks)
        addView(ui.text(getString(R.string.you_contacts), 14f, Hud.PAPER, ui.head), ui.block(18))
        addView(ui.text(getString(R.string.you_contacts_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(choice(listOf(R.string.off to false, R.string.on to true), { Contacts.allowed(this@MainActivity) }, { a, b -> a == b }) { on ->
            if (on && !Contacts.allowed(this@MainActivity)) requestPermissions(arrayOf(android.Manifest.permission.READ_CONTACTS), Permissions.CONTACTS)
            else if (!on && Contacts.allowed(this@MainActivity)) Toast.makeText(this@MainActivity, R.string.you_contacts_off, Toast.LENGTH_LONG).show()
        }, ui.block(6))
    }

    /** A new activity: what kind (a class, study, work, gym, focus, or another one with its name), which days, what time,
     *  how long and, if it fits, the pomodoro (focus and break minutes). With [editing], that one, changed in its place. */
    private fun addLesson(editing: Int? = null, done: () -> Unit) {
        val locale = resources.configuration.locales[0]
        val names = java.text.DateFormatSymbols(locale).weekdays
        val week = listOf(2, 3, 4, 5, 6, 7, 1)
        val old = editing?.let { Agenda.lessons(this).getOrNull(it) }
        val kinds = Agenda.KINDS
        val kindNames = kinds.map { Agenda.kindName(this, it) }.toTypedArray()

        fun save(l: Agenda.Lesson) {
            val now = Agenda.lessons(this)
            Agenda.setLessons(this, if (old != null && editing != null && editing in now.indices) now.mapIndexed { j, x -> if (j == editing) l else x } else now + l)
            done()
        }
        // the pomodoro: focus and break minutes; a break of 0 is none (gym and classes never have one)
        fun askPomodoro(kind: String, name: String, days: Set<Int>, h: Int, m: Int, dur: Int) {
            if (kind == "class" || kind == "gym") {
                save(Agenda.Lesson(days, h, m, name, kind, dur, 0, 0))
                return
            }
            val focusField = ui.field(getString(R.string.act_pomo_focus)).apply {
                inputType = android.text.InputType.TYPE_CLASS_NUMBER
                setText(((old?.pf ?: 0).takeIf { it > 0 } ?: 25).toString())
            }
            val breakField = ui.field(getString(R.string.act_pomo_break)).apply {
                inputType = android.text.InputType.TYPE_CLASS_NUMBER
                setText(((old?.pb ?: 0).takeIf { it > 0 } ?: 5).toString())
            }
            val box = ui.col().apply {
                setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0)
                addView(focusField)
                addView(breakField, ui.block(8))
            }
            android.app.AlertDialog.Builder(this).setTitle(R.string.act_pomo_title).setMessage(R.string.act_pomo_how).setView(box)
                .setNeutralButton(R.string.act_pomo_none) { _, _ -> save(Agenda.Lesson(days, h, m, name, kind, dur, 0, 0)) }
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(android.R.string.ok) { _, _ ->
                    val f = focusField.text.toString().toIntOrNull()?.coerceIn(1, 240) ?: 25
                    val b = breakField.text.toString().toIntOrNull()?.coerceIn(0, 240) ?: 5
                    save(Agenda.Lesson(days, h, m, name, kind, dur, if (b > 0) f else 0, b))
                }.show()
        }
        // how long: a number of minutes (the default: 2 h for study, work and focus, else 1 h); none is allowed
        fun askLength(kind: String, name: String, days: Set<Int>, h: Int, m: Int) {
            val defDur = if (old != null && old.dur > 0) old.dur else if (kind == "study" || kind == "work" || kind == "focus") 120 else 60
            val lengthField = ui.field(getString(R.string.act_length)).apply {
                inputType = android.text.InputType.TYPE_CLASS_NUMBER
                setText(defDur.toString())
            }
            val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0); addView(lengthField) }
            android.app.AlertDialog.Builder(this).setTitle(R.string.act_length_title).setView(box)
                .setNeutralButton(R.string.act_no_length) { _, _ -> askPomodoro(kind, name, days, h, m, 0) }
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(android.R.string.ok) { _, _ ->
                    val dur = lengthField.text.toString().toIntOrNull()?.coerceIn(5, 1440) ?: defDur
                    askPomodoro(kind, name, days, h, m, dur)
                }.show()
        }
        fun askTime(kind: String, name: String, days: Set<Int>) {
            android.app.TimePickerDialog(this, { _, h, m -> askLength(kind, name, days, h, m) },
                old?.h ?: 8, old?.m ?: 0, android.text.format.DateFormat.is24HourFormat(this)).apply { setTitle(R.string.you_class_time) }.show()
        }
        fun askDays(kind: String, name: String) {
            val picked = BooleanArray(7) { old != null && week[it] in old.days }
            android.app.AlertDialog.Builder(this).setTitle(R.string.you_class_days)
                .setMultiChoiceItems(week.map { names[it].replaceFirstChar { c -> c.titlecase(locale) } }.toTypedArray(), picked) { _, i, on -> picked[i] = on }
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(android.R.string.ok) { _, _ ->
                    val days = week.filterIndexed { i, _ -> picked[i] }.toSet()
                    if (days.isEmpty()) return@setPositiveButton
                    askTime(kind, name, days)
                }.show()
        }
        // the name: a class (optional, as before) or another one (its own name); the others are just their kind
        fun askName(kind: String) {
            if (kind != "class" && kind != "other") {
                askDays(kind, "")
                return
            }
            val field = ui.field(getString(if (kind == "class") R.string.you_class_name else R.string.act_other_name)).apply {
                filters = arrayOf(android.text.InputFilter.LengthFilter(40))
                if (old != null && old.kind == kind) setText(old.name)
            }
            val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0); addView(field) }
            android.app.AlertDialog.Builder(this).setTitle(kindNames[kinds.indexOf(kind)]).setView(box)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(android.R.string.ok) { _, _ -> askDays(kind, field.text.toString().trim()) }
                .show()
        }
        // the kind first
        android.app.AlertDialog.Builder(this).setTitle(if (old != null) R.string.act_edit else R.string.act_add)
            .setSingleChoiceItems(kindNames, kinds.indexOf(old?.kind ?: "class").coerceAtLeast(0)) { dialog, which ->
                dialog.dismiss()
                askName(kinds[which])
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** (Pw) «No molestar» during the focus needs Android's access: say why, then open the screen where it's given. */
    private fun askDndAccess() {
        android.app.AlertDialog.Builder(this).setTitle(R.string.pw_dnd_need_title).setMessage(R.string.pw_dnd_need_how)
            .setPositiveButton(R.string.pw_dnd_open) { _, _ ->
                runCatching { startActivity(Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)) }
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /** «Empezar ahora»: pick the kind and it starts, a pomodoro of 25 and 5 minutes (gym: an hour, no pomodoro). */
    private fun startNowDialog(done: () -> Unit) {
        val kinds = Agenda.KINDS.filter { it != "class" }
        android.app.AlertDialog.Builder(this).setTitle(R.string.act_kind_title)
            .setItems(kinds.map { Agenda.kindName(this, it) }.toTypedArray()) { _, which ->
                Agenda.startNow(this, kinds[which])
                done()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    // ---------- Customize (1.9.0): how she looks, how she behaves, how she sounds ----------

    private fun stylePage() = page {
        addView(ui.label(getString(R.string.tab_style)))
        addView(ui.text(getString(R.string.style_intro), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // (1.17, Emma: «llevar Personalizar al 9») one hero (her wardrobe, one main button) and, under it, three quiet
        // rows in one panel: the community store, your own skin and her dressing herself. Nothing shouts but the button.
        addView(wardrobeCard(), ui.block(16))
        val panel = ui.card(Hud.LINE_STRONG)
        fun row(icon: String, color: Int, title: Int, how: Int, tap: (() -> Unit)?): LinearLayout {
            val r = ui.row().apply {
                minimumHeight = ui.dpi(56)
                setPadding(0, ui.dpi(8), 0, ui.dpi(8))
                gravity = Gravity.CENTER_VERTICAL
                isClickable = true
                isFocusable = true
            }
            r.addView(View(this@MainActivity).apply { background = Ui.Icon(icon, color) }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply { rightMargin = ui.dpi(12) })
            val texts = ui.col()
            texts.addView(ui.text(getString(title), 15f, Hud.PAPER, ui.head))
            texts.addView(ui.text(getString(how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f); maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END }, ui.block(2))
            r.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            r.addView(ui.text("›", 22f, color, ui.head).apply { setPadding(ui.dpi(10), 0, 0, 0) })
            ui.pressRow(r)
            if (tap != null) r.setOnClickListener { tap() }
            return r
        }
        fun hair() = View(this@MainActivity).apply { setBackgroundColor(Hud.LINE_STRONG) }
        panel.addView(row("spark", Hud.CYAN, R.string.room_title, R.string.p_room_how) { PageActivity.open(this@MainActivity, "room") })
        panel.addView(hair(), LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
        panel.addView(row("sparkle", Hud.CYAN, R.string.store_title, R.string.store_how) {
            startActivity(android.content.Intent(this@MainActivity, ClosetActivity::class.java).putExtra(ClosetActivity.EXTRA_STORE, true))
        }.also { spots["style:store"] = it })
        panel.addView(hair(), LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
        // (1.12.0, community + Emma) her template to draw on, and your drawing sent to Emma's channel: it only comes to
        // the app if Emma and the Discord server approve it
        panel.addView(row("edit", Hud.MANE, R.string.skin_title, R.string.skin_how) { skinSteps() })
        panel.addView(hair(), LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
        panel.addView(ui.row().apply {
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = ui.dpi(44)
            addView(ui.text(getString(R.string.skin_send) + " ↗", 13f, Hud.YELLOW, ui.mono).apply {
                setPadding(0, ui.dpi(12), 0, ui.dpi(12))
                isClickable = true
                setOnClickListener { openSkinForm() }
            })
        })
        // (1.10.0) she dresses herself now and then (autodress.js): off, or every 6 h, 12 h, a day; opens in place
        val auto = ui.col().apply { visibility = View.GONE }
        auto.addView(choiceText(listOf(getString(R.string.off) to 0.0, "6 h" to 6.0, "12 h" to 12.0, getString(R.string.autodress_day) to 24.0),
            {
                val store = Store(this@MainActivity)
                if (!store.configFlag("autoDress", false)) 0.0 else store.configNumber("autoDressHours", 12.0)
            }, { a, b -> Math.abs(a - b) < 0.5 }) {
            if (it > 0) CapriSettings.set(this@MainActivity, "autoDressHours", it.toInt())
            CapriSettings.set(this@MainActivity, "autoDress", it > 0)
        }, ui.block(0))
        auto.setPadding(0, 0, 0, ui.dpi(8))
        val autoRow = row("spark", Hud.YELLOW, R.string.settings_autodress, R.string.settings_autodress_how, null)
        autoRow.setOnClickListener {
            val open = auto.visibility != View.VISIBLE
            auto.visibility = if (open) View.VISIBLE else View.GONE
            (autoRow.getChildAt(2) as TextView).text = if (open) "▾" else "›"
        }
        panel.addView(hair(), LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
        panel.addView(autoRow)
        panel.addView(auto)
        addView(panel, ui.block(0))
    }

    // (1.13.0, Emma: "todo lo que no es lo de las skins no debe ir ahí si no en ajustes… Capri en tu pantalla, se asoma en
    // tus notificaciones, usa tu celular por ti: esos son ajustes") her behavior on your screen, as a screen of Ajustes
    private fun herPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.settings_her)))
        addView(ui.text(getString(R.string.g_her_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // (1.13.0, Emma) Christmas mode: snow, lights and her Christmas phrases; off until you turn it on
        addView(ui.card(Hud.GREEN, Hud.RED).apply {
            addView(ui.label(getString(R.string.xmas_title), Hud.GREEN))
            addView(ui.text(getString(R.string.xmas_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("xmas", false) }, { a, b -> a == b }) { setXmas(it) }, ui.block(8))
        }, ui.block(10))
        // her on your screen: size, how lively, ghost mode
        addView(ui.card(Hud.YELLOW).apply {
            // (1.17, Emma: «Tamaño no tiene descripción») a title and a line, so it folds like the others
            addView(ui.label(getString(R.string.settings_size), Hud.YELLOW))
            addView(ui.text(getString(R.string.her_screen_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.text(getString(R.string.settings_size), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(choice(listOf(R.string.size_xs to 0.35, R.string.size_s to 0.45, R.string.size_m to 0.6, R.string.size_l to 0.8, R.string.size_xl to 1.0),
                { Store(this@MainActivity).configNumber("scale", 0.6) }, { a, b -> Math.abs(a - b) < 0.02 }) { CapriSettings.set(this@MainActivity, "scale", it) }, ui.block(6))
            addView(ui.text(getString(R.string.settings_lively), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(choice(listOf(R.string.lively_calm to "calm", R.string.lively_normal to "normal", R.string.lively_restless to "restless"),
                { Store(this@MainActivity).configString("lively") ?: "normal" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "lively", it) }, ui.block(6))
            addView(ui.text(getString(R.string.settings_ghost), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(ui.text(getString(R.string.settings_ghost_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("ghost", false) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "ghost", it) }, ui.block(6))
            // …and her cards too (notifications, music): only if you want it (1.9.0)
            addView(ui.text(getString(R.string.settings_ghost_cards), 13f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.settings_ghost_cards_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("ghostCards", false) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "ghostCards", it) }, ui.block(6))
            // without gravity: she stays where you put her, isn't thrown, doesn't wander off
            addView(ui.text(getString(R.string.settings_float), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(ui.text(getString(R.string.settings_float_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("float", false) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "float", it) }, ui.block(6))
            // (1.10.0) "quería decirle que abra una canción y la abra en Spotify": where a song you ask for plays
            addView(ui.text(getString(R.string.settings_musicapp), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(ui.text(getString(R.string.settings_musicapp_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf("YouTube" to "youtube", "YouTube Music" to "ytmusic", "Apple Music" to "applemusic", "TIDAL" to "tidal", "Amazon Music" to "amazon", "Spotify" to "spotify"),
                { Store(this@MainActivity).configString("musicApp") ?: "youtube" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "musicApp", it) }, ui.block(6))
            // (1.13.0, community) the app for music and the app for videos, instead of the phone's default
            addView(ui.text(getString(R.string.settings_pref_apps), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(ui.text(getString(R.string.settings_pref_apps_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(appChoice("musicPkg", R.string.settings_pref_music), ui.block(6))
            addView(appChoice("videoPkg", R.string.settings_pref_video), ui.block(6))
            // icon mode: only her mask, wherever you put it, still talking
            addView(ui.text(getString(R.string.settings_icon), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(ui.text(getString(R.string.settings_icon_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("icon", false) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "icon", it) }, ui.block(6))
            // (1.17, community) she only shows up when you call her: hidden, or just her eyes while she rests
            addView(ui.text(getString(R.string.call_title), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(ui.text(getString(R.string.call_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf(getString(R.string.call_off) to "off", getString(R.string.call_hide) to "hide", getString(R.string.call_eyes) to "eyes"),
                { Store(this@MainActivity).configString("callOnly") ?: "off" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "callOnly", it) }, ui.block(6))
            // (1.17, Emma) no avatar over her chat: a switch
            addView(ui.row().apply {
                minimumHeight = ui.dpi(48)
                addView(ui.text(getString(R.string.chat_hide_title), 14f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(switchRow(true, false, { Store(this@MainActivity).configFlag("chatHide", false) }) { on ->
                    CapriSettings.set(this@MainActivity, "chatHide", on)
                    syncChatShy()
                    if (::chat.isInitialized) chat.applyHide()
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
            }, ui.block(14))
            addView(ui.text(getString(R.string.chat_hide_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(0))
            // her music card: always while a song plays, a while after each change, or never
            addView(ui.text(getString(R.string.settings_music), 14f, Hud.PAPER, ui.head), ui.block(14))
            addView(choice(listOf(R.string.music_always to "always", R.string.music_while to "while", R.string.music_off to "off"),
                {
                    val store = Store(this@MainActivity)
                    if (!store.configFlag("musicCard", true)) "off" else store.configString("musicStay") ?: "while"
                }, { a, b -> a == b }) {
                CapriSettings.set(this@MainActivity, "musicCard", it != "off")
                if (it != "off") CapriSettings.set(this@MainActivity, "musicStay", it)
            }, ui.block(6))
        }, ui.block(16))

        // Optional notifications use Android's access permission; quiet mode only mutes Capri's announcements.
        addView(ui.card(Hud.CYAN).apply {
            addView(ui.label(getString(R.string.notice_settings), Hud.CYAN))
            addView(ui.text(getString(R.string.notice_settings_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.button(getString(R.string.notice_permission), Ui.Kind.LINE) {
                runCatching { startActivity(Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
            }, ui.block(8))
            addView(ui.text(getString(R.string.notice_quiet), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { NoticePolicy(this@MainActivity).quiet }, { a, b -> a == b }) { NoticePolicy(this@MainActivity).quiet = it }, ui.block(6))
            addView(ui.text(getString(R.string.notice_scope), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(choice(listOf(R.string.notice_all to false, R.string.notice_selected to true),
                { NoticePolicy(this@MainActivity).selectedOnly }, { a, b -> a == b }) { NoticePolicy(this@MainActivity).selectedOnly = it }, ui.block(6))
            addView(noticeAppsChoice(), ui.block(8))
            // (1.13.0) she reads them out: only who it is from, or the message too (off unless you choose)
            addView(ui.text(getString(R.string.notice_read), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.notice_read_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to "off", R.string.notice_read_whoopt to "who", R.string.notice_read_fullopt to "full"),
                { NoticePolicy(this@MainActivity).read }, { a, b -> a == b }) { NoticePolicy(this@MainActivity).read = it }, ui.block(6))
            // (1.17) important mail from Gmail & co, from its notices only (needs the access above)
            addView(ui.text(getString(R.string.mail_alerts), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.mail_alerts_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { NoticePolicy(this@MainActivity).mail }, { a, b -> a == b }) { NoticePolicy(this@MainActivity).mail = it }, ui.block(6))
            // (1.17, «Responder correos») Capri drafts a reply to a mail, left ready in your mail app; off unless you choose. Needs the mail alerts above
            val replyHint = ui.text(getString(R.string.mail_reply_need_alerts), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
            addView(ui.text(getString(R.string.mail_reply_title), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.mail_reply_sub), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(replyHint, ui.block(4))
            val replyRow = switchRow(true, false, { NoticePolicy(this@MainActivity).mailReply }) { NoticePolicy(this@MainActivity).mailReply = it }
            addView(replyRow, ui.block(6))
            // (1.17) «Que una IA redacte la respuesta»: only when «Responder correos» is on
            addView(ui.text(getString(R.string.mail_reply_ai_title), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.mail_reply_ai_sub), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val aiRow = switchRow(true, false, { NoticePolicy(this@MainActivity).mailReplyAi }) { NoticePolicy(this@MainActivity).mailReplyAi = it }
            addView(aiRow, ui.block(6))
            // greyed out (with the hint) until the mail alerts are on; the AI switch waits for «Responder correos» too
            val gate = {
                val alerts = NoticePolicy(this@MainActivity).mail
                val reply = alerts && NoticePolicy(this@MainActivity).mailReply
                replyRow.isEnabled = alerts
                replyRow.alpha = if (alerts) 1f else 0.4f
                replyHint.visibility = if (alerts) View.GONE else View.VISIBLE
                aiRow.isEnabled = reply
                aiRow.alpha = if (reply) 1f else 0.4f
            }
            gate()
            choices.add(gate)
            // (1.17, «Capri te avisa cuando te llaman») she says when a call rings, from your notification access only (CallAlert.kt);
            // on by default, the name and the PC are yours to choose. Greyed out until the access is given above.
            addView(ui.text(getString(R.string.call_alert), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.call_alert_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val callHint = ui.text(getString(R.string.call_need_access), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
            addView(callHint, ui.block(4))
            val callRow = switchRow(true, false, { NoticePolicy(this@MainActivity).call }) { NoticePolicy(this@MainActivity).call = it }
            addView(callRow, ui.block(6))
            addView(ui.text(getString(R.string.call_name), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.call_name_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val callNameRow = switchRow(true, false, { NoticePolicy(this@MainActivity).callName }) { NoticePolicy(this@MainActivity).callName = it }
            addView(callNameRow, ui.block(6))
            addView(ui.text(getString(R.string.call_pc), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.call_pc_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val callPcRow = switchRow(true, false, { NoticePolicy(this@MainActivity).callPc }) { NoticePolicy(this@MainActivity).callPc = it }
            addView(callPcRow, ui.block(6))
            val callGate = {
                val access = CapriNotifications.allowed(this@MainActivity)
                for (row in listOf(callRow, callNameRow, callPcRow)) {
                    row.isEnabled = access
                    row.alpha = if (access) 1f else 0.4f
                }
                callHint.visibility = if (access) View.GONE else View.VISIBLE
            }
            callGate()
            choices.add(callGate)
            // (1.18, «Modo coche») she reads your messages and you answer by voice while the car's Bluetooth is connected (CarMode.kt);
            // the car's Bluetooth is picked here, from the devices seen connected. Greyed out until the notification access above is given.
            addView(ui.text(getString(R.string.car_title), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.car_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val carHint = ui.text(getString(R.string.car_need_access), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
            addView(carHint, ui.block(4))
            val carRow = switchRow(true, false, { CarMode.enabled(this@MainActivity) }) { CarMode.setEnabled(this@MainActivity, it) }
            addView(carRow, ui.block(6))
            addView(ui.text(getString(R.string.car_devices), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.car_pick_hint), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val carChosen = ui.text("", 13f, Hud.PAPER, ui.mono)
            addView(carChosen, ui.block(4))
            fun carShow() {
                val names = (BluetoothWatch.connected(this@MainActivity) + BluetoothWatch.seen(this@MainActivity)).toMap()
                val keys = CarMode.devices(this@MainActivity)
                carChosen.text = if (keys.isEmpty()) getString(R.string.car_devices_none)
                else keys.joinToString(", ") { names[it] ?: it.removePrefix("bt:") }
            }
            carShow()
            val carPick = ui.button(getString(R.string.car_pick), Ui.Kind.LINE) {}
            carPick.setOnClickListener {
                val options = (BluetoothWatch.connected(this@MainActivity) + BluetoothWatch.seen(this@MainActivity))
                    .distinctBy { it.first }.sortedBy { it.second.lowercase() }
                if (options.isEmpty()) {
                    android.app.AlertDialog.Builder(this@MainActivity).setTitle(R.string.car_pick_title).setMessage(R.string.car_pick_hint)
                        .setPositiveButton(android.R.string.ok, null).show()
                    return@setOnClickListener
                }
                val chosen = CarMode.devices(this@MainActivity).toMutableSet()
                val checked = options.map { it.first in chosen }.toBooleanArray()
                android.app.AlertDialog.Builder(this@MainActivity).setTitle(R.string.car_pick_title)
                    .setMultiChoiceItems(options.map { it.second }.toTypedArray(), checked) { _, i, on ->
                        if (on) chosen.add(options[i].first) else chosen.remove(options[i].first)
                    }.setPositiveButton(android.R.string.ok) { _, _ -> CarMode.setDevices(this@MainActivity, chosen); carShow() }
                    .setNegativeButton(android.R.string.cancel, null).show()
            }
            addView(carPick, ui.block(8))
            addView(ui.text(getString(R.string.car_full), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.car_full_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val carFullRow = switchRow(true, false, { CarMode.full(this@MainActivity) }) { CarMode.setFull(this@MainActivity, it) }
            addView(carFullRow, ui.block(6))
            // (1.18, «Contestar hablando») the same reading and answering by voice, any time, without the car's Bluetooth
            addView(ui.text(getString(R.string.anywhere_title), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.anywhere_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val anywhereRow = switchRow(true, false, { CarMode.anywhere(this@MainActivity) }) { CarMode.setAnywhere(this@MainActivity, it) }
            addView(anywhereRow, ui.block(6))
            // (a test without the car) turns the mode on by hand, until it is pressed again
            addView(ui.text(getString(R.string.car_now), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.car_now_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val carNow = ui.button("", Ui.Kind.LINE) {}
            fun carNowDraw() { carNow.text = getString(if (CarMode.manual) R.string.car_now_stop else R.string.car_now).uppercase() }
            carNowDraw()
            carNow.setOnClickListener {
                CarMode.setManual(this@MainActivity, !CarMode.manual)
                carNowDraw()
            }
            addView(carNow, ui.block(6))
            val carGate = {
                val access = CapriNotifications.allowed(this@MainActivity)
                for (row in listOf(carRow, carFullRow, carPick, carNow, anywhereRow)) {
                    row.isEnabled = access
                    row.alpha = if (access) 1f else 0.4f
                }
                carHint.visibility = if (access) View.GONE else View.VISIBLE
            }
            carGate()
            choices.add(carGate)
            // (1.18, «Llegué bien») back on your home Wi-Fi after being away, she OFFERS to tell someone you arrived (ArriveWatch.kt).
            // No location and no new permission: the home is the Wi-Fi you save here. She never sends by herself.
            addView(ui.text(getString(R.string.arrive_title), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.arrive_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val arriveRow = switchRow(true, false, { ArriveWatch.enabled(this@MainActivity) }) { ArriveWatch.setEnabled(this@MainActivity, it) }
            addView(arriveRow, ui.block(6))
            val arriveState = ui.text("", 13f, Hud.PAPER, ui.mono)
            addView(arriveState, ui.block(6))
            fun arriveShow() {
                val home = if (ArriveWatch.hasHome(this@MainActivity)) getString(R.string.arrive_home_saved) else getString(R.string.arrive_home_none)
                val who = ArriveWatch.who(this@MainActivity).ifEmpty { getString(R.string.arrive_who_none) }
                arriveState.text = home + "\n" + getString(R.string.arrive_who_is, who)
            }
            arriveShow()
            val arriveHome = ui.button(getString(R.string.arrive_save_home), Ui.Kind.LINE) {}
            arriveHome.setOnClickListener {
                val ok = ArriveWatch.saveHome(this@MainActivity) == "ok"
                if (ok) ArriveWatch.refresh(this@MainActivity)
                Toast.makeText(this@MainActivity, getString(if (ok) R.string.arrive_saved else R.string.arrive_no_wifi), Toast.LENGTH_LONG).show()
                arriveShow()
            }
            addView(arriveHome, ui.block(8))
            val arriveWho = ui.button(getString(R.string.arrive_pick_who), Ui.Kind.LINE) {}
            arriveWho.setOnClickListener {
                val input = android.widget.EditText(this@MainActivity).apply {
                    setText(ArriveWatch.who(this@MainActivity))
                    hint = getString(R.string.arrive_who_hint)
                    setSingleLine()
                }
                val wa = android.widget.RadioButton(this@MainActivity).apply { text = "WhatsApp"; id = View.generateViewId() }
                val sms = android.widget.RadioButton(this@MainActivity).apply { text = "SMS"; id = View.generateViewId() }
                val group = android.widget.RadioGroup(this@MainActivity).apply { addView(wa); addView(sms) }
                group.check(if (ArriveWatch.app(this@MainActivity) == "sms") sms.id else wa.id)
                val box = LinearLayout(this@MainActivity).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0)
                    addView(input)
                    addView(group)
                }
                android.app.AlertDialog.Builder(this@MainActivity).setTitle(R.string.arrive_pick_who).setView(box)
                    .setPositiveButton(android.R.string.ok) { _, _ ->
                        ArriveWatch.setContact(this@MainActivity, input.text.toString(), if (group.checkedRadioButtonId == sms.id) "sms" else "whatsapp")
                        arriveShow()
                    }.setNegativeButton(android.R.string.cancel, null).show()
            }
            addView(arriveWho, ui.block(8))
            val arriveForget = ui.button(getString(R.string.arrive_forget), Ui.Kind.LINE) {}
            arriveForget.setOnClickListener {
                ArriveWatch.forgetHome(this@MainActivity)
                ArriveWatch.refresh(this@MainActivity)
                arriveShow()
            }
            addView(arriveForget, ui.block(8))
            // (1.17) «Capri, ¿qué me perdí?»: sums up what came in while you played, studied or slept. Off unless you choose; banks never kept
            addView(ui.text(getString(R.string.missed_title), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.missed_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { NoticePolicy(this@MainActivity).missed }, { a, b -> a == b }) {
                NoticePolicy(this@MainActivity).missed = it
                if (!it) CapriNotifications.instance?.clearMissed()
            }, ui.block(6))
            addView(ui.text(getString(R.string.missed_ai), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.missed_ai_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { NoticePolicy(this@MainActivity).missedAi }, { a, b -> a == b }) { NoticePolicy(this@MainActivity).missedAi = it }, ui.block(6))
            // (1.18, «Personas importantes») with it on she announces only the messages of the people you choose; the others are held
            // for «qué me perdí». Off unless you choose; needs the notification access above.
            addView(ui.text(getString(R.string.vip_title), 14f, Hud.PAPER, ui.head), ui.block(12))
            addView(ui.text(getString(R.string.vip_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val vipHint = ui.text(getString(R.string.vip_needs_access), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
            addView(vipHint, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { ImportantPeople.on(this@MainActivity) }, { a, b -> a == b }) {
                ImportantPeople.setOn(this@MainActivity, it)
                if (!it) {
                    ImportantPeople.clearHeld()
                    if (!NoticePolicy(this@MainActivity).missed) CapriNotifications.instance?.clearMissed()
                }
            }, ui.block(6))
            val vipPeople = ui.text("", 13f, Hud.PAPER, ui.mono)
            addView(vipPeople, ui.block(6))
            fun vipShow() {
                val names = ImportantPeople.names(this@MainActivity)
                vipPeople.text = getString(R.string.vip_people, if (names.isEmpty()) getString(R.string.vip_none) else names.joinToString(", "))
            }
            vipShow()
            val vipEdit = ui.button(getString(R.string.vip_edit), Ui.Kind.LINE) {}
            vipEdit.setOnClickListener {
                val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
                val field = ui.field(getString(R.string.vip_hint))
                field.setText(ImportantPeople.names(this@MainActivity).joinToString(", "))
                box.addView(field, ui.block(8))
                android.app.AlertDialog.Builder(this@MainActivity).setTitle(R.string.vip_edit).setView(box)
                    .setPositiveButton(android.R.string.ok) { _, _ ->
                        ImportantPeople.setNames(this@MainActivity, field.text.toString().split(','))
                        vipShow()
                    }
                    .setNegativeButton(android.R.string.cancel, null).show()
            }
            addView(vipEdit, ui.block(6))
            val vipGate = {
                vipHint.visibility = if (CapriNotifications.allowed(this@MainActivity)) View.GONE else View.VISIBLE
            }
            vipGate()
            choices.add(vipGate)
            // (1.18) «Seguir mis paquetes»: the shipping notices kept on the phone as a status list. Off unless you choose
            addView(ui.text(getString(R.string.parcels_title), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.parcels_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { NoticePolicy(this@MainActivity).parcels }, { a, b -> a == b }) { NoticePolicy(this@MainActivity).parcels = it }, ui.block(6))
        }, ui.block(16))

        // peeking in your notification panel (1.9.0, PeekService.kt): only with Android's Accessibility,
        // off unless you turn it on there (not in the Play version)
        if (BuildConfig.PEEK) addView(ui.card(Hud.RED).apply {
            addView(ui.label(getString(R.string.peek_title), Hud.RED))
            addView(ui.text(getString(R.string.peek_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            val state = ui.text("", 13f, Hud.PAPER, ui.mono)
            addView(state, ui.block(10))
            val btn = ui.button("", Ui.Kind.LINE) {
                runCatching { startActivity(Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
            }
            addView(btn, ui.block(8))
            val show = {
                val on = PeekService.enabled(this@MainActivity)
                state.text = getString(if (on) R.string.peek_on else R.string.peek_off)
                state.setTextColor(if (on) Hud.GREEN else Hud.PAPER_2)
                btn.text = getString(if (on) R.string.peek_turn_off else R.string.peek_turn_on).uppercase() + " ›"
            }
            show()
            choices.add(show)
        }, ui.block(16))

        // (1.10.0) she uses your phone for you (ControlService.kt): only with Android's Accessibility,
        // off unless you turn it on there; never in bank apps (not in the Play version: its rules don't let an
        // app use Accessibility to act on its own)
        if (BuildConfig.PEEK) addView(ui.card(Hud.GREEN).apply {
            addView(ui.label(getString(R.string.control_title), Hud.GREEN))
            addView(ui.text(getString(R.string.control_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.text(getString(R.string.control_bank), 13f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            val state = ui.text("", 13f, Hud.PAPER, ui.mono)
            addView(state, ui.block(10))
            val btn = ui.button("", Ui.Kind.LINE) {
                runCatching { startActivity(Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
            }
            addView(btn, ui.block(8))
            val show = {
                val on = ControlService.enabled(this@MainActivity)
                state.text = getString(if (on) R.string.peek_on else R.string.peek_off)
                state.setTextColor(if (on) Hud.GREEN else Hud.PAPER_2)
                btn.text = getString(if (on) R.string.peek_turn_off else R.string.peek_turn_on).uppercase() + " ›"
            }
            show()
            choices.add(show)
        }, ui.block(16))

    }

    // (1.13.0) the community store's door: straight into the store of her Vestuario screen. big = the one at the top of
    // Personalizar (and in Novedades): a frame in yellow, a «NUEVO» tag and a bigger button, so it's hard to miss
    private fun storeCard(big: Boolean = false) = ui.card(if (big) Hud.YELLOW else Hud.CYAN, Hud.MANE).apply {
        val head = ui.row()
        head.addView(ui.label(getString(R.string.store_title), Hud.CYAN), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        if (big) head.addView(ui.text(getString(R.string.store_new), 11f, Hud.INK, ui.mono).apply {
            letterSpacing = 0.12f
            background = ui.plate(Hud.GREEN, Hud.GREEN)
            setPadding(ui.dpi(8), ui.dpi(3), ui.dpi(8), ui.dpi(3))
        })
        addView(head)
        addView(ui.text(getString(R.string.store_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        addView(ui.button(getString(R.string.store_open) + " ›", if (big) Ui.Kind.MAIN else Ui.Kind.GREEN) {
            startActivity(android.content.Intent(this@MainActivity, ClosetActivity::class.java).putExtra(ClosetActivity.EXTRA_STORE, true))
        }, ui.block(10))
    }


    // ---------- Ajustes de voz (1.11.0, Emma: "otra pantalla ajustes de voz"): everything about her voice ----------

    // (1.12.0, Emma: "ajustemos en pantallas los ajustes… ajustes de audio, y bajar la voz como botón, luego botones
    // para clave api y dentro pones lo de clave api, luego abajo ajustes avanzados… también un switch antes de esa
    // pantalla que diga VOZ LOCAL O EN LA NUBE") Ajustes de voz is a short menu now: her voice on or off, then a
    // screen for each thing (get her voice, your key, how she sounds, her ears), the cloud-or-local switch and,
    // last, the advanced screen of her local voice.
    private val voiceKids = ArrayList<View>()
    private fun voicePage(): View {
        val back = { ui.text("‹ " + getString(R.string.settings_voice_screen).uppercase(), 13f, Hud.YELLOW, ui.mono).apply {
            letterSpacing = 0.1f
            isClickable = true
            setPadding(0, ui.dpi(4), ui.dpi(16), ui.dpi(14))
            setOnClickListener { closeSub() }
        } }
        fun kid(title: Int, how: Int, build: LinearLayout.() -> Unit) = page {
            addView(back())
            addView(ui.label(getString(title)))
            addView(ui.text(getString(how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            build()
        }.let { sectionize(it) }.also { voiceKids += it }
        val getPage = kid(R.string.vs_get, R.string.vs_get_how) {
            addView(voiceGetCard().also { voiceSpots["get"] = it }, ui.block(14))
        }
        val cloudPage = kid(R.string.vs_cloud, R.string.vs_cloud_how) {
            addView(fishCard(), ui.block(14))
        }
        val livePage = kid(R.string.gl_title, R.string.gl_how) {
            addView(liveCard(), ui.block(14))
        }
        val soundPage = kid(R.string.vs_sound, R.string.vs_sound_how) {
            val inner = this
        inner.addView(ui.card(Hud.MANE).apply {
            addView(ui.label(getString(R.string.vs_sound)))
            val store = Store(this@MainActivity)
            addView(secHead(getString(R.string.voice_pitch)), ui.block(10))
            addView(choice(listOf(R.string.voice_low to 0.8, R.string.voice_pace_normal to 1.0, R.string.voice_high to 1.3),
                { store.configNumber("voicePitch", 1.0) }, { a, b -> Math.abs(a - b) < 0.05 }) { CapriSettings.set(this@MainActivity, "voicePitch", it) }, ui.block(6))
            addView(secHead(getString(R.string.voice_rate)), ui.block(14))
            addView(choice(listOf(R.string.voice_slower to 0.85, R.string.voice_pace_normal to 1.0, R.string.voice_faster to 1.2),
                { store.configNumber("voiceRate", 1.0) }, { a, b -> Math.abs(a - b) < 0.05 }) { CapriSettings.set(this@MainActivity, "voiceRate", it) }, ui.block(6))
            // her accent in the language she speaks (1.9.0): Mexico or Spain, the US or Britain, Brazil or Portugal…
            val lang = Lang.current(this@MainActivity)
            Ears.ACCENTS[lang]?.let { accents ->
                addView(secHead(getString(R.string.voice_accent)), ui.block(14))
                addView(ui.text(getString(R.string.voice_accent_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                for (row in accents.chunked(3)) {
                    addView(choiceText(row.map { (tag, label) -> getString(label) to tag },
                        { store.configString("voiceAccent_$lang") ?: accents[0].first }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "voiceAccent_$lang", it) }, ui.block(6))
                }
            }
            // (1.12.0, community: "aparece otra voz de IA diferente") which of the phone's voices she uses when it's the
            // phone's voice: you hear each one and keep the one closest to her
            addView(secHead(getString(R.string.voice_phone)), ui.block(14))
            addView(ui.text(getString(R.string.voice_phone_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(ui.button(getString(R.string.voice_phone_pick) + " ›", Ui.Kind.LINE) { pickPhoneVoice() }, ui.block(8))
        }, ui.block(14))

        }
        val earsPage = kid(R.string.vs_ears, R.string.vs_ears_how) {
        addView(ui.card(Hud.MANE).apply {
            addView(ui.label(getString(R.string.settings_voice)))
            voiceText = ui.text("", 17f, Hud.PAPER, ui.head)
            addView(voiceText, ui.block(6))
            // what her ears are doing right now (listening, what they heard, why not)
            voiceState = ui.text("", 12f, Hud.YELLOW, ui.mono).apply { setLineSpacing(0f, 1.15f) }
            addView(voiceState, ui.block(6))
            addView(ui.text(getString(R.string.settings_voice_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            voiceBtn = ui.button("", Ui.Kind.GREEN) { toggleVoice() }
            addView(voiceBtn, ui.block(12))
            // (1.12.0) her passive ears ("Oye Capri"): their small model, downloaded once per language
            addView(secHead(getString(R.string.ears_passive)), ui.block(16))
            addView(ui.text(getString(R.string.ears_passive_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            passiveState = ui.text("", 12f, Hud.YELLOW, ui.mono)
            addView(passiveState, ui.block(6))
            passiveBtn = ui.button(getString(R.string.ears_passive_get), Ui.Kind.GREEN) {
                WakeWord.Models.fetch(this@MainActivity, Lang.current(this@MainActivity), anyNetwork = true) { CapriService.current?.ears?.update(); showVoice() }
                showVoice()
            }
            addView(passiveBtn, ui.block(8))
            // Selección del motor, independiente del permiso de escucha.
            addView(secHead(getString(R.string.neural_ears_title)), ui.block(16))
            addView(ui.text(getString(R.string.neural_ears_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf("Parakeet" to ModelPacks.Id.PARAKEET, "Whisper Base" to ModelPacks.Id.WHISPER),
                { Ears2.selected(this@MainActivity) }, { a, b -> a == b }) { pack ->
                if (!Ears2.busy()) {
                    Ears2.select(this@MainActivity, pack == ModelPacks.Id.WHISPER)
                    CapriService.current?.ears?.restartPassive()
                    if (Ears2.wanted(this@MainActivity) && !Ears2.installedAll(this@MainActivity)) {
                        Ears2.download(this@MainActivity, anyNetwork = false) { CapriService.current?.ears?.restartPassive() }
                    }
                }
                showNeural()
            }, ui.block(6))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Ears2.wanted(this@MainActivity) }, { a, b -> a == b }) { on ->
                CapriSettings.set(this@MainActivity, "ears2", on)
                CapriService.current?.ears?.restartPassive()
                if (on && !Ears2.installedAll(this@MainActivity)) {
                    Toast.makeText(this@MainActivity, getString(R.string.neural_ears_size_toast, ears2Mb()), Toast.LENGTH_LONG).show()
                    Ears2.download(this@MainActivity, anyNetwork = false) { CapriService.current?.ears?.restartPassive() }
                }
                showNeural()
            }, ui.block(6))
            neuralState = ui.text("", 12f, Hud.YELLOW, ui.mono).apply { setLineSpacing(0f, 1.15f) }
            addView(neuralState, ui.block(6))
            neuralBtn = ui.button(getString(R.string.neural_ears_download_now), Ui.Kind.GREEN) {
                // pressing it is the opt-in: the switch turns on with it
                CapriSettings.set(this@MainActivity, "ears2", true)
                CapriService.current?.ears?.restartPassive()
                Ears2.download(this@MainActivity, anyNetwork = true) { CapriService.current?.ears?.restartPassive(); showNeural() }
                choices.forEach { it() }
                showNeural()
            }
            addView(neuralBtn, ui.block(8))
            neuralDelete = ui.button(getString(R.string.neural_ears_delete), Ui.Kind.LINE) {
                CapriSettings.set(this@MainActivity, "ears2", false)
                ModelPacks.Id.values().forEach { ModelPacks.delete(this@MainActivity, it) }
                CapriService.current?.ears?.restartPassive()
                choices.forEach { it() }
                showNeural()
            }
            addView(neuralDelete, ui.block(8))
            // (1.12.0) only your voice: her name in someone else's voice is ignored (VoiceId.kt, with her passive ears)
            addView(secHead(getString(R.string.ears_onlyme)), ui.block(16))
            addView(ui.text(getString(R.string.ears_onlyme_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(ui.text(getString(R.string.ears_onlyme_warning), 12f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val onlyState = ui.text("", 12f, Hud.YELLOW, ui.mono)
            val showOnly = {
                val n = VoiceId.learned(this@MainActivity)
                onlyState.text = if (!VoiceId.enabled(this@MainActivity)) "" else if (n >= 3) getString(R.string.ears_onlyme_ready) else getString(R.string.ears_onlyme_learning, n, 3)
                onlyState.visibility = if (onlyState.text.isEmpty()) View.GONE else View.VISIBLE
            }
            addView(choiceText(listOf(getString(R.string.on) to true, getString(R.string.off) to false),
                { VoiceId.enabled(this@MainActivity) }, { a, b -> a == b }) { VoiceId.setEnabled(this@MainActivity, it); showOnly() }, ui.block(6))
            addView(onlyState, ui.block(6))
            addView(ui.button(getString(R.string.ears_onlyme_forget), Ui.Kind.LINE) {
                VoiceId.forget(this@MainActivity); showOnly()
                Toast.makeText(this@MainActivity, R.string.ears_onlyme_forgot, Toast.LENGTH_LONG).show()
            }, ui.block(8))
            showOnly()
            choices.add(showOnly)
            // (1.13.0) the same voiceprint on your other phones, through your account (off unless you turn it on)
            addView(secHead(getString(R.string.ears_sync)), ui.block(12))
            addView(ui.text(getString(R.string.ears_sync_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf(getString(R.string.on) to true, getString(R.string.off) to false),
                { VoiceId.sync(this@MainActivity) }, { a, b -> a == b }) { VoiceId.setSync(this@MainActivity, it) }, ui.block(6))
            // (1.13.0) which microphone her ears use: automatic, the phone's, or the headset's
            addView(secHead(getString(R.string.ears_route)), ui.block(16))
            addView(ui.text(getString(R.string.ears_route_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val routeRow = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.VERTICAL }
            lateinit var fillRoute: () -> Unit
            lateinit var fillMics: () -> Unit
            fillRoute = {
                routeRow.removeAllViews()
                routeRow.addView(choiceText(listOf(getString(R.string.ears_route_auto) to "auto", getString(R.string.ears_route_phone) to "phone", getString(R.string.ears_route_headset) to "headset"),
                    { AudioRoutes.route(this@MainActivity) }, { a, b -> a == b }) {
                    AudioRoutes.setRoute(this@MainActivity, it); CapriService.current?.ears?.update(); CapriService.current?.ears?.restartPassive(); fillMics()
                }, ui.block(0))
            }
            addView(routeRow, ui.block(6))
            // (1.17) or one concrete microphone among the connected ones (a headset, a USB mic, a car kit…)
            val micList = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.VERTICAL }
            fillMics = {
                micList.removeAllViews()
                val mics = AudioRoutes.connectedInputs(this@MainActivity).filter { it.type != android.media.AudioDeviceInfo.TYPE_BUILTIN_MIC }
                if (mics.isEmpty()) micList.addView(ui.text(getString(R.string.ears_route_devices_none), 12f, Hud.PAPER_3, ui.body), ui.block(4))
                else {
                    micList.addView(ui.text(getString(R.string.ears_route_devices), 12f, Hud.PAPER_2, ui.mono), ui.block(4))
                    mics.chunked(2).forEach { part ->
                        micList.addView(choiceText(part.map { (it.productName?.toString()?.takeIf { n -> n.isNotBlank() } ?: "USB") to AudioRoutes.deviceKey(it) },
                            { AudioRoutes.route(this@MainActivity) }, { a, b -> a == b }) {
                            AudioRoutes.setRoute(this@MainActivity, it); CapriService.current?.ears?.update(); CapriService.current?.ears?.restartPassive(); fillRoute(); fillMics()
                        }, ui.block(4))
                    }
                }
            }
            fillRoute(); fillMics()
            addView(micList, ui.block(4))
            // (1.13.0, Emma: "la salida también") where her voice comes out: automatic, the phone's speaker, or the headphones
            addView(secHead(getString(R.string.out_route)), ui.block(16))
            addView(ui.text(getString(R.string.out_route_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf(getString(R.string.ears_route_auto) to "auto", getString(R.string.ears_route_phone) to "phone", getString(R.string.ears_route_headset) to "headset"),
                { AudioRoutes.outRoute(this@MainActivity) }, { a, b -> a == b }) { AudioRoutes.setOutRoute(this@MainActivity, it) }, ui.block(6))
            addView(secHead(getString(R.string.talk_title)), ui.block(16))
            addView(ui.text(getString(R.string.talk_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Ears.conversation }, { a, b -> a == b }) { on ->
                Ears.setConversation(this@MainActivity, on)
                if (on && !Ears.conversation) Toast.makeText(this@MainActivity, R.string.talk_need, Toast.LENGTH_LONG).show()
            }, ui.block(6))
            // (1.18) conversación seguida: after a voice answer, her ears stay awake a few seconds (FollowUp.kt)
            addView(secHead(getString(R.string.followup_title)), ui.block(16))
            addView(ui.text(getString(R.string.followup_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to "off", R.string.followup_short to "short", R.string.followup_normal to "normal", R.string.followup_long to "long"),
                { Store(this@MainActivity).configString("followUp") ?: "normal" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "followUp", it) }, ui.block(6))
            // (1.18) interrumpirla hablando: a STOP or CHANGE phrase of yours while she talks (BargeIn.kt; needs the echo cancellation)
            addView(ui.row().apply {
                minimumHeight = ui.dpi(48)
                addView(ui.text(getString(R.string.bargein_title), 14f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(switchRow(true, false, { Store(this@MainActivity).configFlag("bargeIn", true) }) { on ->
                    CapriSettings.set(this@MainActivity, "bargeIn", on)
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
            }, ui.block(14))
            addView(ui.text(getString(R.string.bargein_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(0))

            // the noise around you, how you talk, how she sounds (Ears.kt reads these each time)
            val store = Store(this@MainActivity)
            addView(secHead(getString(R.string.voice_filter)), ui.block(16))
            addView(ui.text(getString(R.string.voice_filter_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(ui.text(getString(R.string.voice_filter_warning), 12f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.voice_filter_normal to "normal", R.string.voice_filter_strict to "strict", R.string.voice_filter_strictest to "strictest"),
                { store.configString("voiceFilter") ?: "normal" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "voiceFilter", it) }, ui.block(6))
            addView(ui.button(getString(R.string.voice_restore_recommended), Ui.Kind.LINE) {
                CapriSettings.set(this@MainActivity, "voiceFilter", "normal")
                CapriSettings.set(this@MainActivity, "followUp", "normal") // (1.18)
                CapriSettings.set(this@MainActivity, "bargeIn", true)
                VoiceId.setEnabled(this@MainActivity, false)
                showOnly()
                choices.forEach { it() }
                Toast.makeText(this@MainActivity, R.string.voice_restored_recommended, Toast.LENGTH_SHORT).show()
            }, ui.block(8))
            addView(secHead(getString(R.string.voice_pace)), ui.block(14))
            addView(choice(listOf(R.string.voice_pace_fast to "fast", R.string.voice_pace_normal to "normal", R.string.voice_pace_slow to "slow"),
                { store.configString("voicePace") ?: "normal" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "voicePace", it) }, ui.block(6))
            // (1.14.0) the request after her name, written by Whisper in the cloud with your own key (CloudEar.kt)
            addView(secHead(getString(R.string.cloud_ears)), ui.block(16))
            addView(ui.text(getString(R.string.cloud_ears_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { CloudEar.enabled(this@MainActivity) }, { a, b -> a == b }) { on ->
                CapriSettings.set(this@MainActivity, "cloudEars", on)
                if (on && CloudEar.service(this@MainActivity).isEmpty()) Toast.makeText(this@MainActivity, R.string.cloud_ears_nokey, Toast.LENGTH_LONG).show()
            }, ui.block(6))
            // (1.14.0) an optional local/self-hosted OpenAI-compatible voice server. The key and
            // endpoint stay in this phone; no new permission or cloud service is required.
            addView(ui.card(Hud.MANE).apply {
                addView(ui.label(getString(R.string.local_voice_api)))
                addView(ui.text(getString(R.string.local_voice_api_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(5))
                addView(ui.text(getString(R.string.assistant_consent), 13f, Hud.PAPER_2, ui.body), ui.block(6))
                addView(choice(listOf(R.string.off to false, R.string.on to true),
                    { LocalVoiceApi.active(this@MainActivity) }, { a, b -> a == b }) { on ->
                    if (!LocalVoiceApi.enable(this@MainActivity, on))
                        Toast.makeText(this@MainActivity, R.string.assistant_consent, Toast.LENGTH_LONG).show()
                }, ui.block(6))
                val endpoint = ui.field(getString(R.string.local_voice_url_hint)).apply { setText(LocalVoiceApi.url(this@MainActivity)); inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI }
                val model = ui.field(getString(R.string.local_voice_model_hint)).apply { setText(LocalVoiceApi.model(this@MainActivity)) }
                val key = ui.field(getString(R.string.local_voice_key_hint)).apply { setText(LocalVoiceApi.key(this@MainActivity)); inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD }
                // No llevar la clave guardada a otro servidor al editar la URL.
                endpoint.addTextChangedListener(object : android.text.TextWatcher {
                    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
                    override fun afterTextChanged(s: android.text.Editable?) { key.setText("") }
                })
                addView(endpoint, ui.block(7)); addView(model, ui.block(7)); addView(key, ui.block(7))
                addView(ui.button(getString(R.string.local_voice_save), Ui.Kind.GREEN) {
                    if (!LocalVoiceApi.save(this@MainActivity, endpoint.text.toString(), model.text.toString(), key.text.toString())) Toast.makeText(this@MainActivity, R.string.local_voice_bad_url, Toast.LENGTH_LONG).show()
                    else Toast.makeText(this@MainActivity, R.string.local_voice_saved, Toast.LENGTH_SHORT).show()
                }, ui.block(7))
                addView(ui.button(getString(R.string.local_voice_test), Ui.Kind.LINE) {
                    if (!LocalVoiceApi.save(this@MainActivity, endpoint.text.toString(), model.text.toString(), key.text.toString())) { Toast.makeText(this@MainActivity, R.string.local_voice_bad_url, Toast.LENGTH_LONG).show(); return@button }
                    Threads.make { val why = LocalVoiceApi.test(this@MainActivity); runOnUiThread { Toast.makeText(this@MainActivity, why ?: getString(R.string.local_voice_ok), Toast.LENGTH_LONG).show() } }.start()
                }, ui.block(7))
            }, ui.block(14))
        }, ui.block(16))

        }
        val advPage = kid(R.string.vs_adv, R.string.vs_adv_how) {
        // (1.11.0) Capri Voice V8 (CapriVoice.kt): her recorded voice, phrase by phrase, offline; optional
        // packs per language. Here with the rest of her voice, not on a screen of its own.
        addView(ui.card(Hud.MANE).apply {
            addView(ui.label(getString(R.string.cv_title)))
            val store = Store(this@MainActivity)
            addView(ui.text(getString(R.string.cv_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val engineState = ui.text(getString(R.string.cv_engine_state), 12f, Hud.PAPER_2, ui.mono)
            addView(engineState, ui.block(8))
            addView(secHead(getString(R.string.cv_clips)), ui.block(12))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { store.configFlag("voiceClips", true) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "voiceClips", it) }, ui.block(6))
            // (1.17, «Capri habla más (tú eliges cuánto)») how often she says her phrases: Less / Normal / More (voicelines-core.js)
            addView(secHead(getString(R.string.cv_talk)), ui.block(14))
            addView(choice(listOf(R.string.cv_talk_low to "low", R.string.cv_talk_normal to "normal", R.string.cv_talk_high to "high"),
                { store.configString("talk") ?: "normal" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "talk", it) }, ui.block(6))
            addView(ui.text(getString(R.string.cv_talk_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            // (V8.5) how she trades fidelity for performance. Every mode only picks among engines that really
            // work here; none switches her identity behind your back (an experimental engine is only used if
            // you choose it yourself, in Custom).
            addView(secHead(getString(R.string.cv_mode)), ui.block(14))
            addView(choice(listOf(R.string.cv_mode_auto to "automatic", R.string.cv_mode_light to "light", R.string.cv_mode_balanced to "balanced"),
                { store.configString("voiceMode") ?: "automatic" }, { a, b -> a == b }) { setVoiceMode(it) }, ui.block(6))
            addView(choice(listOf(R.string.cv_mode_fidelity to "fidelity", R.string.cv_mode_custom to "custom"),
                { store.configString("voiceMode") ?: "automatic" }, { a, b -> a == b }) { setVoiceMode(it) }, ui.block(4))
            val why = ui.text("", 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
            addView(why, ui.block(6))
            addView(secHead(getString(R.string.cv_answers)), ui.block(14))
            addView(ui.text(getString(R.string.cv_answers_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.cv_engine_system to "system", R.string.cv_engine_neural to CapriNeural.ID, R.string.cv_engine_text to "text"),
                { CapriVoice.engine(this@MainActivity) }, { a, b -> a == b }) { pickEngine(it) }.also { voiceSpots["answers"] = it }, ui.block(6))
            val showWhy = {
                val lang = CapriVoice.voiceLang(Lang.current(this@MainActivity)) ?: "es-MX"
                why.text = getString(when (store.configString("voiceMode") ?: "automatic") {
                    "fidelity" -> R.string.cv_why_fidelity
                    "custom" -> if (CapriVoice.engine(this@MainActivity) == CapriNeural.ID) R.string.cv_why_custom_neural else R.string.cv_why_custom
                    "light" -> R.string.cv_why_light
                    else -> R.string.cv_why_auto
                }) + "\n" + getString(R.string.cv_neural_now, neuralStatus(lang))
            }
            showWhy()
            choices.add(showWhy)
            addView(secHead(getString(R.string.cv_volume)), ui.block(14))
            addView(choice(listOf(R.string.cv_vol_low to 0.5, R.string.cv_vol_mid to 0.8, R.string.cv_vol_high to 1.0),
                { store.configNumber("voiceClipVolume", 1.0) }, { a, b -> Math.abs(a - b) < 0.05 }) { CapriSettings.set(this@MainActivity, "voiceClipVolume", it) }, ui.block(6))
            addView(secHead(getString(R.string.cv_speed)), ui.block(14))
            addView(choice(listOf(R.string.voice_slower to 0.9, R.string.voice_pace_normal to 1.0, R.string.voice_faster to 1.1),
                { store.configNumber("voiceClipSpeed", 1.0) }, { a, b -> Math.abs(a - b) < 0.05 }) { CapriSettings.set(this@MainActivity, "voiceClipSpeed", it) }, ui.block(6))
            addView(ui.text(getString(R.string.cv_signature), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(10))
            addView(ui.button(getString(R.string.cv_test), Ui.Kind.LINE) { testVoice() }.also { voiceSpots["test"] = it }, ui.block(10))

            // (1.11.0) her engines for new answers: each precision added or removed on its own (Emma: "que el usuario
            // pueda eliminar o añadir de nuestras opciones, cada una con mayor o menor fidelidad")
            addView(secHead(getString(R.string.cv_engines)).also { voiceSpots["engines"] = it }, ui.block(16))
            addView(ui.text(getString(R.string.cv_engines_how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(ui.text("", 13f, Hud.YELLOW, ui.mono).apply { visibility = View.GONE; dlViews += this }, ui.block(6))
            addView(ui.text(getString(R.string.voice_auto_space_how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            addView(ui.button(getString(R.string.voice_auto_space), Ui.Kind.LINE) {
                val selected = if (CapriNeural.unsupported() == null) CapriNeural.recommended(this@MainActivity) else null
                if (selected == null) Toast.makeText(this@MainActivity, getString(R.string.voice_auto_space_none), Toast.LENGTH_LONG).show()
                else {
                    val label = getString(when (selected.id) { "q4" -> R.string.cv_var_q4; "q8" -> R.string.cv_var_q8; else -> R.string.cv_var_bf16 })
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setMessage(getString(R.string.voice_auto_space_confirm, label, android.text.format.Formatter.formatFileSize(this@MainActivity, selected.bytes)))
                        .setNegativeButton(android.R.string.cancel, null)
                        .setPositiveButton(android.R.string.ok) { _, _ ->
                            fun select() { CapriSettings.set(this@MainActivity, "voiceNeuralModel", selected.id); CapriNeural.release("variant"); choices.forEach { it() } }
                            voiceJob(getString(R.string.dl_engine, label)) { done ->
                                fun finishModel(err: String?) {
                                    if (err != null) done(err)
                                    else if (!CapriNeural.profileInstalled(this@MainActivity, "es-MX") || !CapriNeural.profileInstalled(this@MainActivity, "en-US"))
                                        CapriNeural.downloadProfiles(this@MainActivity) { profileErr -> if (profileErr == null) select(); done(profileErr) }
                                    else { select(); done(null) }
                                }
                                if (CapriNeural.installed(this@MainActivity, selected)) finishModel(null)
                                else CapriNeural.download(this@MainActivity, selected, ::finishModel)
                            }
                        }.show()
                }
            }, ui.block(8))
            for (v in CapriNeural.VARIANTS) {
                val line = ui.text("", 14f, Hud.PAPER, ui.head)
                val note = ui.text("", 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
                addView(line, ui.block(12)); addView(note, ui.block(2))
                val row = ui.row()
                val lpv = { LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) } }
                val add = ui.button(getString(R.string.cv_var_add), Ui.Kind.LINE) {
                    when {
                        CapriNeural.unsupported() != null -> Toast.makeText(this@MainActivity, neuralStatus("es-MX"), Toast.LENGTH_LONG).show()
                        !CapriNeural.fits(this@MainActivity, v) -> Toast.makeText(this@MainActivity, getString(R.string.cv_var_nofit_ram, v.ramGb), Toast.LENGTH_LONG).show()
                        else -> voiceJob(getString(R.string.dl_engine, getString(when (v.id) { "q4" -> R.string.cv_var_q4; "q8" -> R.string.cv_var_q8; else -> R.string.cv_var_bf16 }))) { d ->
                            // (1.12.0, community: "instalo los archivos de voz pero no los reproduce") the engine alone isn't her
                            // voice: her profiles come right after it, or she kept speaking in the phone's voice
                            CapriNeural.download(this@MainActivity, v) { err ->
                                if (err == null && (!CapriNeural.profileInstalled(this@MainActivity, "es-MX") || !CapriNeural.profileInstalled(this@MainActivity, "en-US")))
                                    CapriNeural.downloadProfiles(this@MainActivity, d) else d(err)
                            }
                        }
                    }
                }
                val use = ui.button(getString(R.string.cv_var_use), Ui.Kind.LINE) {
                    CapriSettings.set(this@MainActivity, "voiceNeuralModel", v.id); CapriNeural.release("variant"); choices.forEach { it() }
                }
                val drop = ui.button(getString(R.string.cv_remove), Ui.Kind.LINE) { voiceJob { CapriNeural.remove(this@MainActivity, v.id, it) } }
                row.addView(add, lpv()); row.addView(use, lpv()); row.addView(drop, lpv())
                addView(row, ui.block(6))
                val showV = {
                    val have = CapriNeural.installed(this@MainActivity, v)
                    val inUse = have && CapriNeural.variant(this@MainActivity)?.id == v.id
                    val fmt = android.text.format.Formatter.formatShortFileSize(this@MainActivity, v.bytes)
                    line.text = getString(R.string.cv_var_line, getString(when (v.id) { "q4" -> R.string.cv_var_q4; "q8" -> R.string.cv_var_q8; else -> R.string.cv_var_bf16 }), fmt)
                    line.setTextColor(if (inUse) Hud.GREEN else if (have) Hud.PAPER else Hud.PAPER_2)
                    note.text = getString(when (v.id) { "q4" -> R.string.cv_fid_light; "q8" -> R.string.cv_fid_high; else -> R.string.cv_fid_max }) + " · " + (when {
                        inUse -> R.string.cv_var_inuse
                        have -> R.string.cv_var_installed
                        else -> 0
                    }).let { if (it != 0) getString(it) else when {
                        CapriNeural.unsupported() != null -> neuralStatus("es-MX")
                        !CapriNeural.fits(this@MainActivity, v) -> getString(R.string.cv_var_nofit_ram, v.ramGb)
                        else -> getString(R.string.cv_var_missing)
                    } }
                    add.visibility = if (have) View.GONE else View.VISIBLE
                    use.visibility = if (have && !inUse) View.VISIBLE else View.GONE
                    drop.visibility = if (have) View.VISIBLE else View.GONE
                }
                showV()
                choices.add(showV)
            }

            // (1.11.3, Emma: "de la voz elimina lo de comparar voces") no A/B here any more: «Probar su voz» is the test
            val lpw = { LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) } }

            // advanced: the neural engine itself, its files and its limits
            val advanced = ui.col().apply { visibility = View.GONE }
            addView(ui.button(getString(R.string.cv_advanced), Ui.Kind.LINE) {
                advanced.visibility = if (advanced.visibility == View.VISIBLE) View.GONE else View.VISIBLE
            }, ui.block(14))
            addView(advanced)
            advanced.apply {
                addView(secHead(getString(R.string.cv_neural_title)), ui.block(10))
                addView(ui.text(getString(R.string.cv_neural_how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                val nState = ui.text("", 12f, Hud.PAPER, ui.mono)
                addView(nState, ui.block(8))
                val r1 = ui.row(); val r2 = ui.row(); val r3 = ui.row()
                r1.addView(ui.button(getString(R.string.cv_neural_download_profile), Ui.Kind.LINE) { voiceJob(getString(R.string.dl_voice)) { CapriNeural.downloadProfiles(this@MainActivity, it) } }, lpw())
                r1.addView(ui.button(getString(R.string.cv_neural_import), Ui.Kind.LINE) { pickFile(PICK_MODEL) }, lpw())
                r2.addView(ui.button(getString(R.string.cv_neural_profile), Ui.Kind.LINE) { pickFile(PICK_PROFILE) }, lpw())
                r2.addView(ui.button(getString(R.string.cv_verify), Ui.Kind.LINE) { voiceJob { CapriNeural.verify(this@MainActivity, it) } }, lpw())
                r3.addView(ui.button(getString(R.string.cv_neural_cancel), Ui.Kind.LINE) { CapriNeural.cancelDownload() }, lpw())
                r3.addView(ui.button(getString(R.string.cv_neural_rm_profile), Ui.Kind.LINE) { voiceJob { CapriNeural.remove(this@MainActivity, "profile", it) } }, lpw())
                addView(r1, ui.block(6)); addView(r2, ui.block(4)); addView(r3, ui.block(4))
                addView(ui.text(getString(R.string.cv_dsp), 13f, Hud.PAPER, ui.head), ui.block(12))
                addView(choice(listOf(R.string.off to false, R.string.on to true), { store.configFlag("voiceDsp", true) }, { a, b -> a == b }) {
                    CapriSettings.set(this@MainActivity, "voiceDsp", it) }, ui.block(4))
                addView(ui.text(getString(R.string.cv_threads), 13f, Hud.PAPER, ui.head), ui.block(12))
                addView(choiceText(listOf(getString(R.string.cv_auto) to 0.0, "2" to 2.0, "4" to 4.0, "6" to 6.0), { store.configNumber("voiceThreads", 0.0) }, { a, b -> a == b }) {
                    CapriSettings.set(this@MainActivity, "voiceThreads", it); CapriNeural.release("threads") }, ui.block(4))
                addView(ui.text(getString(R.string.cv_unload), 13f, Hud.PAPER, ui.head), ui.block(12))
                addView(choiceText(listOf("2 min" to 2.0, "5 min" to 5.0, "10 min" to 10.0, "15 min" to 15.0), { store.configNumber("voiceUnloadMin", CapriNeural.unloadDefault(this@MainActivity)) }, { a, b -> a == b }) {
                    CapriSettings.set(this@MainActivity, "voiceUnloadMin", it) }, ui.block(4))
                addView(ui.text(getString(R.string.cv_fallback), 13f, Hud.PAPER, ui.head), ui.block(12))
                addView(choice(listOf(R.string.cv_engine_text to "text", R.string.cv_engine_system to "system"), { store.configString("voiceFallback") ?: "text" }, { a, b -> a == b }) {
                    CapriSettings.set(this@MainActivity, "voiceFallback", it) }, ui.block(4))
                val showN = {
                    val h = CapriNeural.hardware(this@MainActivity)
                    val fmt = { b: Long -> android.text.format.Formatter.formatShortFileSize(this@MainActivity, b) }
                    val m = CapriNeural.metrics
                    nState.text = buildString {
                        append("es-MX: ").append(neuralStatus("es-MX")).append('\n')
                        append("en-US: ").append(neuralStatus("en-US")).append('\n')
                        append(getString(R.string.cv_hw, h.optInt("api"), h.optJSONArray("abis")?.optString(0) ?: "?", h.optInt("cores"),
                            fmt(h.optLong("ramFree")), fmt(h.optLong("ramTotal")), fmt(h.optLong("disk"))))
                        if (m.has("generationMs")) append('\n').append(getString(R.string.cv_metrics, m.optString("lang"), m.optLong("loadMs"),
                            m.optLong("firstAudioMs"), m.optDouble("rtf", 0.0), fmt(m.optLong("pssPeakBytes"))))
                        if (CapriNeural.busy.isNotEmpty()) append('\n').append(getString(R.string.cv_busy))
                            .append(CapriNeural.progress.takeIf { it >= 0 }?.let { " ${(it * 100).toInt()}%" } ?: "")
                        append('\n').append(getString(R.string.cv_storage, fmt(CapriNeural.bytes(this@MainActivity))))
                        if (CapriNeural.lastFallback.isNotEmpty()) append('\n').append(getString(R.string.cv_last_fallback, CapriNeural.lastFallback))
                    }
                }
                showN()
                choices.add(showN)
            }

            // her packs, one per language: installed or not, its version, and what to do with it
            addView(ui.text(getString(R.string.cv_private), 12f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(14))
            val storage = ui.text("", 12f, Hud.PAPER_2, ui.mono)
            for (pack in CapriVoice.PACKS) {
                val name = getString(if (pack.lang == "es-MX") R.string.cv_lang_es else R.string.cv_lang_en)
                val line = ui.text("", 14f, Hud.PAPER, ui.head)
                addView(line, ui.block(12))
                val row1 = ui.row()
                val row2 = ui.row()
                val lp = { LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) } }
                row1.addView(ui.button(getString(R.string.cv_install), Ui.Kind.LINE) {
                    runCatching {
                        @Suppress("DEPRECATION")
                        startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/zip", "application/octet-stream")), PICK_VOICE)
                    }
                }, lp())
                row1.addView(ui.button(getString(R.string.cv_download), Ui.Kind.LINE) {
                    voiceJob(getString(R.string.dl_voice)) { done -> CapriVoice.download(this@MainActivity, pack.lang, done) }
                }, lp())
                row2.addView(ui.button(getString(R.string.cv_verify), Ui.Kind.LINE) { voiceJob { CapriVoice.verify(this@MainActivity, pack.lang, it) } }, lp())
                row2.addView(ui.button(getString(R.string.cv_repair), Ui.Kind.LINE) { voiceJob { CapriVoice.repair(this@MainActivity, pack.lang, it) } }, lp())
                // (1.17, Emma) her phrases are no longer optional: no «Quitar»; they update on their own and here only when you ask
                addView(row1, ui.block(6))
                addView(row2, ui.block(4))
                val show = {
                    val lib = CapriVoice.installed(pack.lang)
                    line.text = if (lib != null) getString(R.string.cv_installed, name, pack.version, lib.listClips().size) else getString(R.string.cv_missing, name)
                    line.setTextColor(if (lib != null) Hud.GREEN else Hud.PAPER_2)
                    row2.visibility = if (lib != null) View.VISIBLE else View.GONE
                }
                show()
                choices.add(show)
            }
            addView(storage, ui.block(10))
            val showStorage = {
                val busy = CapriVoice.busy
                storage.text = if (busy.isNotEmpty()) getString(R.string.cv_busy) + (CapriVoice.progress.takeIf { it >= 0 }?.let { " ${(it * 100).toInt()}%" } ?: "")
                else getString(R.string.cv_storage, android.text.format.Formatter.formatShortFileSize(this@MainActivity, CapriVoice.bytes(this@MainActivity)))
            }
            showStorage()
            choices.add(showStorage)
        }, ui.block(16))
        }
        for (k in listOf("answers", "test", "engines")) spotPage[k] = advPage
        spotPage["get"] = getPage
        return page {
            addView(backRow())
            addView(ui.label(getString(R.string.settings_voice_screen)))
            addView(ui.text(getString(R.string.settings_voice_screen_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(ui.button(getString(R.string.vt_open), Ui.Kind.LINE) { voiceTutorial() }, ui.block(12))
        // how she sounds: her voice's pitch and speed, her accent (Ears.kt reads these each time)
        addView(ui.card(Hud.MANE).apply {
            addView(ui.label(getString(R.string.settings_her_voice)))
            val store = Store(this@MainActivity)
            // (1.17) two lines, each with its switch right there; the longer explanation is one small line under the name
            fun switchLine(title: Int, how: Int, key: String, top: Int) {
                addView(ui.row().apply {
                    minimumHeight = ui.dpi(48)
                    // (1.17) a long title (other languages too) keeps a gap before the ACTIVADO label instead of touching it
                    addView(ui.text(getString(title), 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(14) })
                    addView(switchRow(true, false, { store.configFlag(key, true) }) { CapriSettings.set(this@MainActivity, key, it) }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
                }, ui.block(top))
                addView(ui.text(getString(how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f); maxLines = 3 }, ui.block(0))
            }
            switchLine(R.string.voice_speak, R.string.voice_speak_how, "speak", 6)
            switchLine(R.string.voice_speak_chat, R.string.voice_speak_chat_how, "speakChat", 10)
        }, ui.block(16))
            addView(entry("spark", Hud.YELLOW, R.string.vs_get, R.string.vs_get_how) { openSub(getPage) }, ui.block(10))
            addView(entry("globe", Hud.CYAN, R.string.vs_cloud, R.string.vs_cloud_how) { openSub(cloudPage) }, ui.block(10))
            addView(entry("mic", Hud.YELLOW, R.string.gl_title, R.string.gl_short) { openSub(livePage) }, ui.block(10))
            addView(entry("mic", Hud.MANE, R.string.vs_sound, R.string.vs_sound_how) { openSub(soundPage) }, ui.block(10))
            addView(entry("person", Hud.GREEN, R.string.vs_ears, R.string.vs_ears_how) { openSub(earsPage) }, ui.block(10))
            // the switch before the advanced screen: her answers in the cloud (Fish, your key) or here on the phone
            // (Emma: "el de avanzados solo debe verse al seleccionar local")
            val adv = entry("eye", Hud.MANE, R.string.vs_adv, R.string.vs_adv_how) { openSub(advPage) }
            addView(ui.card(Hud.YELLOW).apply {
                addView(ui.label(getString(R.string.vs_where)))
                addView(ui.text(getString(R.string.vs_where_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                val state = ui.text("", 12f, Hud.YELLOW, ui.mono).apply { setLineSpacing(0f, 1.15f) }
                val draw = {
                    val cloud = Store(this@MainActivity).configFlag("voiceCloud", true)
                    adv.visibility = if (cloud) View.GONE else View.VISIBLE
                    state.text = getString(when {
                        cloud && !FishVoice.hasKey(this@MainActivity) -> R.string.vs_where_nokey
                        cloud -> R.string.vs_where_cloud_on
                        else -> R.string.vs_where_local_on
                    })
                }
                addView(choice(listOf(R.string.vs_local to false, R.string.vs_cloud_short to true),
                    { Store(this@MainActivity).configFlag("voiceCloud", true) }, { a, b -> a == b }) {
                    CapriSettings.set(this@MainActivity, "voiceCloud", it); draw()
                    if (it && !FishVoice.hasKey(this@MainActivity)) openSub(cloudPage)
                }, ui.block(8))
                addView(state, ui.block(6))
                draw()
                choices.add(draw)
            }, ui.block(14))
            addView(adv, ui.block(10))
        }
    }

    // (1.12.0) Fish Audio: her voice in the cloud (FishVoice.kt). Your key stays on this phone, sealed.
    private fun fishCard(): LinearLayout = ui.card(Hud.MANE).apply {
        addView(ui.label(getString(R.string.fish_title)))
        val how = ui.text("", 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
        addView(how, ui.block(4))
        // (1.13.0, Emma: "lo de ElevenLabs") which cloud service: Fish Audio (her own voice) or ElevenLabs (a voice of your account)
        addView(ui.text(getString(R.string.cloud_service), 14f, Hud.PAPER, ui.head), ui.block(8))
        val state = ui.text("", 12f, Hud.PAPER_2, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        lateinit var redraw: () -> Unit
        addView(choiceText(listOf("Fish Audio" to "fish", "ElevenLabs" to FishVoice.ELEVEN),
            { FishVoice.provider(this@MainActivity) }, { a, b -> a == b }) { FishVoice.setProvider(this@MainActivity, it); redraw() }, ui.block(4))
        addView(state, ui.block(8))
        val buttons = ui.col()
        addView(buttons, ui.block(4))
        fun draw() {
            val lang = Lang.current(this@MainActivity)
            val eleven = FishVoice.provider(this@MainActivity) == FishVoice.ELEVEN
            how.text = getString(if (eleven) R.string.eleven_how else R.string.fish_how)
            state.text = when {
                !FishVoice.hasKey(this@MainActivity) -> getString(R.string.fish_state_none)
                !FishVoice.on(this@MainActivity) -> getString(R.string.fish_state_off)
                FishVoice.voiceFor(this@MainActivity, lang).isEmpty() -> getString(if (eleven) R.string.eleven_state_novoice else R.string.fish_state_novoice)
                else -> getString(R.string.fish_state_on) + if (FishVoice.customVoice(this@MainActivity).isNotEmpty()) " · " + getString(R.string.fish_custom_on)
                    else if (!eleven && !FishVoice.hasCapri(lang)) " · " + getString(R.string.fish_other_lang) else ""
            }
            buttons.removeAllViews()
            if (!FishVoice.hasKey(this@MainActivity)) {
                buttons.addView(ui.button(getString(R.string.fish_key), Ui.Kind.GREEN) { fishKeyDialog { draw() } }, ui.block(4))
                buttons.addView(ui.button(getString(R.string.fish_get_key) + " ↗", Ui.Kind.LINE) {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(if (eleven) "https://elevenlabs.io/app/settings/api-keys" else "https://fish.audio/app/api-keys/"))) }
                }, ui.block(8))
                return
            }
            buttons.addView(choice(listOf(R.string.off to false, R.string.on to true),
                { FishVoice.on(this@MainActivity) }, { a, b -> a == b }) { FishVoice.setOn(this@MainActivity, it); draw() }, ui.block(4))
            // (1.12.0, Emma: "que deje seleccionar con cuál modelo") the free one, or Pro with your credit (Fish only)
            if (!eleven) {
                buttons.addView(ui.text(getString(R.string.fish_model), 14f, Hud.PAPER, ui.head), ui.block(10))
                buttons.addView(choice(listOf(R.string.fish_model_free to FishVoice.FREE, R.string.fish_model_pro to "s2.1-pro"),
                    { FishVoice.model(this@MainActivity) }, { a, b -> a == b }) { FishVoice.setModel(this@MainActivity, it); draw() }, ui.block(4))
            }
            buttons.addView(ui.button(getString(R.string.fish_test) + " ▶", Ui.Kind.GREEN) {
                val ears = CapriService.current?.ears ?: return@button Toast.makeText(this@MainActivity, R.string.fish_test_off, Toast.LENGTH_LONG).show()
                ears.say(getString(R.string.voice_phone_sample), Lang.current(this@MainActivity), org.json.JSONObject().put("id", "fish-test").put("kind", "test").put("engine", FishVoice.ID))
            }, ui.block(8))
            buttons.addView(ui.button(getString(if (eleven) R.string.eleven_voice else R.string.fish_voice) + " ›", Ui.Kind.LINE) { fishVoiceDialog { draw() } }, ui.block(8))
            buttons.addView(ui.button(getString(R.string.fish_forget), Ui.Kind.LINE) { FishVoice.forget(this@MainActivity); draw() }, ui.block(8))
        }
        redraw = { draw() }
        draw()
    }

    // (1.13.0) GPT Live: talk in real time with OpenAI's Realtime API and your own key (GptLive.kt)
    private fun liveCard(): LinearLayout = ui.card(Hud.MANE).apply {
        addView(ui.label(getString(R.string.gl_title)))
        addView(ui.text(getString(R.string.gl_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val state = ui.text("", 12f, Hud.PAPER_2, ui.mono)
        addView(state, ui.block(8))
        val buttons = ui.col()
        addView(buttons, ui.block(4))
        fun draw() {
            state.text = getString(when {
                GptLive.running -> R.string.gl_state_on
                GptLive.hasKey(this@MainActivity) -> R.string.gl_state_ready
                else -> R.string.gl_state_none
            })
            buttons.removeAllViews()
            if (!GptLive.hasKey(this@MainActivity)) {
                buttons.addView(ui.button(getString(R.string.gl_key), Ui.Kind.GREEN) {
                    val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
                    val key = ui.field("sk-…", secret = true)
                    box.addView(ui.withPaste(key), ui.block(4))
                    android.app.AlertDialog.Builder(this@MainActivity).setTitle(R.string.gl_key).setView(box)
                        .setPositiveButton(android.R.string.ok) { _, _ ->
                            val why = GptLive.setKey(this@MainActivity, key.text.toString())
                            Toast.makeText(this@MainActivity, if (why == null) R.string.gl_key_ok else R.string.gl_key_bad, Toast.LENGTH_LONG).show()
                            draw()
                        }.setNegativeButton(android.R.string.cancel, null).show()
                }, ui.block(4))
                buttons.addView(ui.button(getString(R.string.fish_get_key) + " ↗", Ui.Kind.LINE) {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://platform.openai.com/api-keys"))) }
                }, ui.block(8))
                return
            }
            buttons.addView(ui.button(getString(if (GptLive.running) R.string.gl_stop else R.string.gl_start), Ui.Kind.GREEN) {
                val svc = CapriService.current
                if (svc == null) { Toast.makeText(this@MainActivity, R.string.gl_no_service, Toast.LENGTH_LONG).show(); return@button }
                if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    Permissions.ask(this@MainActivity, android.Manifest.permission.RECORD_AUDIO, 4716)
                    return@button
                }
                GptLive.toggle(svc)
                window.decorView.postDelayed({ draw() }, 700)
            }, ui.block(4))
            buttons.addView(ui.text(getString(R.string.gl_voice), 14f, Hud.PAPER, ui.head), ui.block(10))
            for (row in GptLive.VOICES.chunked(3))
                buttons.addView(choiceText(row.map { it.replaceFirstChar { c -> c.uppercase() } to it },
                    { GptLive.voice(this@MainActivity) }, { a, b -> a == b }) { GptLive.setVoice(this@MainActivity, it) }, ui.block(4))
            buttons.addView(ui.button(getString(R.string.fish_forget), Ui.Kind.LINE) { GptLive.forget(this@MainActivity); draw() }, ui.block(8))
        }
        draw()
    }

    private fun fishKeyDialog(done: () -> Unit) {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        val key = ui.field(getString(if (FishVoice.provider(this) == FishVoice.ELEVEN) R.string.eleven_key_hint else R.string.fish_key_hint), secret = true)
        box.addView(ui.withPaste(key), ui.block(4))
        android.app.AlertDialog.Builder(this).setTitle(R.string.fish_key).setView(box)
            .setPositiveButton(android.R.string.ok) { _, _ ->
                Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
                val typed = key.text.toString()
                Threads.make {
                    val why = FishVoice.setKey(this, typed)
                    runOnUiThread {
                        if (isFinishing) return@runOnUiThread
                        Toast.makeText(this, when (why) {
                            null -> getString(R.string.fish_key_ok)
                            "badkey" -> getString(R.string.fish_key_bad)
                            "credit" -> getString(R.string.fish_key_credit)
                            else -> getString(R.string.fish_key_err, why)
                        }, Toast.LENGTH_LONG).show()
                        done()
                    }
                }.start()
            }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    private fun fishVoiceDialog(done: () -> Unit) {
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0) }
        box.addView(ui.text(getString(if (FishVoice.provider(this) == FishVoice.ELEVEN) R.string.eleven_voice_how else R.string.fish_voice_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val id = ui.field(getString(R.string.fish_voice_hint)).apply { setText(FishVoice.customVoice(this@MainActivity)) }
        box.addView(ui.withPaste(id), ui.block(8))
        android.app.AlertDialog.Builder(this).setTitle(R.string.fish_voice).setView(box)
            .setPositiveButton(android.R.string.ok) { _, _ ->
                // (a link to the voice works too: its id is the last part)
                val v = id.text.toString().trim().substringAfterLast('/').substringBefore('?')
                FishVoice.setCustomVoice(this, if (Regex("^[A-Za-z0-9_-]{6,64}$").matches(v)) v else "")
                done()
            }
            .setNegativeButton(android.R.string.cancel, null).apply {
                if (FishVoice.provider(this@MainActivity) != FishVoice.ELEVEN) setNeutralButton(R.string.fish_voice_hers) { _, _ -> FishVoice.setCustomVoice(this@MainActivity, ""); done() }
            }.show()
    }

    // (1.12.0) the phone's voices for the app's language, to hear and pick (Ears.voice uses the one saved)
    private var probe: android.speech.tts.TextToSpeech? = null

    private fun pickPhoneVoice() {
        Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
        probe?.shutdown()
        var t: android.speech.tts.TextToSpeech? = null
        t = android.speech.tts.TextToSpeech(this) { status ->
            val tts = t ?: return@TextToSpeech
            if (status != android.speech.tts.TextToSpeech.SUCCESS) return@TextToSpeech Toast.makeText(this, R.string.voice_phone_none, Toast.LENGTH_LONG).show()
            val lang = Lang.current(this)
            val key = "phoneVoice_$lang"
            val voices = runCatching { tts.voices.orEmpty().filter { it.locale.language == java.util.Locale(lang).language && "notInstalled" !in it.features } }.getOrDefault(emptyList())
                .sortedWith(compareBy({ it.isNetworkConnectionRequired }, { -it.quality }, { it.locale.country }, { it.name }))
            if (voices.isEmpty()) return@TextToSpeech Toast.makeText(this, R.string.voice_phone_none, Toast.LENGTH_LONG).show()
            val saved = Store(this).configString(key)
            val dialog = android.app.Dialog(this)
            val list = ui.col()
            voices.forEachIndexed { i, v ->
                val label = "${getString(R.string.voice_phone_n, i + 1)} · ${v.locale.country}" + (if (v.isNetworkConnectionRequired) " · ☁" else "")
                val row = ui.row()
                row.addView(ui.button("▶ " + label, if (v.name == saved) Ui.Kind.GREEN else Ui.Kind.LINE) {
                    tts.voice = v
                    tts.speak(getString(R.string.voice_phone_sample), android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "probe")
                }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                row.addView(ui.button("", Ui.Kind.GREEN) {
                    CapriSettings.set(this, key, v.name)
                    dialog.dismiss()
                    Toast.makeText(this, R.string.voice_phone_saved, Toast.LENGTH_SHORT).show()
                }.apply { setCompoundDrawables(ui.glyph("check", currentTextColor, 20f), null, null, null) },
                    LinearLayout.LayoutParams(ui.dpi(56), WRAP_CONTENT).apply { leftMargin = ui.dpi(8) })
                list.addView(row, ui.block(8))
            }
            val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
                addView(ui.label(getString(R.string.voice_phone)))
                addView(ScrollView(this@MainActivity).apply { addView(list) }, LinearLayout.LayoutParams(MATCH_PARENT, minOf(ui.dpi(56) * voices.size + ui.dpi(20), (resources.displayMetrics.heightPixels * 0.6).toInt())))
                addView(ui.button(getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(12))
            }
            dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
            dialog.setContentView(FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) })
            dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
            dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.92).toInt(), WRAP_CONTENT)
            dialog.setOnDismissListener { runCatching { tts.stop(); tts.shutdown() }; probe = null }
            dialog.show()
        }
        probe = t
    }

    // (1.11.0) Capri Voice V8: the pack you picked in your files, its jobs, a test of her voice
    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == AppLock.REQ_CONFIRM) { // (1.17)
            AppLock.confirmed() // the lock was turned on or off: the system's prompt was answered
            val next = AppLock.pending
            AppLock.pending = null
            if (resultCode == RESULT_OK) { next?.invoke(); AppLock.secure(window, this) }
            return
        }
        if (resultCode != RESULT_OK) return
        if (requestCode == PageActivity.PICK_MUSIC) { data?.let { music.picked(it) }; return }
        if (requestCode == PageActivity.PICK_MUSIC_FOLDER) { data?.let { music.folderPicked(it) }; return }
        if (requestCode == PICK_PHOTO) {
            // (1.13.0) the picture just taken, for her
            val photo = ApkProvider.photo(this)
            val id = chat.attached("📷 " + getString(R.string.chat_camera))
            startActivity(Intent(this, ShareActivity::class.java).setAction(Intent.ACTION_SEND).setType("image/jpeg")
                .putExtra(ShareActivity.EXTRA_APP_CHAT, id)
                .putExtra(Intent.EXTRA_STREAM, photo).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
            return
        }
        if (requestCode == PHOTO_SHOT) { openPhotoEditor(ApkProvider.photo(this)); return }
        if (requestCode == PHOTO_PICK) { data?.data?.let { openPhotoEditor(it) }; return }
        val uri = data?.data ?: return
        when (requestCode) {
            PICK_SCAN -> scanPicked(uri)
            ZIP_SAVE -> writeZip(uri)
            ZIP_OPEN -> readZip(uri)
            PICK_VOICE -> voiceJob { CapriVoice.installFrom(this, uri, it) }
            PICK_MODEL -> voiceJob { CapriNeural.importModel(this, uri, it) }
            PICK_PROFILE -> voiceJob { CapriNeural.importProfiles(this, uri, it) }
            // (1.12.0) a file for her (a PDF, a Word file, a picture, a video, a song): as if shared with her
            PICK_SKIN -> sendSkin(uri)
            PICK_AVATAR -> {
                if (!Profile.setPhoto(this, uri)) Toast.makeText(this, R.string.profile_photo_bad, Toast.LENGTH_LONG).show()
                avatars.forEach { it.reload() }
                refresh()
            }
            SAVE_LOG -> {
                val ok = runCatching { contentResolver.openOutputStream(uri)?.use { it.write(logText.toByteArray(Charsets.UTF_8)) } != null }.getOrDefault(false)
                logText = ""
                Toast.makeText(this, if (ok) "Registro guardado" else "No se pudo guardar", Toast.LENGTH_LONG).show()
            }
            SAVE_TEMPLATE -> {
                val ok = runCatching {
                    contentResolver.openOutputStream(uri)?.use { out -> assets.open("capri/assets/capri/skin/plantilla-capri.png").use { it.copyTo(out) } } != null
                }.getOrDefault(false)
                Toast.makeText(this, if (ok) R.string.skin_saved else R.string.report_bad, Toast.LENGTH_LONG).show()
            }
            PICK_FOR_HER -> runCatching {
                // (1.12.0, Emma) answered here in the Chat tab, where you sent it
                val name = runCatching { contentResolver.query(uri, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null } }.getOrNull()
                val id = chat.attached("📎 " + (name ?: getString(R.string.chat_attach)))
                startActivity(Intent(this, ShareActivity::class.java).setAction(Intent.ACTION_SEND)
                    .setType(contentResolver.getType(uri) ?: "application/octet-stream")
                    .putExtra(ShareActivity.EXTRA_APP_CHAT, id)
                    .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
            }
        }
    }

    /** (1.12.0) The Chat tab's 📎: a file to give her. */
    fun pickForHer() = pickFile(PICK_FOR_HER)

    /** (1.13.0) The Chat tab's 📷: the phone's camera app takes a picture into our own private provider. */
    fun takeForHer() {
        runCatching {
            val uri = ApkProvider.photo(this)
            java.io.File(java.io.File(cacheDir, "inbox"), "photo.jpg").delete()
            val shot = Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE)
                .putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            shot.clipData = android.content.ClipData.newRawUri("", uri)
            @Suppress("DEPRECATION")
            startActivityForResult(shot, PICK_PHOTO)
        }.onFailure { Toast.makeText(this, R.string.share_failed, Toast.LENGTH_LONG).show() }
    }

    private fun pickFile(code: Int) = runCatching {
        @Suppress("DEPRECATION")
        startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), code)
    }

    // (V8.5, 1.11.0) the modes: each one only picks among engines that really work here, each time she speaks
    // (CapriVoice.answerEngine): automatic, balanced and fidelity use her neural voice (her approved identity,
    // the same ICL prompt as PC) once it's installed; light never loads a model.
    private fun setVoiceMode(mode: String) {
        CapriSettings.set(this, "voiceMode", mode)
        if (mode != "custom") CapriSettings.set(this, "voiceClips", true)
        if (mode == "light") CapriNeural.release("mode")
    }

    private fun pickEngine(engine: String) {
        if (engine == CapriNeural.ID) {
            val lang = CapriVoice.voiceLang(Lang.current(this)) ?: "es-MX"
            val st = CapriNeural.status(this, lang)
            if (st != "ready" && st != "loaded") {
                Toast.makeText(this, getString(R.string.cv_neural_cant, neuralStatus(lang)), Toast.LENGTH_LONG).show()
                return
            }
        } else CapriNeural.release("engine")
        CapriSettings.set(this, "voiceEngine", engine)
        CapriSettings.set(this, "voiceMode", "custom")
    }

    /** The neural engine's real state for [lang], in words. */
    private fun neuralStatus(lang: String): String {
        val st = CapriNeural.status(this, lang)
        return when {
            st == "unsupported:api" -> getString(R.string.cv_n_api)
            st == "unsupported:abi" -> getString(R.string.cv_n_abi)
            st.startsWith("unsupported") -> getString(R.string.cv_n_native)
            st == "nomodel" -> getString(R.string.cv_n_nomodel, android.text.format.Formatter.formatShortFileSize(this, CapriNeural.MODEL_BYTES))
            st == "noprofile" -> getString(R.string.cv_n_noprofile)
            st == "loaded" -> getString(R.string.cv_n_loaded)
            else -> getString(R.string.cv_n_ready)
        }
    }

    // (1.11.3) what's downloading right now, with its progress: in a notification and on the voice screen
    private val dlViews = mutableListOf<TextView>()
    private var dlTitle: String? = null
    private val dlTick = object : Runnable {
        override fun run() {
            val title = dlTitle ?: return
            val p = maxOf(CapriVoice.progress, CapriNeural.progress)
            DownloadNote.progress(this@MainActivity, title, p)
            val line = if (p < 0f) getString(R.string.dl_starting) else getString(R.string.dl_progress, (p * 100).toInt().coerceIn(0, 100))
            for (v in dlViews) { v.text = "$title · $line"; v.visibility = View.VISIBLE }
            shell.postDelayed(this, 500)
        }
    }

    private fun voiceJob(title: String? = null, work: ((String?) -> Unit) -> Unit) {
        // (1.11.6, Emma: "al bajar la más fiel dice No se pudo: busy") one download at a time: tapping another while
        // one is still going said «No se pudo: busy», and worse, it took down the bar and notification of the one
        // still downloading, so it looked failed. Now it just says to wait, and the running one keeps its bar.
        if (CapriNeural.busy.isNotEmpty() || CapriVoice.busy.isNotEmpty()) {
            val pct = (if (CapriNeural.busy.isNotEmpty()) CapriNeural.progress else CapriVoice.progress).takeIf { it >= 0f }
            Toast.makeText(this, if (pct != null) getString(R.string.cv_wait_pct, (pct * 100).toInt().coerceIn(0, 100)) else getString(R.string.cv_wait), Toast.LENGTH_LONG).show()
            return
        }
        Toast.makeText(this, title ?: getString(R.string.cv_busy), Toast.LENGTH_SHORT).show()
        choices.forEach { it() }
        if (title != null) { dlTitle = title; shell.removeCallbacks(dlTick); dlTick.run() }
        work { err ->
            if (title != null) {
                dlTitle = null; shell.removeCallbacks(dlTick)
                DownloadNote.done(this, title, err)
                for (v in dlViews) v.visibility = View.GONE
            }
            val msg = when (err) {
                null -> getString(R.string.cv_ok)
                "busy" -> getString(R.string.cv_wait)
                "uptodate" -> getString(R.string.cv_uptodate, CapriVoice.PACKS.first().version)
                "notV8" -> getString(R.string.cv_err_notv8)
                "needFile" -> getString(R.string.cv_err_needfile)
                "nochannel" -> getString(R.string.cv_nochannel)
                else -> getString(R.string.cv_err, err)
            }
            Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
            choices.forEach { it() }
        }
    }

    // ---------- Her voice in one tap (1.11.0) ----------

    /** Everything small of her voice that's missing: her phrases (es, en) and her profiles, one after another. */
    private fun getVoice(done: (String?) -> Unit) {
        val steps = mutableListOf<((String?) -> Unit) -> Unit>()
        for (pack in CapriVoice.PACKS) if (CapriVoice.installed(pack.lang) == null) steps += { d -> CapriVoice.download(this, pack.lang, d) }
        if (!CapriNeural.profileInstalled(this, "es-MX") || !CapriNeural.profileInstalled(this, "en-US")) steps += { d -> CapriNeural.downloadProfiles(this, d) }
        fun next(i: Int) {
            if (i >= steps.size) return done(null)
            steps[i] { err -> if (err != null) done(err) else next(i + 1) }
        }
        next(0)
    }

    /** (1.13.0, Emma: "la función para actualizar la voz") her phrases brought up to the newest pack this app knows,
     *  one language after another; "uptodate" when every one is already that version. */
    private fun updateVoice(done: (String?) -> Unit) {
        val steps = CapriVoice.PACKS.filter { p -> CapriVoice.installed(p.lang)?.version != p.version }
            .map { p -> { d: (String?) -> Unit -> CapriVoice.download(this, p.lang, d) } }
        if (steps.isEmpty()) return done("uptodate")
        fun next(i: Int) {
            if (i >= steps.size) return done(null)
            steps[i] { err -> if (err != null) done(err) else next(i + 1) }
        }
        next(0)
    }

    private fun voiceGetCard() = ui.card(Hud.YELLOW, Hud.MANE).apply {
        addView(ui.label(getString(R.string.cv_get_title)))
        val state = ui.text("", 13f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.2f) }
        addView(state, ui.block(6))
        val btn = ui.button(getString(R.string.cv_get), Ui.Kind.MAIN) { voiceJob(getString(R.string.dl_voice)) { getVoice(it) } }
        addView(btn, ui.block(10))
        // (1.13.0) always there: the versions she has, and a button to bring them up to date
        val versions = ui.text("", 12f, Hud.PAPER_2, ui.mono)
        addView(versions, ui.block(4))
        addView(ui.button(getString(R.string.cv_update), Ui.Kind.LINE) { voiceJob(getString(R.string.dl_voice)) { updateVoice(it) } }, ui.block(8))
        addView(ui.text("", 13f, Hud.YELLOW, ui.mono).apply { visibility = View.GONE; dlViews += this }, ui.block(6))
        addView(ui.text(getString(R.string.cv_get_how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
        val show = {
            val phrases = CapriVoice.PACKS.count { CapriVoice.installed(it.lang) != null }
            val profiles = CapriNeural.profileInstalled(this@MainActivity, "es-MX") && CapriNeural.profileInstalled(this@MainActivity, "en-US")
            val v = CapriNeural.variant(this@MainActivity)
            state.text = getString(R.string.cv_get_state, phrases, CapriVoice.PACKS.size,
                getString(if (profiles) R.string.cv_get_yes else R.string.cv_get_no),
                v?.let { getString(when (it.id) { "q4" -> R.string.cv_var_q4; "q8" -> R.string.cv_var_q8; else -> R.string.cv_var_bf16 }) } ?: getString(R.string.cv_get_noengine))
            btn.visibility = if (phrases == CapriVoice.PACKS.size && profiles) View.GONE else View.VISIBLE
            versions.text = getString(R.string.cv_update_state, CapriVoice.PACKS.joinToString(" · ") { p ->
                "${p.lang.take(2)} ${CapriVoice.installed(p.lang)?.version ?: "—"}" }, CapriVoice.PACKS.first().version)
        }
        show()
        choices.add(show)
    }

    /**
     * (1.11.0, Emma: "las apps te deben preguntar si quieres bajar los datos de voz de Capri al iniciar la
     * siguiente vez en la actualización"): once, the first time the app opens with this version, if her
     * voice isn't here yet. Nothing is downloaded without a yes. True if it asked.
     */
    // ---------- (1.13.0, Emma) Christmas mode: optional, off until you say yes ----------

    private val xmasView by lazy { XmasView(this) }

    /** Turn the mode on or off: the snow and lights here, her page's flag, and her phrase about it (voicelines.js). */
    private fun setXmas(on: Boolean) {
        CapriSettings.set(this, "xmas", on)
        xmasView.enable(on)
        // her page, if she's on, says her phrase for it (voicelines.js); if she's off, it's said from here
        val live = CapriService.current?.takeIf { it.pageReady }?.overlay
        if (live != null) live.emit("xmas:set", org.json.JSONObject().put("on", on).toString()) else xmasSay(if (on) "on" else "off")
    }

    /** One of her Christmas phrases out loud from here (the mode's question, with her pack installed). */
    private fun xmasSay(kind: String, variant: String = ""): Long {
        val lang = CapriVoice.voiceLang(Lang.current(this)) ?: return 0
        val lib = CapriVoice.installed(lang) ?: return 0
        if (!CapriVoice.clipsOn(this) || !Store(this).configFlag("speak", true)) return 0
        val clip = lib.listClips().filter { it.eventId.startsWith("xmas.$kind.$variant") }.randomOrNull() ?: return 0
        val ears = CapriService.current?.ears
        if (ears != null) {
            ears.say(clip.text, lang, org.json.JSONObject().put("id", "xmas").put("clip", clip.id).put("kind", "event"))
            return clip.durationMs.toLong()
        }
        preview?.let { runCatching { it.stop() } }
        val store = Store(this)
        val player = io.github.emmanuelquintana.voice.CapriVoiceClipPlayer(lib)
        preview = player
        runCatching {
            player.playEvent("xmas", clip.eventId, clip.language, clip.emotion,
                volume = store.configNumber("voiceClipVolume", 1.0).toFloat().coerceIn(0f, 1f),
                speed = store.configNumber("voiceClipSpeed", 1.0).toFloat().coerceIn(0.75f, 1.25f)) { ev ->
                if (ev.state.name in setOf("VOICE_FINISHED", "VOICE_CANCELLED", "VOICE_ERROR") && preview === player) preview = null
            }
        }
        return clip.durationMs.toLong()
    }

    /** Once, after updating to this version: "¿Quieres activar el modo Navidad?" (snow shows behind while she asks). */
    private fun xmasAskOnce(): Boolean {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        if (wantsUpdate || prefs.getBoolean("xmasAsked", false)) return false
        prefs.edit().putBoolean("xmasAsked", true).apply()
        if (Store(this).configFlag("xmas", false)) return false
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.GREEN, Hud.RED).apply {
            addView(ui.label(getString(R.string.xmas_ask_title), Hud.GREEN))
            addView(ui.text(getString(R.string.xmas_ask_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
            addView(ui.button(getString(R.string.xmas_yes), Ui.Kind.MAIN) { dialog.dismiss(); setXmas(true) }, ui.block(12))
            addView(ui.button(getString(R.string.xmas_no), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.setCancelable(true) // (1.17 audit) back = later: a startup ask is never a trap
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
        // (Emma) first she greets, «¡Feliz Navidad, chum!», then she asks (her pack's Christmas greeting, then the question)
        val hello = xmasSay("day", "n01")
        if (hello > 0) shell.postDelayed({ xmasSay("ask") }, hello + 400) else xmasSay("ask")
        return true
    }

    // La escucha autorizada prepara los modelos al arrancar, sin volver a preguntar.

    /** (1.16.0) Tu recap, as the campanita's first card (until it's been opened once). */
    private fun recapCard(): View = ui.card(Hud.MANE, Hud.MANE).apply {
        addView(ui.label(getString(R.string.recap_card_head), Hud.MANE))
        addView(ui.text(getString(R.string.recap_card_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(ui.button(getString(R.string.recap_open_button), Ui.Kind.MAIN) { PageActivity.open(this@MainActivity, "recap") }, ui.block(10))
    }

    /** (1.16.0) Once, after the update to 1.16 (Recap.offerDue): "¿Quieres ver tu recap?", Sí or Luego. It never opens by itself. */
    private fun recapOnce(): Boolean {
        if (!Recap.offerDue(this)) return false
        Recap.markOffered(this)
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(getString(R.string.recap_ask_title)))
            addView(ui.text(getString(R.string.recap_ask_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
            addView(ui.button(getString(R.string.recap_yes), Ui.Kind.MAIN) {
                dialog.dismiss()
                PageActivity.open(this@MainActivity, "recap")
            }, ui.block(12))
            addView(ui.button(getString(R.string.community_later), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.setCancelable(true) // (1.17 audit) back = later: a startup ask is never a trap
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
        return true
    }

    /**
     * (1.17) Once per version (Recommended.due), first of the startup asks: the performance mode that suits this phone
     * (a selector, on the recommended one to start) and, only when the engine differs, one switch to change it right here.
     * The popup always shows when due, also when the saved settings already suit the phone. Nothing is saved until
     * «Aplicar». [force] (Ajustes › Rendimiento) shows it at any time and does not mark it as seen.
     */
    private fun recommendedOnce(force: Boolean = false): Boolean {
        if (!force && (wantsUpdate || !(Recommended.due(this) || SizePicker.due(this)))) return false
        val profile = Recommended.forDevice(this)
        val earsRow = Recommended.rows(this).firstOrNull { it.key == Recommended.Key.EARS }
        // (1.17) her size, once: for whoever updates (the page of the welcome asks it to the new users)
        val sizeShown = !force && SizePicker.due(this)
        if (sizeShown) SizePicker.markAsked(this)
        if (!force) Recommended.markSeen(this)
        setupSay("setup.s1")
        val savedPerf = Store(this).configString("perfMode") ?: "auto"
        // the selector always opens on the recommended mode (not on the saved one): what she uses now is shown under it
        var perfChoice = profile.perfMode
        var earsOn = true
        var sizeChoice = Store(this).configNumber("scale", 0.6) // nothing is saved until «Aplicar»
        val warn = ui.text(getString(R.string.rec_warn), 12f, Hud.YELLOW, ui.body).apply { setLineSpacing(0f, 1.15f); visibility = View.GONE }
        fun updateWarn() { warn.visibility = if (perfChoice == profile.perfMode && earsOn) View.GONE else View.VISIBLE }
        fun perfName(mode: String): String = getString(when (mode) {
            "ultra" -> R.string.perf_ultra
            "lite" -> R.string.perf_lite
            "full" -> R.string.perf_full
            else -> R.string.perf_auto
        })
        fun earsLabel(r: Recommended.Row): Int = if (r.recommended == "whisper") R.string.rec_ears_whisper else R.string.rec_ears_parakeet
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(getString(R.string.rec_title)))
            addView(ui.text(getString(R.string.rec_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
            // the performance selector: starts on the one that suits this phone; what is saved now is said under it
            addView(ui.text(getString(R.string.rec_perf_title), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.text(getString(R.string.rec_perf_recommended, perfName(profile.perfMode)), 12f, Hud.PAPER_3, ui.mono), ui.block(4))
            if (savedPerf != profile.perfMode) {
                addView(ui.text(getString(R.string.rec_perf_now, perfName(savedPerf)), 12f, Hud.YELLOW, ui.mono), ui.block(4))
                if (savedPerf == "lite" && Watchdog.autoLite(this@MainActivity)) {
                    addView(ui.text(getString(R.string.rec_perf_auto_set), 12f, Hud.YELLOW, ui.mono), ui.block(4))
                }
            }
            addView(choice(listOf(R.string.perf_auto to "auto", R.string.perf_lite to "lite", R.string.perf_full to "full", R.string.perf_ultra to "ultra"),
                { perfChoice }, { a, b -> a == b }) {
                perfChoice = it // nothing is saved until «Aplicar»
                updateWarn()
            }, ui.block(8))
            earsRow?.let { r ->
                addView(ui.row().apply {
                    minimumHeight = ui.dpi(48)
                    addView(ui.text(getString(earsLabel(r)), 14f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                    addView(switchRow(true, false, { earsOn }) { on ->
                        earsOn = on
                        updateWarn()
                    }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
                }, ui.block(6))
            }
            // (1.17) her size, for whoever updates: the picker, with the size saved now said under it
            if (sizeShown) {
                addView(ui.text(getString(R.string.settings_size), 14f, Hud.PAPER, ui.head), ui.block(14))
                addView(SizePicker.build(this@MainActivity, ui, sizeChoice, showNow = true) { sizeChoice = it }, ui.block(6))
            }
            addView(warn, ui.block(8))
            addView(ui.button(getString(R.string.rec_apply), Ui.Kind.MAIN) {
                dialog.dismiss()
                val savedNow = Store(this@MainActivity).configString("perfMode") ?: "auto"
                if (perfChoice != savedNow) applyPerfMode(perfChoice)
                if (earsRow != null && earsOn) {
                    Recommended.apply(this@MainActivity, earsRow.key, profile)
                    CapriService.current?.ears?.restartPassive()
                }
                if (sizeShown && !SizePicker.sameSize(sizeChoice, Store(this@MainActivity).configNumber("scale", 0.6))) {
                    CapriSettings.set(this@MainActivity, "scale", sizeChoice)
                }
                setupSay("setup.s2")
                Toast.makeText(this@MainActivity, R.string.rec_applied, Toast.LENGTH_SHORT).show()
                refresh()
            }, ui.block(12))
            addView(ui.button(getString(R.string.rec_keep), Ui.Kind.LINE) { dialog.dismiss(); setupSay("setup.s3") }, ui.block(8))
            addView(ui.button(getString(R.string.rec_open_settings), Ui.Kind.LINE) { dialog.dismiss(); show(TAB_SETTINGS) }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        // (1.17) on a small screen the popup scrolls instead of running off the bottom
        val scrollBox = MaxHeightScroll(this, (resources.displayMetrics.heightPixels * 0.88).toInt()).apply { addView(pad) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(scrollBox)
        dialog.setCancelable(true) // (1.17 audit) back = leave things as they are, never a trap
        dialog.setOnCancelListener { setupSay("setup.s3") }
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
        return true
    }

    /**
     * (1.9.0, 1.17) Saves the performance mode: ultra light turns the animations off, leaving it brings them back, and the
     * overlay is reloaded when the light mode changes. The same for Ajustes › Rendimiento and the startup popup.
     */
    private fun applyPerfMode(mode: String) {
        val was = Perf.lite(this)
        val wasUltra = Perf.mode(this) == "ultra"
        CapriSettings.set(this, "perfMode", mode)
        Watchdog.clearAutoLite(this)
        // ultra ligero = ligero + animaciones desactivadas; al salir de él, las animaciones vuelven
        if (mode == "ultra") CapriSettings.set(this, "motion", "off")
        else if (wasUltra) CapriSettings.set(this, "motion", "auto")
        // her picture's pixels are set as her page starts: a fresh one, if it changes anything
        if (Perf.lite(this, mode) != was) shell.postDelayed({ CapriService.current?.overlay?.reload() }, 800)
        ui.motionLevel = ui.motionFrom(this) // (1.16) the app's own moves follow the mode at once
    }

    /** (1.11.0) Once per tour (its id in tour.json), after an update: "¿Quieres conocer lo nuevo?", then her tour. */
    private fun tourOnce(force: Boolean = false): Boolean {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        val (id, steps) = Tour.load(this) ?: return false
        if (!force && (wantsUpdate || prefs.getString("tourSeen", null) == id)) return false
        prefs.edit().putString("tourSeen", id).apply()
        // (1.17) one notice per opening: nothing is chained after the tour. The other asks (voice, xmas, ears2,
        // recap, invite) each show on a later opening, and each marks itself as asked when it shows.
        val after: () -> Unit = {}
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(getString(R.string.tour_ask_title)))
            addView(ui.text(getString(R.string.tour_ask_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
            addView(ui.button(getString(R.string.tour_yes), Ui.Kind.MAIN) {
                dialog.dismiss()
                tour = Tour(this@MainActivity, ui, shell, steps, ::tourTarget) { tour = null; show(TAB_CHAT); shell.postDelayed({ after() }, 400) }.also {
                    it.speak = { id, _ -> tourSay(id) } // (1.17.0) each step's phrase, out loud, when the voice pack has it
                    it.start()
                }
            }, ui.block(12))
            addView(ui.button(getString(R.string.community_later), Ui.Kind.LINE) { dialog.dismiss(); after() }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.setCancelable(true) // (1.17 audit) back = later: a startup ask is never a trap
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
        return true
    }

    /**
     * (1.17.0) A tour step's phrase out loud (eventId "tour.sN", clip id "tour.sN.<emotion>"), modeled on xmasSay.
     * An empty prefix only stops the preview. Silent when the voice pack or the clip is missing: the text is always there.
     */
    private fun tourSay(prefix: String) = clipSay(prefix, "tour")

    /** (1.17) The setup phrases (the startup popup, the voice download): "setup.s1".."setup.s6" out loud, with her pack. */
    private fun setupSay(prefix: String) = clipSay(prefix, "setup")

    /** Returns true when a clip of her pack was sent to be said; false when there is none (then only the text shows, never the phone's voice). */
    private fun clipSay(prefix: String, id: String): Boolean {
        if (prefix.isEmpty()) { preview?.let { runCatching { it.stop() } }; return false }
        val lang = CapriVoice.voiceLang(Lang.current(this)) ?: return false
        val lib = CapriVoice.installed(lang) ?: return false
        if (!CapriVoice.clipsOn(this) || !Store(this).configFlag("speak", true)) return false
        // "tour.s1" must not match "tour.s10": the event is exactly the prefix, or the prefix and a dot
        val clip = lib.listClips().filter { it.eventId == prefix || it.eventId.startsWith("$prefix.") }.randomOrNull() ?: return false
        val ears = CapriService.current?.ears
        if (ears != null) {
            ears.say(clip.text, lang, org.json.JSONObject().put("id", id).put("clip", clip.id).put("kind", "event"))
            return true
        }
        preview?.let { runCatching { it.stop() } }
        val store = Store(this)
        val player = io.github.emmanuelquintana.voice.CapriVoiceClipPlayer(lib)
        preview = player
        runCatching {
            player.playEvent(id, clip.eventId, clip.language, clip.emotion,
                volume = store.configNumber("voiceClipVolume", 1.0).toFloat().coerceIn(0f, 1f),
                speed = store.configNumber("voiceClipSpeed", 1.0).toFloat().coerceIn(0.75f, 1.25f)) { ev ->
                if (ev.state.name in setOf("VOICE_FINISHED", "VOICE_CANCELLED", "VOICE_ERROR") && preview === player) preview = null
            }
        }
        return true
    }

    // (1.11.3, Emma: "añade un tutorial específico… no entienden cómo ponerle voz a su Capri") the voice
    // tutorial: the same guided view as the tour, its steps in assets/android/tour-voz.json, from Ajustes de voz,
    // Novedades and the offer to get her voice
    private val voiceSpots = HashMap<String, View>()
    private val guideVoice = GuideVoice(this) // (1.17) a guide step read with the phone's voice, only where the app's language has no recorded voice
    private var tour: Tour? = null // (1.12.1) the guided view on screen, so Back closes it first

    private fun voiceTutorial() {
        val (_, steps) = Tour.load(this, "android/tour-voz.json") ?: return
        if (tour != null) return
        tour = Tour(this, ui, shell, steps, ::tourTarget) { tour = null; if (sub !== voice) openSub(voice) }.also { it.start() }
    }

    /** What a tour step lights up (its "target" in tour.json), with its tab on screen first. */
    private fun tourTarget(key: String): View? {
        val (kind, name) = key.split(":", limit = 2).let { it[0] to it.getOrElse(1) { "" } }
        val tab = listOf("chat", "news", "games", "funcs", "style", "music", "settings")
        return when (kind) {
            "bar" -> pill
            "tab" -> tab.indexOf(name).takeIf { it >= 0 }?.let { show(it, animate = false); barBtns[barOf(it)].button }
            // (1.13.0) a card or button of a tab: news:cmds, news:store, funcs:scan, style:store, search
            "news", "funcs", "style" -> { show(tab.indexOf(kind), animate = false); spots[key] }
            "search" -> { show(TAB_NEWS, animate = false); searchBar }
            "settings" -> {
                show(TAB_SETTINGS, animate = false)
                // (1.17.x) a row of «Avanzado» sits in a folded body: open it before the tour points at the row
                entries[name]?.also { v -> var up: android.view.ViewParent? = v.parent; while (up != null) { ((up as? View)?.tag as? Fold)?.open?.invoke(); up = up.parent } }
            }
            "voice" -> {
                val pg = spotPage[name] ?: voice
                if (sub !== pg) openSub(pg, animate = false)
                // (1.17) the spot may sit in a folded part of the screen: open it before the tour points at it
                voiceSpots[name]?.also { v -> var up: android.view.ViewParent? = v.parent; while (up != null) { ((up as? View)?.tag as? Fold)?.open?.invoke(); up = up.parent } }
            }
            else -> null
        }
    }

    // ---------- Guías de configuración (1.17) ----------

    private var guidesList: LinearLayout? = null

    private fun guideSpeakOn(): Boolean = getSharedPreferences("app", MODE_PRIVATE).getBoolean("guideSpeak", true)

    /** Ajustes › Ayuda › Guías de configuración: the switch to read aloud, then one card per guide. Nothing starts by itself. */
    private fun guidesPage(): View = page {
        addView(backRow())
        addView(ui.label(getString(R.string.guides_title)))
        addView(ui.text(getString(R.string.guides_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(ui.card(Hud.LINE_STRONG).apply {
            addView(ui.row().apply {
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = ui.dpi(48)
                addView(ui.text(getString(R.string.guides_speak), 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                // (1.17 fix) explicit sizes, like the quick switches: without them the switch took the whole card and the title got no width
                addView(switchRow(true, false, { guideSpeakOn() }) {
                    getSharedPreferences("app", MODE_PRIVATE).edit().putBoolean("guideSpeak", it).apply()
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
            }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        }, ui.block(14))
        guidesList = ui.col().also { addView(it, ui.block(14)) }
        drawGuides()
    }

    /** (1.17) The guides' cards: icon in its colour, title, how, minutes, a tick when done, and «Empezar». */
    private fun drawGuides() {
        val box = guidesList ?: return
        box.removeAllViews()
        val done = getSharedPreferences("app", MODE_PRIVATE).getStringSet("guidesDone", emptySet()).orEmpty()
        for (g in Tour.guideList(this)) {
            val color = when (g.color) { "YELLOW" -> Hud.YELLOW; "MANE" -> Hud.MANE; "GREEN" -> Hud.GREEN; "RED" -> Hud.RED; else -> Hud.CYAN }
            box.addView(ui.card(color).apply {
                val head = ui.row().apply { gravity = Gravity.CENTER_VERTICAL }
                head.addView(View(this@MainActivity).apply { background = Ui.Icon(g.icon, color) }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply { rightMargin = ui.dpi(12) })
                head.addView(ui.text(g.title, 16f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                head.addView(ui.text(getString(R.string.guides_minutes, g.minutes), 11f, Hud.PAPER_2, ui.mono))
                addView(head)
                if (g.id in done) addView(ui.text("✓ " + getString(R.string.guides_done), 12f, Hud.GREEN, ui.mono), ui.block(4))
                addView(ui.text(g.how, 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
                addView(ui.button(getString(R.string.guides_start), Ui.Kind.LINE) { guideTour(g.id) }, ui.block(10))
            }, ui.block(12))
        }
    }

    /**
     * (1.17) A guide from guides.json, started only by its «Empezar». Each step's phrase out loud with «Leer en voz alta»
     * and «Hablar» on: her recorded clip in es and en; in the other 7 languages (no recorded voice) the phone's voice reads
     * the step's text. Ticked when its last step is done.
     */
    private fun guideTour(id: String) {
        if (tour != null) return
        val steps = Tour.loadGuide(this, id) ?: return
        tour = Tour(this, ui, shell, steps, ::tourTarget) {
            if (tour?.finished == true) markGuideDone(id)
            tour = null
            silenceGuide()
            drawGuides()
        }.also {
            it.speak = { say, text -> guideSpeak(say, text) }
            it.go = { key -> openGroup(key) } // «Abrir ahora»: the guide closes and its screen opens
            it.start()
        }
    }

    /**
     * A guide step out loud. Her recorded clip first (es and en). Only a language with no recorded voice falls back to the
     * phone's voice (GuideVoice), and only with «Leer en voz alta» and «Hablar» on. "" or nothing to say silences both.
     */
    private fun guideSpeak(say: String, text: String) {
        if (say.isEmpty() || !guideSpeakOn()) {
            silenceGuide()
            return
        }
        if (clipSay(say, "guide")) return
        if (CapriVoice.voiceLang(Lang.current(this)) == null && Store(this).configFlag("speak", true)) {
            guideVoice.say(text)
        } else {
            silenceGuide()
        }
    }

    private fun silenceGuide() {
        clipSay("", "guide") // her clip
        guideVoice.stop() // the phone's voice
    }

    private fun markGuideDone(id: String) {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        val done = prefs.getStringSet("guidesDone", emptySet()).orEmpty().toMutableSet()
        done += id
        prefs.edit().putStringSet("guidesDone", done).apply()
    }

    private fun offerVoiceOnce(): Boolean {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        if (wantsUpdate || prefs.getBoolean("voiceOffered", false)) return false
        prefs.edit().putBoolean("voiceOffered", true).apply()
        if (CapriVoice.PACKS.all { CapriVoice.installed(it.lang) != null } && CapriNeural.profileInstalled(this, "es-MX")) return false
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(getString(R.string.offer_title)))
            addView(ui.text(getString(R.string.offer_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
            addView(ui.button(getString(R.string.offer_get), Ui.Kind.MAIN) { dialog.dismiss(); voiceJob(getString(R.string.dl_voice)) { getVoice(it) } }, ui.block(12))
            addView(ui.button(getString(R.string.offer_more), Ui.Kind.LINE) { dialog.dismiss(); openSub(voice) }, ui.block(8))
            addView(ui.button(getString(R.string.vt_open), Ui.Kind.LINE) { dialog.dismiss(); voiceTutorial() }, ui.block(8))
            addView(ui.button(getString(R.string.community_later), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
        return true
    }

    /**
     * «Probar su voz»: one of her phrases, out loud. (1.11.3, Emma: "revisa que la voz sí funcione") It used to need
     * Capri running and said nothing when it couldn't; now it plays here even with Capri off, and says why if not.
     */
    private var preview: io.github.emmanuelquintana.voice.CapriVoiceClipPlayer? = null

    private fun testVoice() {
        val lang = CapriVoice.voiceLang(Lang.current(this)) ?: "es-MX"
        val lib = CapriVoice.installed(lang)
        val clip = lib?.listClips()?.let { all -> all.filter { it.eventId.startsWith("greeting") }.ifEmpty { all } }?.randomOrNull()
        val audio = getSystemService(android.media.AudioManager::class.java)
        val why = when {
            lib == null || clip == null -> R.string.cv_test_noclips
            !CapriVoice.clipsOn(this) -> R.string.cv_test_clipsoff
            !Store(this).configFlag("speak", true) -> R.string.cv_test_speakoff
            audio != null && audio.getStreamVolume(android.media.AudioManager.STREAM_MUSIC) == 0 -> R.string.cv_test_muted
            else -> 0
        }
        if (why != 0) return run { Toast.makeText(this, why, Toast.LENGTH_LONG).show() }
        lib!!; clip!!
        val ears = CapriService.current?.ears
        if (ears != null) {
            Toast.makeText(this, clip.text, Toast.LENGTH_LONG).show()
            ears.say(clip.text, lang, org.json.JSONObject().put("id", "test").put("clip", clip.id).put("kind", "test"))
            return
        }
        // Capri isn't running: the phrase plays from here
        preview?.let { runCatching { it.stop() } }
        val store = Store(this)
        val player = io.github.emmanuelquintana.voice.CapriVoiceClipPlayer(lib)
        preview = player
        val res = runCatching {
            player.playEvent("test", clip.eventId, clip.language, clip.emotion,
                volume = store.configNumber("voiceClipVolume", 1.0).toFloat().coerceIn(0f, 1f),
                speed = store.configNumber("voiceClipSpeed", 1.0).toFloat().coerceIn(0.75f, 1.25f)) { ev ->
                when (ev.state.name) {
                    "VOICE_STARTED" -> Toast.makeText(this, ev.clip.text, Toast.LENGTH_LONG).show()
                    "VOICE_ERROR" -> Toast.makeText(this, getString(R.string.cv_err, ev.error ?: "?"), Toast.LENGTH_LONG).show()
                }
                if (ev.state.name in setOf("VOICE_FINISHED", "VOICE_CANCELLED", "VOICE_ERROR") && preview === player) preview = null
            }
        }
        res.exceptionOrNull()?.let { Toast.makeText(this, getString(R.string.cv_err, it.message ?: it.javaClass.simpleName), Toast.LENGTH_LONG).show() }
    }

    // ---------- Settings: what's general about her (1.9.0: you and her looks have their own tabs) ----------

    // (1.13.0, Emma: "la música abre como en otra ventana, que sea una pestaña como las demás") her music page lives in the tab
    private fun musicPage() = music.build()


    // ---------- (1.13.0, Emma: "en esa pantalla solo debe estar el reproductor, los ajustes van en ajustes") Ajustes › Reproductor ----------

    private var playerDraw: () -> Unit = {}
    private lateinit var spotifyGuide: View
    private lateinit var tidalGuide: View
    private lateinit var ytmGuide: View

    private fun playerPage(): View {
        spotifyGuide = spotifyGuidePage()
        tidalGuide = tidalGuidePage()
        ytmGuide = ytmGuidePage()
        return page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_player)))
        addView(ui.text(getString(R.string.g_player_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(spotifyCard(), ui.block(16))
        addView(tidalCard(), ui.block(14))
        addView(ytmCard(), ui.block(14))
        // Apple Music and Amazon Music: no free library, so Capri shows what plays and controls it (and DEEZER)
        addView(appleAmazonCard(), ui.block(14))
        }
    }

    /** Copies a redirect address for the service's developer dashboard. */
    private fun copyRedirect(address: String) {
        (getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager).setPrimaryClip(android.content.ClipData.newPlainText("Redirect URI", address))
        Toast.makeText(this, R.string.player_copied, Toast.LENGTH_SHORT).show()
    }

    /** TIDAL: its own Client ID (as with Spotify), then the sign-in in the browser; the redirect address comes back to Capri. */
    private fun tidalCard(): LinearLayout = ui.card(Hud.CYAN).apply {
        addView(ui.label("TIDAL"))
        val state = ui.text("", 13f, Hud.PAPER_2, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        addView(state, ui.block(8))
        val client = ui.field(getString(R.string.player_tidal_client)).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(64)) }
        val box = ui.col()
        addView(box, ui.block(4))
        fun draw() {
            val st = Tidal.status(this@MainActivity)
            val connected = st.optBoolean("connected")
            val wait = st.optBoolean("pending")
            state.text = when {
                connected && !st.optBoolean("lists") -> getString(R.string.player_on) + " · " + getString(R.string.player_tidal_relink)
                connected -> getString(R.string.player_on)
                wait -> getString(R.string.player_tidal_wait)
                st.optString("error").isNotEmpty() -> getString(R.string.player_try_again)
                else -> getString(R.string.player_off)
            }
            state.setTextColor(if (connected) Hud.GREEN else Hud.PAPER_2)
            box.removeAllViews()
            if (!connected) {
                (client.parent as? ViewGroup)?.removeView(client)
                val saved = st.optString("client")
                if (client.text.isNullOrEmpty() && saved.isNotEmpty()) client.setText(saved)
                box.addView(ui.withPaste(client), ui.block(4))
            }
            box.addView(ui.button(getString(R.string.player_tidal_connect) + " ›", Ui.Kind.GREEN) {
                hideKeyboard()
                val id = if (connected) st.optString("client") else client.text.toString()
                Threads.make {
                    val why = runCatching { Tidal.connect(this@MainActivity, id) }.exceptionOrNull()
                    runOnUiThread {
                        if (why != null) Toast.makeText(this@MainActivity, R.string.player_err, Toast.LENGTH_LONG).show()
                        draw()
                    }
                }.start()
            }, ui.block(10))
            if (connected) box.addView(ui.button(getString(R.string.player_disconnect), Ui.Kind.LINE) { Tidal.disconnect(this@MainActivity); draw() }, ui.block(8))
            // the address to register in TIDAL's dashboard, and how to
            box.addView(ui.text(getString(R.string.player_redirect), 13f, Hud.PAPER, ui.head), ui.block(16))
            box.addView(ui.text(Tidal.REDIRECT, 13f, Hud.CYAN, ui.mono), ui.block(4))
            box.addView(ui.button(getString(R.string.player_copy), Ui.Kind.LINE) { copyRedirect(Tidal.REDIRECT) }, ui.block(8))
            box.addView(ui.button(getString(R.string.player_tidal_guide) + " ›", Ui.Kind.LINE) { openSub(tidalGuide) }, ui.block(8))
        }
        val before = playerDraw
        playerDraw = { before(); if (!client.hasFocus()) draw() }
        draw()
    }

    /**
     * YouTube Music: a Google device code. The Client ID and secret connect it; while Google waits for the code,
     * the code and its page are shown big, and the card redraws until the code is typed (or it times out).
     */
    private fun ytmCard(): LinearLayout = ui.card(Hud.MANE).apply {
        addView(ui.label("YouTube Music"))
        val state = ui.text("", 13f, Hud.PAPER_2, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        addView(state, ui.block(8))
        val id = ui.field(getString(R.string.player_ytm_client)).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(200)) }
        val clientSecret = ui.field(getString(R.string.player_ytm_secret), secret = true).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(200)) }
        val box = ui.col()
        addView(box, ui.block(4))
        var polling = false
        fun draw() {
            val st = YtMusic.status(this@MainActivity)
            val connected = st.optBoolean("connected")
            val wait = st.optBoolean("pending")
            state.text = when {
                connected -> getString(R.string.player_on)
                wait -> getString(R.string.player_ytm_wait)
                st.optString("error").isNotEmpty() -> getString(R.string.player_try_again)
                else -> getString(R.string.player_off)
            }
            state.setTextColor(if (connected) Hud.GREEN else Hud.PAPER_2)
            box.removeAllViews()
            if (wait) {
                // the code to type at Google's page, big, and the page to open
                val url = st.optString("url")
                box.addView(ui.text(getString(R.string.player_ytm_code), 13f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                box.addView(ui.text(st.optString("code"), 34f, Hud.YELLOW, ui.mono).apply { letterSpacing = 0.12f; setTextIsSelectable(true) }, ui.block(8))
                box.addView(ui.text(url, 13f, Hud.CYAN, ui.mono), ui.block(4))
                box.addView(ui.button(getString(R.string.player_open) + " ↗", Ui.Kind.GREEN) {
                    runCatching { Actions(this@MainActivity, Store(this@MainActivity)).openUrl(url) }
                }, ui.block(10))
                // the card redraws itself while Google waits for the code
                if (!polling) {
                    polling = true
                    state.postDelayed({ polling = false; draw() }, 1000)
                }
            }
            if (!connected && !wait) {
                // (1.16) just her Google login, nothing to set up; the Client ID below is the manual way
                box.addView(ui.button(getString(R.string.player_ytm_signin) + " ›", Ui.Kind.GREEN) {
                    startActivity(Intent(this@MainActivity, YtmLoginActivity::class.java))
                }, ui.block(6))
                box.addView(ui.text(getString(R.string.player_ytm_manual), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(10))
                (id.parent as? ViewGroup)?.removeView(id)
                (clientSecret.parent as? ViewGroup)?.removeView(clientSecret)
                val saved = st.optString("client")
                if (id.text.isNullOrEmpty() && saved.isNotEmpty()) id.setText(saved)
                box.addView(ui.withPaste(id), ui.block(4))
                box.addView(ui.withPaste(clientSecret), ui.block(6))
                box.addView(ui.button(getString(R.string.player_ytm_connect) + " ›", Ui.Kind.GREEN) {
                    hideKeyboard()
                    val cid = id.text.toString()
                    val sec = clientSecret.text.toString()
                    Threads.make {
                        val why = runCatching { YtMusic.connect(this@MainActivity, cid, sec) }.exceptionOrNull()
                        runOnUiThread {
                            if (why != null) Toast.makeText(this@MainActivity, R.string.player_err, Toast.LENGTH_LONG).show()
                            draw()
                        }
                    }.start()
                }, ui.block(10))
            }
            if (connected) box.addView(ui.button(getString(R.string.player_disconnect), Ui.Kind.LINE) { YtMusic.disconnect(this@MainActivity); draw() }, ui.block(8))
            box.addView(ui.button(getString(R.string.player_ytm_guide) + " ›", Ui.Kind.LINE) { openSub(ytmGuide) }, ui.block(8))
        }
        val before = playerDraw
        playerDraw = { before(); if (!id.hasFocus() && !clientSecret.hasFocus()) draw() }
        draw()
    }

    /** Apple Music and Amazon Music: installed or not, and whether Capri may see what plays (their own apps have no free library API). */
    private fun appleAmazonCard(): LinearLayout = ui.card(Hud.YELLOW).apply {
        addView(ui.label(getString(R.string.player_av_title), Hud.YELLOW))
        addView(ui.text(getString(R.string.player_av_note), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
        val apple = ui.text("", 13f, Hud.PAPER, ui.mono)
        val amazon = ui.text("", 13f, Hud.PAPER, ui.mono)
        val listen = ui.text("", 13f, Hud.PAPER, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        addView(apple, ui.block(12))
        addView(amazon, ui.block(4))
        addView(listen, ui.block(12))
        val allow = ui.button(getString(R.string.player_listen_open) + " ›", Ui.Kind.LINE) { MusicSession.openListenerSettings(this@MainActivity) }
        addView(allow, ui.block(8))
        addView(ui.button("DEEZER ↗", Ui.Kind.LINE) { runCatching { Actions(this@MainActivity, Store(this@MainActivity)).openUrl("https://www.deezer.com/") } }, ui.block(10))
        fun draw() {
            fun word(installed: Boolean) = getString(if (installed) R.string.player_installed else R.string.player_not_installed)
            apple.text = "Apple Music · " + word(MusicSession.installed(this@MainActivity, "applemusic"))
            amazon.text = "Amazon Music · " + word(MusicSession.installed(this@MainActivity, "amazon"))
            val allowed = MusicSession.listening(this@MainActivity)
            listen.text = getString(R.string.player_listen_state, getString(if (allowed) R.string.player_allowed else R.string.player_not_allowed))
            listen.setTextColor(if (allowed) Hud.GREEN else Hud.YELLOW)
            allow.visibility = if (allowed) View.GONE else View.VISIBLE
        }
        val before = playerDraw
        playerDraw = { before(); draw() }
        draw()
    }

    private fun spotifyCard(): LinearLayout = ui.card(Hud.GREEN).apply {
        addView(ui.label("Spotify"))
        val state = ui.text("", 13f, Hud.PAPER_2, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        addView(state, ui.block(8))
        val client = ui.field(getString(R.string.player_client)).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(32)) }
        val box = ui.col()
        addView(box, ui.block(4))
        fun draw() {
            val st = Spotify.status(this@MainActivity)
            val connected = st.optBoolean("connected")
            val wait = st.optBoolean("pending")
            state.text = when {
                connected && !st.optBoolean("lists") -> getString(R.string.player_on) + " · " + getString(R.string.player_relink)
                connected -> getString(R.string.player_on)
                wait -> getString(R.string.player_wait)
                // (1.17) Spotify sent you back but the connection didn't finish: the usual reason, said out loud
                st.optString("error").isNotEmpty() -> getString(R.string.player_off) + "\n" + getString(R.string.player_err_premium)
                else -> getString(R.string.player_off)
            }
            state.setTextColor(if (connected) Hud.GREEN else Hud.PAPER_2)
            box.removeAllViews()
            if (!connected) {
                (client.parent as? ViewGroup)?.removeView(client)
                val saved = st.optString("client")
                if (client.text.isNullOrEmpty() && saved.isNotEmpty()) client.setText(saved)
                box.addView(ui.withPaste(client), ui.block(4))
            }
            // to connect (or to give the lists' permission again): the same button
            box.addView(ui.button(getString(R.string.player_connect) + " ›", Ui.Kind.GREEN) {
                hideKeyboard()
                val id = if (connected) st.optString("client") else client.text.toString()
                Threads.make {
                    val why = runCatching { Spotify.connect(this@MainActivity, id) }.exceptionOrNull()
                    runOnUiThread {
                        // (1.17, «me sale "no se ha podido completar"») a Client ID that isn't 32 letters/numbers says so
                        if (why != null) Toast.makeText(this@MainActivity, if (why.message == "client") R.string.player_err_client else R.string.player_err, Toast.LENGTH_LONG).show()
                        draw()
                    }
                }.start()
            }, ui.block(10))
            if (connected) box.addView(ui.button(getString(R.string.player_disconnect), Ui.Kind.LINE) { Spotify.disconnect(this@MainActivity); draw() }, ui.block(8))
            // the address to register in Spotify's dashboard, and how to
            box.addView(ui.text(getString(R.string.player_redirect), 13f, Hud.PAPER, ui.head), ui.block(16))
            box.addView(ui.text(Spotify.REDIRECT, 13f, Hud.CYAN, ui.mono), ui.block(4))
            val copy = ui.button(getString(R.string.player_copy), Ui.Kind.LINE) {
                (getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager).setPrimaryClip(android.content.ClipData.newPlainText("Spotify redirect URI", Spotify.REDIRECT))
                Toast.makeText(this@MainActivity, R.string.player_copied, Toast.LENGTH_SHORT).show()
            }
            box.addView(copy, ui.block(8))
            box.addView(ui.button(getString(R.string.player_guide) + " ›", Ui.Kind.LINE) { openSub(spotifyGuide) }, ui.block(8))
        }
        playerDraw = { if (!client.hasFocus()) draw() }
        draw()
    }

    /** The steps to connect Spotify, as one of her screens (Ajustes › Reproductor › Cómo conectar Spotify). */
    private fun spotifyGuidePage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.player_guide)))
        val steps = listOf(R.string.player_step1, R.string.player_step2, R.string.player_step3)
        for ((i, step) in steps.withIndex()) {
            addView(ui.card(if (i == 1) Hud.CYAN else Hud.LINE_STRONG).apply {
                addView(ui.text(getString(step), 15f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.18f) })
                if (i == 0) addView(ui.button(getString(R.string.player_dashboard) + " ↗", Ui.Kind.LINE) {
                    runCatching { Actions(this@MainActivity, Store(this@MainActivity)).openUrl("https://developer.spotify.com/dashboard") }
                }, ui.block(10))
                if (i == 1) {
                    addView(ui.text(Spotify.REDIRECT, 14f, Hud.CYAN, ui.mono), ui.block(8))
                    addView(ui.button(getString(R.string.player_copy), Ui.Kind.LINE) {
                        (getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager).setPrimaryClip(android.content.ClipData.newPlainText("Spotify redirect URI", Spotify.REDIRECT))
                        Toast.makeText(this@MainActivity, R.string.player_copied, Toast.LENGTH_SHORT).show()
                    }, ui.block(10))
                }
            }, ui.block(12))
        }
        addView(ui.text(getString(R.string.player_note), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(14))
    }

    /** The steps to connect TIDAL (Ajustes › Reproductor › Cómo conectar TIDAL). */
    private fun tidalGuidePage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.player_tidal_guide)))
        val steps = listOf(R.string.player_tidal_step1, R.string.player_tidal_step2, R.string.player_tidal_step3)
        for ((i, step) in steps.withIndex()) {
            addView(ui.card(if (i == 1) Hud.CYAN else Hud.LINE_STRONG).apply {
                addView(ui.text(getString(step), 15f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.18f) })
                if (i == 0) addView(ui.button(getString(R.string.player_tidal_dashboard) + " ↗", Ui.Kind.LINE) {
                    runCatching { Actions(this@MainActivity, Store(this@MainActivity)).openUrl("https://developer.tidal.com/dashboard") }
                }, ui.block(10))
                if (i == 1) {
                    addView(ui.text(Tidal.REDIRECT, 14f, Hud.CYAN, ui.mono), ui.block(8))
                    addView(ui.button(getString(R.string.player_copy), Ui.Kind.LINE) { copyRedirect(Tidal.REDIRECT) }, ui.block(10))
                }
            }, ui.block(12))
        }
    }

    /** The steps to connect YouTube Music with Google's device code (Ajustes › Reproductor › Cómo conectar YouTube Music). */
    private fun ytmGuidePage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.player_ytm_guide)))
        val steps = listOf(R.string.player_ytm_step1, R.string.player_ytm_step2, R.string.player_ytm_step3, R.string.player_ytm_step4, R.string.player_ytm_step5)
        for ((i, step) in steps.withIndex()) {
            addView(ui.card(if (i == 2) Hud.MANE else Hud.LINE_STRONG).apply {
                addView(ui.text(getString(step), 15f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.18f) })
                if (i == 0) addView(ui.button(getString(R.string.player_ytm_console) + " ↗", Ui.Kind.LINE) {
                    runCatching { Actions(this@MainActivity, Store(this@MainActivity)).openUrl("https://console.cloud.google.com") }
                }, ui.block(10))
            }, ui.block(12))
        }
    }

    // (1.17) the menu's rows that show a live status (Listos, the AI's name, on or off), refreshed by refresh()
    private val settingStates = ArrayList<() -> Unit>()

    // (1.11.0, Emma: "en ajustes debe ser otro menú donde estén los ajustes agrupados en pantallas, clicables"):
    // only the menu here; each group is its own screen, with its way back. (1.13.0: the search moved to the top
    // of the whole app.) (1.17) the groups under seven headings, in this order; the keys stay the same for the tour and search.
    private fun settingsPage() = page {
        addView(ui.label(getString(R.string.tab_settings)))
        addView(ui.text(getString(R.string.set_intro_short), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // (1.17) the two things you change most, right here with no screen to open: her ears («Oye Capri») and her voice out loud.
        // (The rows below already open voice, AI, account and permissions, so no second set of buttons.)
        val quick = ui.card(Hud.LINE_STRONG)
        fun quickSwitch(label: String, sw: LinearLayout) = ui.row().apply {
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = ui.dpi(48)
            addView(ui.text(label, 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(sw, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        }
        quick.addView(quickSwitch("«Oye Capri»", switchRow(true, false, { Ears.enabled(this@MainActivity) }) { want ->
            if (want != Ears.enabled(this@MainActivity)) toggleVoice()
        }))
        quick.addView(View(this@MainActivity).apply { setBackgroundColor(Hud.LINE_STRONG) }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
        quick.addView(quickSwitch(getString(R.string.voice_speak), switchRow(true, false, { Store(this@MainActivity).configFlag("speak", true) }) {
            CapriSettings.set(this@MainActivity, "speak", it)
        }))
        quick.addView(View(this@MainActivity).apply { setBackgroundColor(Hud.LINE_STRONG) }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
        // (1.18) «Modo fácil»: bigger letters and only the buttons you need; the screen restarts to apply it
        quick.addView(quickSwitch(getString(R.string.easy_title), switchRow(true, false, { Easy.on(this@MainActivity) }) { want ->
            if (want != Easy.on(this@MainActivity)) { Easy.set(this@MainActivity, want); recreate() }
        }))
        addView(quick, ui.block(12))
        // (1.12.0, Emma: "íconos de perfil, fotos de perfil, nombres… ahí lo presionas en lugar de ajustes personales")
        // (1.17) «You» is the profile card, first and unchanged, under its heading
        settingHeading(R.string.set_sec_you, 14)
        addView(profileCard().also { entries["personal"] = it }, ui.block(10))
        settingHeading(R.string.set_sec_voice)
        settingCard(SettingsLayout.common[0])
        settingHeading(R.string.set_sec_ai)
        settingCard(SettingsLayout.common[1])
        settingHeading(R.string.set_sec_screen)
        settingCard(SettingsLayout.common[2])
        settingHeading(R.string.set_sec_phone)
        settingCard(SettingsLayout.common[3])
        // (1.17.x) the rarely used rows, folded under «Avanzado» (nothing removed; search and the tour open them)
        settingAdvanced(SettingsLayout.advanced)
        settingHeading(R.string.set_sec_help)
        // (1.16.x, Emma: «un botón de tutoriales») her tutorials on TikTok, now under Help
        addView(ui.text(getString(R.string.ui16_tutorials_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(0))
        addView(ui.button(getString(R.string.ui16_tutorials) + " ↗", Ui.Kind.LINE) { openTutorials() }, ui.block(8))
        settingCard(SettingsLayout.help)
    }

    /** (1.17) A section heading: a small mono label in cyan, uppercase. */
    private fun LinearLayout.settingHeading(text: Int, top: Int = 18) {
        addView(ui.text(getString(text).uppercase(), 11f, Hud.CYAN, ui.mono).apply { letterSpacing = 0.12f }, ui.block(top))
    }

    /** (1.17) One section's rows: stacked in one panel, a hairline between them, no plate on each row. */
    private fun LinearLayout.settingCard(keys: List<String>) {
        val panel = ui.card(Hud.LINE_STRONG)
        val rows = keys.mapNotNull { k -> groups.firstOrNull { it.key == k } }
        rows.forEachIndexed { i, g ->
            if (i > 0) panel.addView(View(this@MainActivity).apply { setBackgroundColor(Hud.LINE_STRONG) }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
            panel.addView(settingRow(g).also { entries[g.key] = it })
        }
        addView(panel, ui.block(0))
    }

    /**
     * (1.17.x) «Avanzado»: the rows you rarely need, folded under one card. The rows are the same settingRow()s;
     * open or closed is kept in prefs ("app", setAdvOpen). The body is tagged Fold so search and the tour can open it.
     */
    private fun LinearLayout.settingAdvanced(keys: List<String>) {
        settingHeading(R.string.set_sec_adv)
        addView(ui.text(getString(R.string.set_adv_how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val card = ui.card(Hud.LINE_STRONG)
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        val openNow = prefs.getBoolean("setAdvOpen", false)
        val arrow = ui.text(if (openNow) "▾" else "▸", 16f, Hud.YELLOW, ui.mono).apply { setPadding(ui.dpi(10), 0, 0, 0) }
        val header = ui.row().apply {
            isClickable = true
            minimumHeight = ui.dpi(48)
            addView(ui.text(getString(R.string.set_adv_title), 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(arrow)
        }
        val body = ui.col()
        val rows = keys.mapNotNull { k -> groups.firstOrNull { it.key == k } }
        rows.forEachIndexed { i, g ->
            if (i > 0) body.addView(View(this@MainActivity).apply { setBackgroundColor(Hud.LINE_STRONG) }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))
            body.addView(settingRow(g).also { entries[g.key] = it })
        }
        fun set(on: Boolean) {
            body.visibility = if (on) View.VISIBLE else View.GONE
            arrow.text = if (on) "▾" else "▸"
        }
        set(openNow)
        body.tag = Fold { set(true) }
        header.setOnClickListener {
            glide(card)
            val on = body.visibility != View.VISIBLE
            set(on)
            prefs.edit().putBoolean("setAdvOpen", on).apply()
        }
        ui.pressRow(header)
        card.addView(header)
        card.addView(body, ui.block(8))
        addView(card, ui.block(0))
    }

    /** (1.17) A compact menu row: the group's icon, its name, its status or how (one or two lines) and a chevron. */
    private fun settingRow(g: Group): LinearLayout {
        val wrap = ui.col()
        val row = ui.row().apply {
            minimumHeight = ui.dpi(56)
            setPadding(0, ui.dpi(8), 0, ui.dpi(8))
            isClickable = true
            isFocusable = true
        }
        row.addView(View(this).apply { background = Ui.Icon(g.icon, g.color) }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply { rightMargin = ui.dpi(12) })
        val texts = ui.col()
        texts.addView(ui.text(getString(g.title), 15f, Hud.PAPER, ui.head))
        val how = ui.text(getString(g.how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) } // (1.17 audit) whole sentence, no hard cut at two lines
        texts.addView(how, ui.block(2))
        row.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        row.addView(ui.text("›", 22f, g.color, ui.head).apply { setPadding(ui.dpi(10), 0, 0, 0) })
        ui.pressRow(row)
        row.setOnClickListener { openSub(g.page) }
        wrap.addView(row)
        // (1.17) the live state for three rows; the others keep their how
        when (g.key) {
            "perms" -> settingStates += { how.text = getString(if (Settings.canDrawOverlays(this)) R.string.set_state_ok else R.string.set_state_missing) }
            "ai" -> settingStates += { how.text = getString(R.string.settings_ai_now, aiNowName()) }
            "voice" -> settingStates += { how.text = getString(if (Ears.enabled(this)) R.string.settings_voice_on else R.string.settings_voice_off) }
        }
        // (1.15.3) her mood, live, in the main menu, under her personality row
        if (g.key == "persona") wrap.addView(moodBars(compact = true), ui.block(10))
        return wrap
    }

    /** (1.17) The AI she uses now, by name (the same names as the Language, AI line in refresh()). */
    private fun aiNowName(): String {
        val p = CapriSettings.provider(this)
        return when (p) {
            "pollinations" -> getString(R.string.main_ai_free)
            "ollama" -> getString(R.string.main_ai_pc) + " · " + CapriSettings.ollamaHost(this)
            "custom" -> getString(R.string.main_ai_custom)
            else -> CapriSettings.KEYED.firstOrNull { it.id == p }?.name ?: p
        }
    }

    // ---------- Personalidad de Capri (1.15.3) ----------

    private val moodUpdaters = ArrayList<() -> Unit>()
    private val personaIds = listOf("tender" to R.string.pers_tender, "tsundere" to R.string.pers_tsundere, "calm" to R.string.pers_calm,
        "playful" to R.string.pers_playful, "bossy" to R.string.pers_bossy, "curious" to R.string.pers_curious,
        "jealous" to R.string.pers_jealous, "joker" to R.string.pers_joker, "dramatic" to R.string.pers_dramatic, "relaxed" to R.string.pers_relaxed)

    /** Four bars (joy, anger, sadness, boredom) and, unless compact, her bond with you; they follow her saved feelings. */
    private fun moodBars(compact: Boolean): View {
        val col = ui.col()
        fun bar(label: Int, color: Int, read: (Store) -> Int): () -> Unit {
            val name = ui.text(getString(label), 11f, Hud.PAPER_2, ui.mono).apply { letterSpacing = 0.04f }
            val num = ui.text("0", 11f, Hud.PAPER_2, ui.mono)
            val fill = View(this).apply { background = Hud.Plate(color, 0, cut = ui.dp(3f), stroke = 0f, offset = 0f) }
            val rest = View(this)
            val track = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                background = Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(3f), stroke = ui.dp(1f), offset = 0f)
                setPadding(ui.dpi(2), ui.dpi(2), ui.dpi(2), ui.dpi(2))
                addView(fill, LinearLayout.LayoutParams(0, ui.dpi(if (compact) 6 else 10), 0f))
                addView(rest, LinearLayout.LayoutParams(0, ui.dpi(if (compact) 6 else 10), 100f))
            }
            val head = ui.row().apply {
                addView(name, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(num)
            }
            col.addView(head, ui.block(if (compact) 4 else 8))
            col.addView(track, ui.block(2))
            return {
                val v = read(Store(this)).coerceIn(0, 100)
                num.text = "$v"
                (fill.layoutParams as LinearLayout.LayoutParams).weight = v.toFloat()
                (rest.layoutParams as LinearLayout.LayoutParams).weight = (100 - v).toFloat()
                track.requestLayout()
            }
        }
        fun feel(key: String, def: Int) = { st: Store -> st.configObject("feelingsState")?.optDouble(key, def.toDouble())?.toInt() ?: def }
        val ups = ArrayList<() -> Unit>()
        ups += bar(R.string.mood_joy, Hud.YELLOW, feel("joy", 60))
        ups += bar(R.string.mood_anger, Hud.RED, feel("anger", 0))
        ups += bar(R.string.mood_sad, Hud.CYAN, feel("sad", 0))
        ups += bar(R.string.mood_bored, Hud.MANE, feel("bored", 20))
        if (!compact) ups += bar(R.string.mood_bond, Hud.GREEN) { st -> ((st.configObject("bond")?.optDouble("xp", 0.0) ?: 0.0) / 10.0).toInt() }
        val update = { ups.forEach { it() } }
        moodUpdaters += update
        update()
        return col
    }

    // (1.15.3, Emma: "cambia todo lo que tiene que ver con su personalidad en una pantalla aparte… se podría seleccionar más de 1…
    // las barras de ánimo") her personalities (several at once), her own moods with live bars, being jealous when you are away,
    // the bond and talking on her own
    private fun personaPage(): View = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_persona)))
        val store = Store(this@MainActivity)
        fun on(key: String, default: Boolean, title: Int, how: Int, color: Int = Hud.MANE) {
            addView(ui.card(color).apply {
                addView(ui.label(getString(title)))
                addView(ui.text(getString(how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                addView(choice(listOf(R.string.off to false, R.string.on to true),
                    { store.configFlag(key, default) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, key, it) }, ui.block(8))
            }, ui.block(12))
        }
        // her mood now, live
        addView(ui.card(Hud.RED).apply {
            addView(ui.label(getString(R.string.persona_mood)))
            addView(ui.text(getString(R.string.persona_mood_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(moodBars(compact = false), ui.block(10))
        }, ui.block(12))
        on("feelings", true, R.string.feelings_title, R.string.feelings_how)
        on("realMode", false, R.string.real_mode_title, R.string.real_mode_how) // (1.16.0) speaks as if she were real (chat.js persona)
        // her personalities: as many as you like
        addView(ui.card(Hud.MANE).apply {
            addView(ui.label(getString(R.string.pers_title)))
            addView(ui.text(getString(R.string.pers_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            fun read(): MutableSet<String> {
                val arr = store.configObjectArray("personalityModes")
                val saved = (0 until arr.length()).map { arr.optString(it) }
                val old = store.configString("personality")
                return (if (store.configObjectHas("personalityModes")) saved else listOfNotNull(old?.takeIf { it != "default" })).toMutableSet()
            }
            var picked = read()
            var editedAt = 0L
            val chips = personaIds.map { (id, label) ->
                ui.text(getString(label).uppercase(), 11f, Hud.PAPER, ui.mono).apply {
                    gravity = Gravity.CENTER
                    letterSpacing = 0.04f
                    isClickable = true
                    setPadding(ui.dpi(4), ui.dpi(12), ui.dpi(4), ui.dpi(12))
                } to id
            }
            fun draw() {
                for ((b, id) in chips) {
                    val on = id in picked
                    b.setTextColor(if (on) Hud.INK else Hud.PAPER_2)
                    b.background = if (on) Hud.Plate(Hud.GREEN, 0, cut = ui.dp(6f), stroke = 0f, offset = 0f)
                    else Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
                }
            }
            for ((b, id) in chips) b.setOnClickListener {
                if (!picked.remove(id)) picked.add(id)
                editedAt = System.currentTimeMillis()
                CapriSettings.set(this@MainActivity, "personalityModes", org.json.JSONArray(personaIds.map { it.first }.filter { it in picked }))
                draw()
            }
            for (row in chips.chunked(2)) {
                val r = ui.row()
                for ((b, _) in row) r.addView(b, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) })
                if (row.size == 1) r.addView(View(this@MainActivity), LinearLayout.LayoutParams(0, 1, 1f))
                addView(r, ui.block(6))
            }
            draw()
            choices.add { if (System.currentTimeMillis() - editedAt > 3000) { picked = read(); draw() } }
        }, ui.block(12))
        // (1.17, community) what you are to her: she treats you that way, optional
        addView(ui.card(Hud.RED).apply {
            addView(ui.label(getString(R.string.rel_title)))
            addView(ui.text(getString(R.string.rel_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf(getString(R.string.rel_auto) to "auto", getString(R.string.rel_friend) to "friend", getString(R.string.rel_best) to "best",
                getString(R.string.rel_partner) to "partner", getString(R.string.rel_spouse) to "spouse"),
                { store.configString("relation") ?: "auto" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "relation", it) }, ui.block(8))
        }, ui.block(12))
        on("awayJealous", true, R.string.away_title, R.string.away_how, Hud.RED)
        on("bondEnabled", true, R.string.bond_title, R.string.bond_how, Hud.GREEN)
        on("spontaneous", false, R.string.spont_title, R.string.spont_how, Hud.CYAN)
        // (1.17) she asks about real things in your life ("¿cómo te fue en el examen?"): how often, or never (initiative.js)
        addView(ui.text(getString(R.string.initiative_title), 14f, Hud.PAPER, ui.head), ui.block(14))
        addView(ui.text(getString(R.string.initiative_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(choice(listOf(R.string.off to "off", R.string.initiative_low to "low", R.string.initiative_normal to "normal", R.string.initiative_high to "high"),
            { Store(this@MainActivity).configString("initiative") ?: "low" }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "initiative", it) }, ui.block(6))
    }

    // ---------- Ajustes › Noticias (1.16.0) ----------

    /** (1.16.0, Emma: "que deje seleccionar varios temas… y varias fuentes") the topics, your own interests and the
     *  sources of her news (NewsPrefs.kt, news.js). Every tap is saved at once. */
    private fun newsPrefsPage(): View = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_news)))
        addView(ui.text(getString(R.string.news_intro), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val cat = NewsPrefs.catalog(this@MainActivity, NewsFeed.lang(this@MainActivity))
        var (topics, interests, sources) = NewsPrefs.read(this@MainActivity)
        var editedAt = 0L
        val redraws = mutableListOf<() -> Unit>()
        fun save() {
            editedAt = System.currentTimeMillis()
            NewsPrefs.save(this@MainActivity, cat.topics.map { it.id }.filter { it in topics }, interests, sources)
            redraws.forEach { it() }
        }
        fun chip(label: String) = ui.text(label.uppercase(), 11f, Hud.PAPER, ui.mono).apply {
            gravity = Gravity.CENTER
            letterSpacing = 0.04f
            isClickable = true
            setPadding(ui.dpi(4), ui.dpi(12), ui.dpi(4), ui.dpi(12))
        }
        fun paint(b: TextView, on: Boolean, color: Int) {
            b.setTextColor(if (on) Hud.INK else Hud.PAPER_2)
            b.background = if (on) Hud.Plate(color, 0, cut = ui.dp(6f), stroke = 0f, offset = 0f)
            else Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
        }
        fun LinearLayout.grid(items: List<TextView>) {
            for (row in items.chunked(2)) {
                val r = ui.row()
                for (b in row) r.addView(b, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) })
                if (row.size == 1) r.addView(View(this@MainActivity), LinearLayout.LayoutParams(0, 1, 1f))
                addView(r, ui.block(6))
            }
        }
        /** A line to type in and its «Añadir»; [add] says whether it was taken. */
        fun LinearLayout.adder(hint: Int, add: (String) -> Boolean) {
            val field = ui.field(getString(hint)).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(80)) }
            val go = {
                val t = field.text.toString()
                if (t.isNotBlank()) {
                    if (add(t)) field.setText("") else Toast.makeText(this@MainActivity, R.string.news_cant_add, Toast.LENGTH_SHORT).show()
                }
            }
            field.imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_DONE
            field.setOnEditorActionListener { _, _, _ -> go(); true }
            addView(ui.row().apply {
                addView(field, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(ui.button(getString(R.string.news_add), Ui.Kind.LINE) { go() }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = ui.dpi(8) })
            }, ui.block(8))
        }
        /** Tappable «✕ name» chips for a list you typed yourself. */
        fun LinearLayout.removable(list: () -> List<String>, label: (String) -> String, remove: (String) -> Unit, color: Int) {
            val box = ui.col()
            addView(box, ui.block(4))
            redraws.add {
                box.removeAllViews()
                box.grid(list().map { x -> chip("✕ " + label(x)).apply { paint(this, true, color); setOnClickListener { remove(x); save() } } })
            }
        }

        // topics: as many as you like; none = the day's top stories
        addView(ui.card(Hud.YELLOW).apply {
            addView(ui.label(getString(R.string.news_topics)))
            addView(ui.text(getString(R.string.news_topics_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val chips = cat.topics.map { t -> chip(t.label).also { b -> b.setOnClickListener { if (!topics.remove(t.id)) topics.add(t.id); save() } } to t.id }
            addView(ui.col().apply { grid(chips.map { it.first }) }, ui.block(6))
            redraws.add { for ((b, id) in chips) paint(b, id in topics, Hud.YELLOW) }
        }, ui.block(12))

        // your own interests: any words (a film, a game, a band)
        addView(ui.card(Hud.CYAN).apply {
            addView(ui.label(getString(R.string.news_interests)))
            addView(ui.text(getString(R.string.news_interests_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            adder(R.string.news_interest_hint) { typed ->
                val x = NewsPrefs.cleanInterest(typed)
                if (x.isEmpty() || interests.size >= 10) return@adder false
                if (interests.none { it.equals(x, ignoreCase = true) }) interests.add(x)
                save(); true
            }
            removable({ interests }, { it }, { interests.remove(it) }, Hud.CYAN)
        }, ui.block(12))

        // sources: none marked = every source Google News has
        addView(ui.card(Hud.GREEN).apply {
            addView(ui.label(getString(R.string.news_sources)))
            addView(ui.text(getString(R.string.news_sources_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val all = chip(getString(R.string.news_all_sources)).apply { setOnClickListener { sources.clear(); save() } }
            addView(all, ui.block(8))
            redraws.add { paint(all, sources.isEmpty(), Hud.GREEN) }
            val known = cat.sources.map { it.site }.toSet()
            for ((group, name) in cat.groups) {
                val inGroup = cat.sources.filter { it.group == group }
                if (inGroup.isEmpty()) continue
                addView(ui.text(name.uppercase(), 12f, Hud.PAPER, ui.head), ui.block(12))
                val chips = inGroup.map { s -> chip(s.name).also { b ->
                    b.setOnClickListener {
                        if (!sources.remove(s.site)) { if (sources.size >= 20) { Toast.makeText(this@MainActivity, R.string.news_cant_add, Toast.LENGTH_SHORT).show(); return@setOnClickListener }; sources.add(s.site) }
                        save()
                    }
                } to s.site }
                addView(ui.col().apply { grid(chips.map { it.first }) }, ui.block(4))
                redraws.add { for ((b, site) in chips) paint(b, site in sources, Hud.GREEN) }
            }
            // one of your own, by its address
            addView(ui.text(getString(R.string.news_own_source), 12f, Hud.PAPER, ui.head), ui.block(14))
            adder(R.string.news_own_source_hint) { typed ->
                val site = NewsPrefs.cleanSite(typed)
                if (site.isEmpty() || sources.size >= 20) return@adder false
                if (site !in sources) sources.add(site)
                save(); true
            }
            removable({ sources.filter { it !in known } }, { it }, { sources.remove(it) }, Hud.GREEN)
        }, ui.block(12))

        redraws.forEach { it() }
        choices.add {
            if (System.currentTimeMillis() - editedAt > 3000) {
                val now = NewsPrefs.read(this@MainActivity)
                topics = now.first; interests = now.second; sources = now.third
                redraws.forEach { it() }
            }
        }
    }

    // ---------- Search (1.13.0): anything in the app, from the top ----------

    private lateinit var mainCol: LinearLayout
    private lateinit var searchBar: LinearLayout
    private lateinit var searchField: EditText
    private lateinit var searchPanel: ScrollView
    private lateinit var searchList: LinearLayout
    private var searchIndex: List<Hit>? = null
    /** The cards and buttons the guided tour lights up ("news:cmds", "funcs:scan"...). */
    private val spots = HashMap<String, View>()

    /** A thing the search can take you to: its screen (a tab, or a screen of Ajustes), the view to scroll to, and the words it's found by. */
    private class Hit(val tab: Int, val sub: View?, val target: View, val label: String, val place: String, val key: String, val popup: Boolean = false)

    /** A tag on the body of a folded card: opens it (so a search result inside it can be shown). */
    private class Fold(val open: () -> Unit)

    private fun settingsKey(text: String): String = java.text.Normalizer.normalize(text.lowercase(), java.text.Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim()

    private fun buildSearch() {
        searchField = ui.field(getString(R.string.search_hint)).apply {
            imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH
            inputType = android.text.InputType.TYPE_CLASS_TEXT
            contentDescription = getString(R.string.search_hint)
            setOnFocusChangeListener { _, focus -> if (focus) searchIndex = null } // (dynamic cards: indexed afresh each time)
        }
        val clear = ui.iconText("close", Hud.PAPER_2, 16f).apply {
            visibility = View.GONE
            setPadding(ui.dpi(12), ui.dpi(6), ui.dpi(4), ui.dpi(6))
            contentDescription = getString(android.R.string.cancel)
            setOnClickListener { closeSearch() }
        }
        // (1.15.0) the right side is the campanita's (the field stops before it)
        searchBar = ui.row().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(64), ui.dpi(4)) }
        searchBar.addView(ui.iconText("search", Hud.YELLOW, 22f).apply { setPadding(0, 0, ui.dpi(10), 0); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO })
        searchBar.addView(searchField, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        searchBar.addView(clear)
        searchList = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(10), ui.dpi(20), ui.dpi(110)) }
        searchPanel = ScrollView(this).apply { visibility = View.GONE; isFillViewport = true; addView(searchList) }
        searchField.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                val terms = settingsKey(s?.toString().orEmpty()).split(' ').filter { it.isNotBlank() }
                clear.visibility = if (s.isNullOrEmpty()) View.GONE else View.VISIBLE
                content.visibility = if (terms.isEmpty()) View.VISIBLE else View.GONE
                searchPanel.visibility = if (terms.isEmpty()) View.GONE else View.VISIBLE
                searchList.removeAllViews()
                if (terms.isEmpty()) return
                val all = searchIndex ?: searchHits().also { searchIndex = it }
                val found = all.filter { hit -> terms.all { it in hit.key } }
                    .sortedBy { hit -> if (terms.all { it in settingsKey(hit.label) }) 0 else 1 } // the ones named like that first
                    .take(40)
                if (found.isEmpty()) searchList.addView(ui.text(getString(R.string.search_none), 14f, Hud.PAPER_2, ui.body), ui.block(10))
                for (hit in found) searchList.addView(ui.card(Hud.LINE_STRONG).apply {
                    val row = ui.row()
                    val texts = ui.col()
                    texts.addView(ui.text(hit.label, 15f, Hud.PAPER, ui.head))
                    if (hit.place.isNotEmpty()) texts.addView(ui.text(hit.place.uppercase(), 11f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.08f }, ui.block(2))
                    row.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                    row.addView(ui.text("›", 22f, Hud.YELLOW, ui.head).apply { setPadding(ui.dpi(10), 0, 0, 0) })
                    addView(row)
                    isClickable = true
                    setOnClickListener { searchGo(hit) }
                }, ui.block(8))
            }
            override fun afterTextChanged(s: android.text.Editable?) {}
        })
    }

    private fun closeSearch() {
        searchField.setText("")
        searchField.clearFocus()
        hideKeyboard()
        // (1.17) on her chat (and the player) the bar goes away again, and her chat gets its round button back
        if (current == TAB_CHAT || current == TAB_MUSIC) searchBar.visibility = View.GONE
        searchFab.visibility = if (current == TAB_CHAT) View.VISIBLE else View.GONE
        callFab.visibility = searchFab.visibility
    }

    /** (1.17) The round search button of her chat: the search bar comes down and takes the keyboard. */
    private fun openSearchFromChat() {
        searchBar.visibility = View.VISIBLE
        searchFab.visibility = View.GONE
        callFab.visibility = View.GONE
        searchField.requestFocus()
        val imm = getSystemService(InputMethodManager::class.java)
        imm?.showSoftInput(searchField, InputMethodManager.SHOW_IMPLICIT)
    }

    /** (1.17) The section switch: two equal segments (Mi Capri: Estilo, Funciones; Ocio: Música, Juegos), shown by show(). */
    private fun buildSectionBar(): LinearLayout {
        val row = ui.row()
        for (k in 0 until 2) {
            val seg = ui.text("", 12f, Hud.PAPER_2, ui.mono).apply {
                gravity = Gravity.CENTER
                letterSpacing = 0.04f
                isClickable = true
                setPadding(ui.dpi(8), ui.dpi(8), ui.dpi(8), ui.dpi(8))
                setOnClickListener { v -> show(v.tag as Int) }
            }
            sectionViews.add(seg)
            row.addView(seg, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) })
        }
        return row
    }

    /** Takes you to what a result is: its screen, its folded card opened, scrolled to. */
    private fun searchGo(hit: Hit) {
        closeSearch()
        if (hit.popup) return openBell() // (1.15.0) the campanita's popup: updates and news
        if (hit.sub != null) openSub(hit.sub, animate = false) else show(hit.tab, animate = false)
        var up: android.view.ViewParent? = hit.target.parent
        while (up != null) { ((up as? View)?.tag as? Fold)?.open?.invoke(); up = up.parent }
        val scroll = hit.sub as? ScrollView ?: tabs[hit.tab].page as? ScrollView ?: return
        if (hit.target === scroll) return
        scroll.postDelayed({
            if (!hit.target.isAttachedToWindow) return@postDelayed
            val bounds = android.graphics.Rect()
            hit.target.getDrawingRect(bounds)
            scroll.offsetDescendantRectToMyCoords(hit.target, bounds)
            scroll.smoothScrollTo(0, (bounds.top - ui.dpi(16)).coerceAtLeast(0))
        }, 150)
    }

    /** Everything that can be found: the tabs, the screens of Ajustes and each titled thing inside them (folded or not). */
    private fun searchHits(): List<Hit> = buildList {
        val skip = setOf(getString(R.string.on).lowercase(), getString(R.string.off).lowercase())
        fun textOf(v: View): String = when (v) {
            is EditText -> ""
            is TextView -> v.text.toString()
            is ViewGroup -> (0 until v.childCount).joinToString(" ") { textOf(v.getChildAt(it)) }
            else -> ""
        }
        fun walk(view: View, tab: Int, sub: View?, place: String) {
            if (view is TextView) {
                if (view is EditText) return
                val raw = view.text.toString().trim()
                val title = raw.removePrefix("// ").trim()
                val titled = view.typeface == ui.head || view.typeface == ui.mono || view.isClickable
                if (titled && title.length in 4..100 && title.lowercase() !in skip && !title.startsWith("‹") && !Regex("^v\\d").containsMatchIn(title)) {
                    // a card's title is found by everything its card says, too
                    val about = if (raw.startsWith("// ")) textOf(view.parent as? View ?: view) else place
                    add(Hit(tab, sub, view, title, place, settingsKey("$title $about")))
                }
            } else if (view is ViewGroup) {
                for (i in 0 until view.childCount) walk(view.getChildAt(i), tab, sub, place)
            }
        }
        val names = listOf(R.string.tab_chat, R.string.tab_news, R.string.tab_games, R.string.tab_funcs, R.string.tab_style, R.string.tab_music, R.string.tab_settings, R.string.tab_cmds)
        for ((i, n) in names.withIndex()) {
            val name = getString(n)
            add(Hit(i, null, tabs[i].page, name, "", settingsKey(name + if (i == TAB_CMDS) " " + getString(R.string.cmds_intro) else "")))
            if (i in listOf(TAB_NEWS, TAB_GAMES, TAB_FUNCS, TAB_STYLE, TAB_CMDS)) walk(tabs[i].page, i, null, name)
        }
        fun rootOf(page: View): Group? {
            var p = page
            while (true) p = parentOf[p] ?: break
            return groups.firstOrNull { it.page === p }
        }
        for (group in groups) {
            val title = getString(group.title)
            add(Hit(TAB_SETTINGS, group.page, group.page, title, getString(R.string.tab_settings), settingsKey("$title ${getString(group.how)}")))
            walk(group.page, TAB_SETTINGS, group.page, title)
        }
        for ((page, _) in parentOf) {
            val root = rootOf(page) ?: continue
            walk(page, TAB_SETTINGS, page, getString(root.title))
        }
        // (1.15.0) the campanita's popup (updates, the tour, the versions, the news) opens from here
        if (::bellPage.isInitialized) {
            val title = getString(R.string.news_feed_title)
            val desc = getString(R.string.news_feed_title)
            add(Hit(TAB_NEWS, null, bellBtn, title, desc, settingsKey("$title $desc ${textOf(bellPage)}"), popup = true))
        }
    }.distinctBy { (it.sub ?: it.target) to it.label }

    // ---------- Folded cards (1.13.0, Emma: "colapsa todos para que la gente pueda tener visualización de lo que tenemos") ----------

    /**
     * Folds a card: its title (and its first line of text, cut short) stay, everything else opens with a tap on the
     * title. A card that is already one line or two stays as it is.
     */
    private fun fold(card: LinearLayout, open: Boolean = false): LinearLayout {
        if (card.childCount < 3) return card
        val title = card.getChildAt(0) as? TextView ?: return card
        val rest = (1 until card.childCount).map { card.getChildAt(it) }
        val line = rest.first() as? TextView
        val fullHow = line?.text?.toString() ?: ""
        card.removeAllViews()
        val head = ui.col().apply { addView(title) }
        if (line != null) head.addView(line, ui.block(6))
        val body = ui.col()
        for (v in rest) if (v !== line) body.addView(v, v.layoutParams)
        val arrow = ui.text(if (open) "▾" else "▸", 16f, Hud.YELLOW, ui.mono).apply { setPadding(ui.dpi(10), 0, 0, 0) }
        val row = ui.row().apply {
            isClickable = true
            minimumHeight = ui.dpi(48)
            addView(head, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(arrow)
        }
        fun set(on: Boolean) {
            body.visibility = if (on) View.VISIBLE else View.GONE
            arrow.text = if (on) "▾" else "▸"
            // (1.17 audit, Emma: descriptions cut with «…») closed: the first whole sentence (a wall of text made rows huge); open: all
            line?.text = if (on) fullHow else shortHow(fullHow)
            line?.maxLines = if (on) Int.MAX_VALUE else 3
            line?.ellipsize = if (on) null else android.text.TextUtils.TruncateAt.END
        }
        set(open)
        body.tag = Fold { set(true) }
        row.setOnClickListener { glide(card); set(body.visibility != View.VISIBLE) }
        ui.pressRow(row)
        card.addView(row)
        card.addView(body, ui.block(8))
        return card
    }

    /**
     * (1.17) The calm fold, for Funciones: the same card (title, first line, the rest in a body that a tap opens), but
     * quieter. Closed it is a plain row (neutral frame, no echo, the title, one line, a chevron, 56 dp to touch); open
     * it takes its [accent] and the body slides down and fades in (ease-out, 220 ms; a bit quicker closing).
     * The card's children stay [row, body] so «Tu semana» and the search can open it (Fold tag on the body).
     */
    private fun foldCalm(card: LinearLayout, accent: Int, open: Boolean = false, icon: String = "spark"): LinearLayout {
        if (card.childCount < 3) return card
        val title = card.getChildAt(0) as? TextView ?: return card
        val rest = (1 until card.childCount).map { card.getChildAt(it) }
        val line = rest.first() as? TextView
        val fullHow = line?.text?.toString() ?: ""
        card.removeAllViews()
        title.text = title.text.removePrefix("// ").toString().lowercase().replaceFirstChar { it.uppercase() }
        title.setTextColor(Hud.PAPER)
        title.setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, 15f) // (1.17 audit) the same 15/12 as Ajustes' rows
        title.typeface = ui.head
        title.letterSpacing = 0f
        val head = ui.col().apply { addView(title) }
        if (line != null) {
            line.setTextSize(android.util.TypedValue.COMPLEX_UNIT_SP, 12f)
            line.setTextColor(Hud.PAPER_2)
            head.addView(line, ui.block(2))
        }
        val body = ui.col().apply { setPadding(0, ui.dpi(10), 0, ui.dpi(12)) }
        for (v in rest) if (v !== line) body.addView(v, v.layoutParams)
        val chevron = ui.text("›", 22f, accent, ui.mono).apply { setPadding(ui.dpi(12), 0, ui.dpi(2), 0) } // (1.17 audit) coloured like Ajustes
        val row = ui.row().apply {
            isClickable = true
            minimumHeight = ui.dpi(56)
            gravity = Gravity.CENTER_VERTICAL
            addView(View(this@MainActivity).apply { background = Ui.Icon(icon, accent) }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply { rightMargin = ui.dpi(12) })
            addView(head, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(chevron)
        }
        ui.pressRow(row)
        fun look(on: Boolean) {
            card.background = if (on) ui.plate(accent) else null // (1.17 audit) closed: just a row inside its panel
            chevron.setTextColor(accent)
            // (1.17 audit, Emma: descriptions cut with «…») closed: the first whole sentence (a wall of text made rows huge); open: all
            line?.text = if (on) fullHow else shortHow(fullHow)
            line?.maxLines = if (on) Int.MAX_VALUE else 3
            line?.ellipsize = if (on) null else android.text.TextUtils.TruncateAt.END
        }
        var shown = open
        fun set(on: Boolean, animate: Boolean) {
            if (on == shown && body.visibility == (if (on) View.VISIBLE else View.GONE)) return
            shown = on
            look(on)
            val rot = if (on) 90f else 0f
            if (!animate || ui.motionLevel == 0 || !card.isLaidOut) {
                body.visibility = if (on) View.VISIBLE else View.GONE
                body.alpha = 1f
                body.layoutParams = body.layoutParams.apply { height = WRAP_CONTENT }
                chevron.rotation = rot
                return
            }
            chevron.animate().rotation(rot).setDuration(200).setInterpolator(android.view.animation.DecelerateInterpolator(2f)).start()
            val lp = body.layoutParams
            val from: Int
            val to: Int
            if (on) {
                body.measure(View.MeasureSpec.makeMeasureSpec(maxOf(1, card.width - card.paddingLeft - card.paddingRight), View.MeasureSpec.EXACTLY),
                    View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED))
                from = 0; to = body.measuredHeight
                lp.height = 0; body.alpha = 0f; body.visibility = View.VISIBLE
            } else { from = body.height; to = 0 }
            body.layoutParams = lp
            ValueAnimator.ofFloat(0f, 1f).apply {
                duration = if (on) 220 else 170
                interpolator = android.view.animation.DecelerateInterpolator(2f)
                addUpdateListener {
                    val f = it.animatedValue as Float
                    body.layoutParams = body.layoutParams.apply { height = (from + (to - from) * f).toInt() }
                    body.alpha = if (on) f else 1f - f
                }
                addListener(object : android.animation.AnimatorListenerAdapter() {
                    override fun onAnimationEnd(animation: android.animation.Animator) {
                        if (shown != on) return // a newer tap took over
                        body.visibility = if (on) View.VISIBLE else View.GONE
                        body.alpha = 1f
                        body.layoutParams = body.layoutParams.apply { height = WRAP_CONTENT }
                    }
                })
                start()
            }
        }
        body.visibility = if (open) View.VISIBLE else View.GONE
        look(open)
        chevron.rotation = if (open) 90f else 0f
        body.tag = Fold { set(true, false) }
        row.setOnClickListener { set(!shown, true) }
        card.setPadding(ui.dpi(14), ui.dpi(4), ui.dpi(14), ui.dpi(if (open) 14 else 4))
        card.addView(row)
        card.addView(body, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        return card
    }

    /** A screen of Ajustes whose cards are long: each one folded (unless there are only a couple). */
    /** (1.17.0) A long note shows two lines and opens on tap (less wall of text in settings). */
    private fun foldNote(t: TextView) {
        t.maxLines = 2; t.ellipsize = android.text.TextUtils.TruncateAt.END
        t.setOnClickListener { val open = t.maxLines != 2; t.maxLines = if (open) 2 else 40; t.ellipsize = if (open) android.text.TextUtils.TruncateAt.END else null }
    }

    private fun foldAll(page: View, openFirst: Boolean = false): View {
        val col = (page as? ScrollView)?.getChildAt(0) as? LinearLayout ?: return page
        val cards = (0 until col.childCount).map { col.getChildAt(it) }.filterIsInstance<LinearLayout>()
            .filter { it.childCount >= 3 && it.getChildAt(0) is TextView && it.background is Hud.Plate }
        if (cards.size >= 3) cards.forEachIndexed { i, c -> fold(c, open = openFirst && i == 0) }
        return page
    }

    /** (1.17) A heading that opens and closes its part of a long card: sectionize() splits the card at these. */
    private fun secHead(text: String): TextView = ui.text(text, 14f, Hud.PAPER, ui.head).also { it.tag = "sec" }

    /** (1.17) A soft open/close: the card glides to its new height (nothing when the app's motion is off). */
    private fun glide(host: ViewGroup) {
        if (ui.motionLevel <= 0) return
        android.transition.TransitionManager.beginDelayedTransition(host,
            android.transition.AutoTransition().setDuration(if (ui.motionLevel > 1) 220L else 120L).setInterpolator(android.view.animation.DecelerateInterpolator(1.6f)))
    }

    /**
     * (1.17, Emma: «las sub-pantallas siguen largas») a screen of Ajustes whose one big card holds many settings: it is cut at each
     * heading made with secHead(). What comes before the first heading stays on top; each part becomes one line (title, arrow) of at
     * least 48 dp that opens its settings in place; only the first part starts open. A card with fewer than three headings is left alone.
     */
    private fun sectionize(page: View): View {
        val col = (page as? ScrollView)?.getChildAt(0) as? LinearLayout ?: return page
        for (card in (0 until col.childCount).map { col.getChildAt(it) }.filterIsInstance<LinearLayout>()) {
            if (card.background !is Hud.Plate) continue
            val kids = (0 until card.childCount).map { card.getChildAt(it) }
            if (kids.count { it.tag == "sec" } < 3) continue
            val params = kids.map { it.layoutParams }
            card.removeAllViews()
            var body: LinearLayout? = null
            var first = true
            kids.forEachIndexed { i, v ->
                if (v.tag == "sec") {
                    val title = v as TextView
                    val arrow = ui.text("▸", 16f, Hud.YELLOW, ui.mono).apply { setPadding(ui.dpi(10), 0, 0, 0) }
                    val b = ui.col().apply { visibility = View.GONE }
                    val head = ui.row().apply {
                        isClickable = true
                        minimumHeight = ui.dpi(48)
                        addView(title, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                        addView(arrow)
                    }
                    fun set(on: Boolean) { b.visibility = if (on) View.VISIBLE else View.GONE; arrow.text = if (on) "▾" else "▸" }
                    head.setOnClickListener { glide(card); set(b.visibility != View.VISIBLE) }
                    ui.pressRow(head)
                    b.tag = Fold { set(true) }
                    // the hairline above each part but the first
                    if (!first) card.addView(View(this).apply { setBackgroundColor(Hud.LINE_STRONG) }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)).apply { topMargin = ui.dpi(4) })
                    card.addView(head, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
                    card.addView(b, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
                    if (first) set(true)
                    first = false
                    body = b
                } else {
                    val target = body ?: card
                    target.addView(v, params[i])
                }
            }
        }
        return page
    }

    // you: your picture (or her icon) and your name, at the top of Ajustes; a tap opens Ajustes personales
    private val avatars = ArrayList<Profile.Avatar>()
    private var profileName: TextView? = null
    private fun profileCard() = ui.card(Hud.YELLOW, Hud.MANE).apply {
        val row = ui.row().apply { gravity = Gravity.CENTER_VERTICAL }
        val face = Profile.Avatar(this@MainActivity).also { avatars += it }
        row.addView(face, LinearLayout.LayoutParams(ui.dpi(64), ui.dpi(64)).apply { rightMargin = ui.dpi(16) })
        val texts = ui.col()
        val name = ui.text("", 20f, Hud.PAPER, ui.head).also { profileName = it }
        texts.addView(name)
        texts.addView(ui.text(getString(R.string.profile_edit) + " ›", 12f, Hud.YELLOW, ui.mono).apply { letterSpacing = 0.08f }, ui.block(4))
        row.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        addView(row)
        isClickable = true
        setOnClickListener { openSub(personal) }
        val draw = { name.text = CapriSettings.name(this@MainActivity).ifBlank { getString(R.string.profile_noname) }; avatars.forEach { it.reload() } }
        draw()
        choices.add(draw)
    }

    // your picture or one of her icons (Ajustes personales, at the top)
    private fun avatarPicker() = ui.card(Hud.YELLOW).apply {
        addView(ui.label(getString(R.string.profile_title)))
        // (1.17) the picture and the photo button side by side; her icons fold under one line (eight big tiles were most of the screen)
        val big = Profile.Avatar(this@MainActivity).also { avatars += it }
        val top = ui.row()
        top.addView(big, LinearLayout.LayoutParams(ui.dpi(72), ui.dpi(72)).apply { rightMargin = ui.dpi(14) })
        top.addView(ui.button(getString(R.string.profile_photo) + " ›", Ui.Kind.GREEN) {
            runCatching {
                @Suppress("DEPRECATION")
                startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE), PICK_AVATAR)
            }
        }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        addView(top, ui.block(8))
        val icons = ui.col().apply { visibility = View.GONE }
        val arrow = ui.text("▸", 16f, Hud.YELLOW, ui.mono)
        val head = ui.row().apply {
            isClickable = true
            minimumHeight = ui.dpi(48)
            addView(ui.text(getString(R.string.profile_icons), 13f, Hud.PAPER_2, ui.body), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(arrow)
            setOnClickListener {
                glide(this@apply)
                val on = icons.visibility != View.VISIBLE
                icons.visibility = if (on) View.VISIBLE else View.GONE
                arrow.text = if (on) "▾" else "▸"
            }
            ui.pressRow(this)
        }
        addView(head, ui.block(6))
        addView(icons)
        val picks = ArrayList<Profile.Avatar>()
        for (line in Profile.ICONS.indices.chunked(4)) {
            val r = ui.row()
            for (i in line) {
                val a = Profile.Avatar(this@MainActivity, i).apply {
                    isClickable = true
                    setOnClickListener {
                        Profile.setIcon(this@MainActivity, i)
                        picks.forEachIndexed { k, v -> v.picked = k == i }
                        avatars.forEach { it.reload() }
                    }
                }
                picks += a
                r.addView(a, LinearLayout.LayoutParams(0, ui.dpi(56), 1f).apply { rightMargin = ui.dpi(6) })
            }
            icons.addView(r, ui.block(8))
        }
        val mark = { val c = Profile.choice(this@MainActivity).toIntOrNull(); picks.forEachIndexed { k, v -> v.picked = k == c } }
        mark()
        choices.add(mark)
    }

    private fun permsPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_perms)))
        addView(ui.text(getString(R.string.g_perms_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // what she's allowed to do on your phone (1.9.0: here, no longer a tab of its own)
        addView(ui.card(Hud.GREEN).apply {
            addView(ui.label(getString(R.string.tab_perms)))
            // folded to a line (how many she has), open by itself while a needed one is missing
            val perms = Permissions.all(this@MainActivity)
            val summary = ui.text("", 15f, Hud.PAPER, ui.head)
            addView(summary, ui.block(6))
            val box = ui.col()
            var open = false
            val toggle = ui.button("", Ui.Kind.LINE) {}
            val showPerms = {
                val granted = perms.count { it.granted() }
                val missing = perms.any { it.required && !it.granted() }
                summary.text = getString(R.string.perms_summary, granted, perms.size)
                summary.setTextColor(if (missing) Hud.YELLOW else Hud.GREEN)
                box.visibility = if (open || missing) View.VISIBLE else View.GONE
                toggle.visibility = if (missing) View.GONE else View.VISIBLE
                toggle.text = getString(if (open) R.string.perms_hide else R.string.perms_show).uppercase()
            }
            toggle.setOnClickListener { open = !open; showPerms() }
            addView(toggle, ui.block(10))
            box.addView(ui.text(getString(R.string.perms_intro), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            for ((i, p) in perms.withIndex()) {
                val (view, refresh) = Permissions.row(this@MainActivity, ui, p)
                box.addView(view, ui.block(if (i == 0) 14 else 10))
                permRows.add(refresh)
            }
            // banking apps see her overlay and her notification access as risks: what to do about it
            box.addView(ui.text(getString(R.string.perms_bank_head), 14f, Hud.PAPER, ui.head), ui.block(16))
            box.addView(ui.text(getString(R.string.perms_bank), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(box)
            showPerms()
            choices.add(showPerms)
        }, ui.block(16))

    }

    private fun aiLangPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_ai)))
        addView(ui.text(getString(R.string.g_ai_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // her AI
        addView(ui.card(Hud.GREEN).apply {
            addView(ui.label(getString(R.string.settings_ai)))
            aiText = ui.text("", 17f, Hud.PAPER, ui.head)
            addView(aiText, ui.block(6))
            addView(ui.text(getString(R.string.main_ai_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            // which of them can look at your screen: the question everyone asks
            addView(ui.text(getString(R.string.ai_sees), 13f, Hud.GREEN, ui.body).apply { setLineSpacing(0f, 1.15f); foldNote(this) }, ui.block(8))
            addView(ui.button(getString(R.string.main_ai_pick) + " ›", Ui.Kind.GREEN) {
                startActivity(Intent(this@MainActivity, OnboardingActivity::class.java).putExtra(OnboardingActivity.EXTRA_ONLY, OnboardingActivity.PAGE_AI))
            }, ui.block(12))
            addView(ui.button(getString(R.string.settings_ai_panel) + " ›", Ui.Kind.LINE) { pickAi() }, ui.block(8))
        }, ui.block(16))
        // the app's language, and hers (written in both, so it's found whatever the app is in)
        addView(ui.card(Hud.MANE).apply {
            addView(ui.label(getString(R.string.settings_lang)))
            addView(ui.text(Lang.name(Lang.current(this@MainActivity)), 13f, Hud.PAPER_2, ui.body), ui.block(4))
            // "Automático", then each language in its own name (a new one: Lang.LANGS + its strings),
            // three to a row so the names fit
            val langs = listOf(getString(R.string.lang_auto) to "auto") + Lang.LANGS.map { Lang.name(it) to it }
            for ((n, row) in langs.chunked(3).withIndex()) {
                addView(choiceText(row, { Lang.get(this@MainActivity) }, { a, b -> a == b }) {
                    if (it == Lang.get(this@MainActivity)) return@choiceText
                    Lang.set(this@MainActivity, it)
                    postDelayed({ recreate() }, 350)
                }, ui.block(if (n == 0) 8 else 4))
            }
        }.let { fold(it) }, ui.block(16))


    }

    // (1.12.0, Emma: "los modos van en otro ajuste, que sea solo modos, y el pantalla solo pantalla")
    private fun screenPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_screen)))
        addView(ui.text(getString(R.string.g_screen_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // her look at your screen
        addView(ui.card(Hud.GREEN).apply {
            addView(ui.label(getString(R.string.settings_look)))
            addView(ui.text(getString(R.string.settings_look_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.text(getString(R.string.ai_sees), 13f, Hud.GREEN, ui.body).apply { setLineSpacing(0f, 1.15f); foldNote(this) }, ui.block(6))
            addView(ui.button(getString(R.string.settings_look_now) + " ›", Ui.Kind.GREEN) {
                if (!CapriSettings.tell(org.json.JSONObject().put("look", true))) Toast.makeText(this@MainActivity, R.string.settings_need_on, Toast.LENGTH_LONG).show()
                else moveTaskToBack(true) // out of the way: it's your screen she looks at
            }, ui.block(12))
            lookBtn = ui.button("", Ui.Kind.LINE) {
                val on = !(CapriService.current?.eyes?.live ?: false)
                if (!CapriSettings.tell(org.json.JSONObject().put("watchScreen", on))) Toast.makeText(this@MainActivity, R.string.settings_need_on, Toast.LENGTH_LONG).show()
                lookBtn.postDelayed({ refresh() }, 1500)
            }
            addView(lookBtn, ui.block(8))
            addView(secHead(getString(R.string.screen_interval)), ui.block(12))
            addView(ui.text(getString(R.string.interval_free), 13f, Hud.PAPER_2, ui.body), ui.block(4))
            for (row in listOf(listOf("10 s" to 10.0, "20 s" to 20.0, "30 s" to 30.0, "45 s" to 45.0), listOf("1 min" to 60.0, "2 min" to 120.0, "3 min" to 180.0, "5 min" to 300.0), listOf("10 min" to 600.0, "15 min" to 900.0, "30 min" to 1800.0, "1 h" to 3600.0))) {
                addView(choiceText(row, { Store(this@MainActivity).configNumber("lookIntervalSec", 300.0) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "lookIntervalSec", it) }, ui.block(4))
            }
            // (1.12.0, community: "una opción para aumentar el delay… el teclado y el globo de Capri se quedan en medio
            // de la pantalla y el escaneo se toma de inmediato") a wait before she takes the picture (look, translate)
            addView(secHead(getString(R.string.settings_snap_delay)), ui.block(14))
            addView(ui.text(getString(R.string.settings_snap_delay_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf("0 s" to 0.0, "1 s" to 1.0, "2 s" to 2.0, "3 s" to 3.0, "5 s" to 5.0, "7 s" to 7.0, "10 s" to 10.0),
                { Store(this@MainActivity).configNumber("snapDelay", 0.0) }, { a, b -> Math.abs(a - b) < 0.5 }) { CapriSettings.set(this@MainActivity, "snapDelay", it) }, ui.block(6))
            // (1.12.0) you shake the phone: she gets dizzy (shake.js)
            addView(secHead(getString(R.string.settings_shake)), ui.block(14))
            addView(ui.text(getString(R.string.settings_shake_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choiceText(listOf(getString(R.string.on) to true, getString(R.string.off) to false),
                { Store(this@MainActivity).configFlag("shake", true) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "shake", it) }, ui.block(6))
        }, ui.block(16))

        // (1.11.0) her pill by the clock and in Samsung's Now Bar (Android 16+, LiveBar.kt)
        if (LiveBar.available()) addView(ui.card(Hud.CYAN).apply {
            addView(ui.label(getString(R.string.live_title), Hud.CYAN))
            addView(ui.text(getString(R.string.live_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(choice(listOf(R.string.live_on to true, R.string.live_off to false), { LiveBar.enabled(this@MainActivity) }, { x, y -> x == y }) {
                LiveBar.setEnabled(this@MainActivity, it)
            }, ui.block(10))
            addView(ui.button(getString(R.string.live_allow) + " ›", Ui.Kind.LINE) { LiveBar.settings(this@MainActivity) }, ui.block(10))
        }, ui.block(16))
            addView(ui.card(Hud.CYAN).apply {
            // (1.17.0, Emma: projecting is about the screen, not the voice) moved here from Voz: her face, big, on a TV or monitor
                addView(ui.label(getString(R.string.cast_title), Hud.CYAN))
                addView(ui.text(getString(R.string.cast_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
                lateinit var castBtn: android.widget.TextView
                fun castLabel() = getString(if (CastScreen.active) R.string.cast_stop else R.string.cast_start).uppercase()
                castBtn = ui.button(getString(R.string.cast_start), Ui.Kind.LINE) {
                    val svc = CapriService.current
                    if (svc == null) Toast.makeText(this@MainActivity, R.string.cast_need_capri, Toast.LENGTH_LONG).show()
                    else when (CastScreen.toggle(svc, this@MainActivity)) {
                        "mirror" -> Toast.makeText(this@MainActivity, R.string.cast_mirror, Toast.LENGTH_LONG).show() // her face fills this screen (and a mirroring TV)
                        "fail" -> Toast.makeText(this@MainActivity, R.string.cast_none, Toast.LENGTH_LONG).show()
                    }
                    castBtn.postDelayed({ castBtn.text = castLabel() }, 300)
                }
                addView(castBtn, ui.block(6))
                // (1.13.4) the system's own screen to connect a TV (Smart View, Chromecast…)
                addView(ui.button(getString(R.string.cast_connect), Ui.Kind.LINE) {
                    if (!CastScreen.openConnect(this@MainActivity)) Toast.makeText(this@MainActivity, R.string.cast_none, Toast.LENGTH_LONG).show()
                }, ui.block(6))
        }, ui.block(16))
    }

    private fun modesPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_modes_only)))
        addView(ui.text(getString(R.string.g_modes_only_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // her modes: gamer (by hand or on its own), her tips while you play, streaming
        addView(ui.card(Hud.GREEN).apply {
            addView(ui.label(getString(R.string.settings_modes)))
            // gamer mode: small in a corner, untouchable, no cards, no ears (only while she's on)
            addView(secHead(getString(R.string.settings_gamer)), ui.block(10))
            addView(ui.text(getString(R.string.settings_gamer_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { CapriService.gamer }, { a, b -> a == b }) {
                if (!CapriSettings.tell(org.json.JSONObject().put("gamer", it))) Toast.makeText(this@MainActivity, R.string.settings_need_on, Toast.LENGTH_LONG).show()
            }, ui.block(6))
            // (1.17, community) her speech bubbles while gamer mode is on: off = only heard, never covering the game
            addView(secHead(getString(R.string.settings_gamer_bubbles)), ui.block(12))
            addView(ui.text(getString(R.string.settings_gamer_bubbles_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("gamerBubbles", true) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "gamerBubbles", it) }, ui.block(6))
            // …or on its own when a game is in front (needs Android's "Acceso de uso"; off unless you want it)
            addView(secHead(getString(R.string.settings_gamer_auto)), ui.block(12))
            addView(ui.text(getString(R.string.settings_gamer_auto_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { GameWatch.enabled(this@MainActivity) && GameWatch.allowed(this@MainActivity) }, { a, b -> a == b }) {
                GameWatch.setEnabled(this@MainActivity, it)
                if (it && !GameWatch.allowed(this@MainActivity)) {
                    Toast.makeText(this@MainActivity, R.string.settings_gamer_auto_grant, Toast.LENGTH_LONG).show()
                    Vendor.usageAccess(this@MainActivity)
                }
            }, ui.block(6))
            // her tips while you play (1.9.0: coach.js)
            addView(secHead(getString(R.string.settings_game_tips)), ui.block(12))
            addView(ui.text(getString(R.string.settings_game_tips_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("gameTips", true) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "gameTips", it) }, ui.block(6))
            // streaming mode: she reads your live's comments off your screen and answers them (1.9.0: stream.js)
            // (1.14.0, Emma: "que Capri siempre tenga noticias del día que dar con voz") her spontaneous remarks include the day's headlines
            addView(secHead(getString(R.string.settings_daily_news)), ui.block(14))
            addView(ui.text(getString(R.string.settings_daily_news_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Store(this@MainActivity).configFlag("dailyNews", true) }, { a, b -> a == b }) {
                CapriSettings.set(this@MainActivity, "dailyNews", it)
            }, ui.block(6))
            // (1.16.0) what her news are about, and from where: Ajustes › Noticias
            addView(ui.button(getString(R.string.news_pick) + " ›", Ui.Kind.LINE) { groups.firstOrNull { it.key == "news" }?.let { openSub(it.page) } }, ui.block(8))
            addView(secHead(getString(R.string.settings_streaming)), ui.block(14))
            addView(ui.text(getString(R.string.settings_streaming_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { CapriService.running && Store(this@MainActivity).configFlag("streaming", false) }, { a, b -> a == b }) {
                if (!CapriService.running) Toast.makeText(this@MainActivity, R.string.settings_streaming_start, Toast.LENGTH_LONG).show()
                else CapriSettings.set(this@MainActivity, "streaming", it)
            }, ui.block(6))
            addView(secHead(getString(R.string.stream_interval)), ui.block(12))
            addView(ui.text(getString(R.string.interval_free), 13f, Hud.PAPER_2, ui.body), ui.block(4))
            for (row in listOf(listOf("10 s" to 10.0, "20 s" to 20.0, "30 s" to 30.0, "45 s" to 45.0), listOf("1 min" to 60.0, "2 min" to 120.0, "3 min" to 180.0, "5 min" to 300.0), listOf("10 min" to 600.0, "15 min" to 900.0, "30 min" to 1800.0, "1 h" to 3600.0))) {
                addView(choiceText(row, { Store(this@MainActivity).configNumber("streamIntervalSec", 45.0) }, { a, b -> a == b }) { CapriSettings.set(this@MainActivity, "streamIntervalSec", it) }, ui.block(4))
            }
            addView(ui.text(getString(R.string.live_link_how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(10))
            val streamUrl = ui.field(getString(R.string.live_link_url)).apply {
                setText(Store(this@MainActivity).configString("streamUrl") ?: "")
                filters = arrayOf(android.text.InputFilter.LengthFilter(500))
            }
            val streamKey = ui.field(getString(R.string.live_link_key), secret = true).apply {
                filters = arrayOf(android.text.InputFilter.LengthFilter(300))
            }
            val streamPrefix = ui.field(getString(R.string.live_prefix_hint)).apply {
                setText(Store(this@MainActivity).configString("streamPrefix") ?: "")
                filters = arrayOf(android.text.InputFilter.LengthFilter(12))
            }
            addView(streamUrl, ui.block(6)); addView(streamKey, ui.block(6)); addView(streamPrefix, ui.block(6))
            addView(ui.button(getString(R.string.live_link_save), Ui.Kind.LINE) {
                val input = streamKey.text.toString().trim()
                val sealed = if (input.isEmpty()) null else runCatching { Store(this@MainActivity).seal(input) }.getOrNull()
                if (input.isNotEmpty() && sealed == null) Toast.makeText(this@MainActivity, R.string.live_link_error, Toast.LENGTH_LONG).show()
                else {
                    if (sealed != null) CapriSettings.set(this@MainActivity, "streamYoutubeKey", sealed)
                    CapriSettings.set(this@MainActivity, "streamUrl", streamUrl.text.toString().trim())
                    CapriSettings.set(this@MainActivity, "streamPrefix", streamPrefix.text.toString().trim())
                    streamKey.setText("")
                    Toast.makeText(this@MainActivity, R.string.live_link_saved, Toast.LENGTH_SHORT).show()
                }
            }, ui.block(8))
            addView(ui.button(getString(R.string.live_link_forget), Ui.Kind.LINE) {
                CapriSettings.set(this@MainActivity, "streamYoutubeKey", "")
                streamKey.setText("")
                Toast.makeText(this@MainActivity, R.string.live_link_saved, Toast.LENGTH_SHORT).show()
            }, ui.block(6))
            // (1.14.x, the community) who she answers: everyone, moderators, subscribers or followers; and a check of the connection
            addView(secHead(getString(R.string.live_audience)), ui.block(12))
            addView(choice(listOf(R.string.live_aud_all to "all", R.string.live_aud_mods to "mods", R.string.live_aud_subs to "subs", R.string.live_aud_followers to "followers"),
                { Store(this@MainActivity).configString("streamAudience") ?: "all" }, { a, b -> a == b }) {
                CapriSettings.set(this@MainActivity, "streamAudience", it)
            }, ui.block(4))
            addView(ui.text(getString(R.string.live_audience_how), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(ui.button(getString(R.string.live_check), Ui.Kind.LINE) {
                if (!CapriService.running) Toast.makeText(this@MainActivity, R.string.settings_streaming_start, Toast.LENGTH_LONG).show()
                else CapriSettings.set(this@MainActivity, "streamCheck", System.currentTimeMillis())
            }, ui.block(8))
        }, ui.block(16))

    }

    // (1.14.0, Emma: "apaga las luces… conexión a Alexa o Google Home") Home Assistant: the lights, the AC, the TV… by
    // voice or in her chat (HomeAssistant.kt keeps the address and the token; home.js decides what to ask for)
    private fun homePage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_home)))
        addView(ui.text(getString(R.string.g_home_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        val state = ui.text("", 12f, Hud.CYAN, ui.mono).apply { setLineSpacing(0f, 1.15f) }
        val url = ui.field(getString(R.string.home_url_hint)).apply {
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_URI
            setText(HomeAssistant.url(this@MainActivity))
        }
        val token = ui.field(getString(R.string.home_token_hint), secret = true)
        val buttons = ui.col()
        fun message(why: String?) = when (why) {
            null -> getString(R.string.home_saved)
            "badurl" -> getString(R.string.home_err_badurl)
            "badtoken" -> getString(R.string.home_err_badtoken)
            "offline" -> getString(R.string.home_err_offline)
            "notha" -> getString(R.string.home_err_notha)
            else -> getString(R.string.home_err_other, why)
        }
        lateinit var draw: () -> Unit
        draw = {
            val on = HomeAssistant.configured(this@MainActivity)
            state.text = if (on) getString(R.string.home_state_on, runCatching { java.net.URL(HomeAssistant.url(this@MainActivity)).host }.getOrDefault("")) else getString(R.string.home_state_none)
            buttons.removeAllViews()
            buttons.addView(ui.button(getString(if (on) R.string.home_reconnect else R.string.home_connect), Ui.Kind.GREEN) {
                val typedUrl = url.text.toString()
                val typedToken = token.text.toString()
                if (typedToken.isBlank() && on) return@button Toast.makeText(this@MainActivity, R.string.home_err_badtoken, Toast.LENGTH_LONG).show()
                Toast.makeText(this@MainActivity, R.string.account_working, Toast.LENGTH_SHORT).show()
                Threads.make {
                    val why = HomeAssistant.save(this@MainActivity, typedUrl, typedToken)
                    runOnUiThread {
                        if (isFinishing) return@runOnUiThread
                        Toast.makeText(this@MainActivity, message(why), Toast.LENGTH_LONG).show()
                        if (why == null) { token.setText(""); CapriService.current?.overlay?.emit("home:changed", "{}") }
                        draw()
                    }
                }.start()
            }, ui.block(6))
            if (on) {
                buttons.addView(ui.button(getString(R.string.home_test) + " ▶", Ui.Kind.LINE) {
                    Threads.make {
                        val res = HomeAssistant.request(this@MainActivity, "GET", "/api/states", null)
                        val count = runCatching {
                            val all = org.json.JSONArray(res.optString("body"))
                            (0 until all.length()).count { i -> all.getJSONObject(i).optString("entity_id").substringBefore('.') in setOf("light", "switch", "fan", "climate", "cover", "media_player", "scene", "script") }
                        }.getOrDefault(-1)
                        runOnUiThread {
                            if (isFinishing) return@runOnUiThread
                            Toast.makeText(this@MainActivity, if (count >= 0) getString(R.string.home_test_ok, count) else getString(R.string.home_err_offline), Toast.LENGTH_LONG).show()
                            if (count >= 0) CapriService.current?.overlay?.emit("home:changed", "{}")
                        }
                    }.start()
                }, ui.block(8))
                buttons.addView(ui.button(getString(R.string.home_forget), Ui.Kind.LINE) { HomeAssistant.forget(this@MainActivity); CapriService.current?.overlay?.emit("home:changed", "{}"); draw() }, ui.block(8))
            }
        }
        addView(ui.card(Hud.CYAN).apply {
            addView(ui.label(getString(R.string.home_card)))
            addView(state, ui.block(6))
            addView(ui.text(getString(R.string.home_url), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.withPaste(url), ui.block(2))
            addView(ui.text(getString(R.string.home_token), 14f, Hud.PAPER, ui.head), ui.block(10))
            addView(ui.withPaste(token), ui.block(2))
            addView(buttons, ui.block(4))
            draw()
            choices.add(draw)
        }, ui.block(16))
        addView(ui.card().apply {
            addView(ui.label(getString(R.string.home_how_title)))
            addView(ui.text(getString(R.string.home_how_steps), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.button(getString(R.string.home_get) + " ↗", Ui.Kind.LINE) {
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.home-assistant.io/installation/"))) }
            }, ui.block(10))
        }, ui.block(16))
        addView(ui.card(Hud.YELLOW).apply {
            addView(ui.label(getString(R.string.home_alexa_title)))
            addView(ui.text(getString(R.string.home_alexa_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        }, ui.block(16))
        addView(ui.card(Hud.GREEN).apply {
            addView(ui.label(getString(R.string.home_say_title)))
            addView(ui.text(getString(R.string.home_say), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(6))
        }, ui.block(16))
    }

    // (1.18, Emma: «que funcione con cualquier reloj») Capri en tu reloj: her notifications and a chat from any watch paired
    // to the phone, off until you turn it on (WatchTalk.kt)
    private fun watchPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_watch)))
        addView(ui.card(Hud.CYAN).apply {
            addView(ui.row().apply {
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = ui.dpi(48)
                addView(ui.text(getString(R.string.watch_switch), 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(switchRow(true, false, { WatchTalk.enabled(this@MainActivity) }) { on ->
                    WatchTalk.setEnabled(this@MainActivity, on)
                    if (on && Build.VERSION.SDK_INT >= 33) Permissions.ask(this@MainActivity, android.Manifest.permission.POST_NOTIFICATIONS, WatchTalk.ASK)
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
            })
            addView(ui.text(getString(R.string.watch_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            addView(ui.button(getString(R.string.watch_test_btn) + " ▶", Ui.Kind.LINE) {
                Threads.make { WatchTalk.test(this@MainActivity.applicationContext) }.start()
                Toast.makeText(this@MainActivity, R.string.watch_test_ok, Toast.LENGTH_LONG).show()
            }, ui.block(10))
            // (1.18, layer 2) is there a watch, and has it the Capri app? Then the store page opens on the watch (WatchNodes.kt)
            val status = ui.text("", 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
            addView(status, ui.block(14))
            var found: WatchNodes.State = WatchNodes.State.NoWatch
            val install = ui.button(getString(R.string.watch_install_btn), Ui.Kind.LINE) {
                (found as? WatchNodes.State.WithoutApp)?.let { s ->
                    WatchNodes.install(this@MainActivity, s.nodeId) {
                        Toast.makeText(this@MainActivity, R.string.watch_install_failed, Toast.LENGTH_LONG).show()
                    }
                }
            }
            install.visibility = View.GONE
            addView(install, ui.block(8))
            WatchNodes.status(this@MainActivity) { s ->
                found = s
                status.text = when (s) {
                    WatchNodes.State.NoWatch -> getString(R.string.watch_status_none)
                    is WatchNodes.State.WithoutApp -> getString(R.string.watch_status_linked, s.name)
                    is WatchNodes.State.Ready -> getString(R.string.watch_status_ready)
                }
                install.visibility = if (s is WatchNodes.State.WithoutApp) View.VISIBLE else View.GONE
            }
        }, ui.block(8))
        // (1.18, Emma: Galaxy Watch 4) installing Capri on the watch without a computer: the steps, and the APK's page
        addView(ui.card(Hud.CYAN).apply {
            addView(ui.text(getString(R.string.watch_manual_title), 15f, Hud.PAPER, ui.head))
            addView(ui.text(getString(R.string.watch_manual_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.text(getString(R.string.watch_manual_steps), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            addView(ui.button(getString(R.string.watch_download_btn) + " ▶", Ui.Kind.LINE) {
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/emmanuelquintana/capri-android/releases/latest"))) }
            }, ui.block(10))
        }, ui.block(8))
    }

    // (1.18, Emma: «un modo para pantalla bloqueada») her own screen over the lock screen, off until you turn it on (LockScreen.kt)
    private fun lockScreenPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_lockscreen)))
        addView(ui.card(Hud.CYAN).apply {
            addView(ui.row().apply {
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = ui.dpi(48)
                addView(ui.text(getString(R.string.lockscreen_title), 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(switchRow(true, false, { LockScreen.enabled(this@MainActivity) }) { on ->
                    LockScreen.setEnabled(this@MainActivity, on)
                    if (on && !Settings.canDrawOverlays(this@MainActivity)) {
                        Toast.makeText(this@MainActivity, R.string.lockscreen_need_draw, Toast.LENGTH_LONG).show()
                        Vendor.overlay(this@MainActivity)
                    }
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
            })
            addView(ui.text(getString(R.string.lockscreen_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            addView(ui.row().apply {
                gravity = Gravity.CENTER_VERTICAL
                minimumHeight = ui.dpi(48)
                addView(ui.text(getString(R.string.lockscreen_always), 14f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(switchRow(true, false, { LockScreen.always(this@MainActivity) }) { on -> LockScreen.setAlways(this@MainActivity, on) },
                    LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
            }, ui.block(12))
            addView(ui.text(getString(R.string.lockscreen_always_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        }, ui.block(8))
    }

    private fun phonePage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_phone)))
        addView(ui.text(getString(R.string.g_phone_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        // Rendimiento (1.9.0, Perf.kt): modo ligero for older phones, automatic by default
        addView(ui.card().apply {
            addView(ui.label(getString(R.string.settings_perf)))
            addView(ui.text(getString(R.string.settings_perf_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            val now = ui.text("", 12f, Hud.PAPER_3, ui.mono)
            val showNow = {
                now.text = getString(R.string.settings_perf_now, getString(if (Perf.lite(this@MainActivity)) R.string.perf_is_lite else R.string.perf_is_full))
            }
            showNow()
            addView(choice(listOf(R.string.perf_auto to "auto", R.string.perf_lite to "lite", R.string.perf_full to "full", R.string.perf_ultra to "ultra"),
                { Perf.mode(this@MainActivity) }, { a, b -> a == b }) {
                applyPerfMode(it) // (once her page has saved it: it's what the new one reads)
                now.postDelayed({ showNow() }, 400)
            }, ui.block(8))
            addView(now, ui.block(8))
            addView(ui.text(getString(R.string.still_motion), 14f, Hud.PAPER, ui.head), ui.block(16))
            addView(ui.text(getString(R.string.still_motion_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.still_auto to "auto", R.string.still_full to "full", R.string.still_reduced to "reduced", R.string.still_off to "off"),
                { Store(this@MainActivity).configString("motion") ?: "auto" }, { a, b -> a == b }) {
                    CapriSettings.set(this@MainActivity, "motion", it)
                    ui.motionLevel = ui.motionFrom(this@MainActivity) // (1.16) and the app's own moves with it
                }, ui.block(6))
            addView(ui.text(getString(R.string.perf_ultra_hint), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(10))
            addView(ui.button(getString(R.string.rec_open_again), Ui.Kind.LINE) { recommendedOnce(force = true) }, ui.block(8))
        }, ui.block(16))

        // (1.11.0) on a Huawei or Honor: what those phones need for her to work well (Vendor.kt)
        if (Vendor.huawei) addView(ui.card(Hud.RED).apply {
            addView(ui.label(getString(R.string.huawei_title), Hud.RED))
            addView(ui.text(getString(R.string.huawei_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.button(getString(R.string.huawei_background) + " ›", Ui.Kind.GREEN) { Vendor.keepAlive(this@MainActivity) }, ui.block(12))
            addView(ui.text(getString(R.string.huawei_background_how), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.button(getString(R.string.huawei_battery) + " ›", Ui.Kind.LINE) {
                Vendor.open(this@MainActivity, Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }, ui.block(10))
            addView(ui.button(getString(R.string.huawei_voice) + " ›", Ui.Kind.LINE) { Vendor.voices(this@MainActivity) }, ui.block(10))
            addView(ui.text(getString(R.string.huawei_voice_how), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        }, ui.block(16))
        // anonymous statistics (1.9.0, Stats.kt): how many use her, nothing about you
        addView(ui.card().apply {
            addView(ui.label(getString(R.string.settings_stats)))
            addView(ui.text(getString(R.string.settings_stats_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
            addView(choice(listOf(R.string.off to false, R.string.on to true),
                { Stats.enabled(this@MainActivity) }, { a, b -> a == b }) { Stats.setEnabled(this@MainActivity, it) }, ui.block(8))
        }, ui.block(16))

        addView(ui.button(getString(R.string.settings_intro_again), Ui.Kind.LINE) {
            // only her welcome again: her AI, its key and her settings stay as they are
            android.app.AlertDialog.Builder(this@MainActivity)
                .setTitle(R.string.settings_intro_again)
                .setMessage(R.string.settings_intro_again_how)
                .setPositiveButton(R.string.settings_intro_again_go) { _, _ ->
                    getSharedPreferences("app", MODE_PRIVATE).edit().putBoolean("welcomed", false).apply()
                    startActivity(Intent(this@MainActivity, OnboardingActivity::class.java))
                    finish()
                }
                .setNegativeButton(android.R.string.cancel, null)
                .show()
        }, ui.block(16))

    }

    private fun reportPage() = page {
        addView(backRow())
        addView(ui.label(getString(R.string.g_report)))
        addView(ui.text(getString(R.string.g_report_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(4))
        addView(reportCard(), ui.block(16))
    }


    private fun reportCard() = ui.card(Hud.RED).apply {
        addView(ui.label(getString(R.string.settings_report), Hud.RED))
        addView(ui.text(getString(R.string.settings_report_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        // (1.18) one tap: QuickReport's popup shows exactly what goes, and sends it only when you press Enviar
        addView(ui.button(getString(R.string.quick_report_button) + " ›", Ui.Kind.GREEN) { QuickReport.show(this@MainActivity, "manual") }, ui.block(10))
        val field = ui.field(getString(R.string.settings_report_hint)).apply {
            filters = arrayOf(android.text.InputFilter.LengthFilter(Report.MAX_TEXT))
            minLines = 3
            gravity = Gravity.TOP or Gravity.START
            isSingleLine = false
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        }
        addView(field, ui.block(10))
        val state = ui.text("", 13f, Hud.PAPER_2, ui.mono).apply { visibility = View.GONE }
        lateinit var send: TextView
        send = ui.button(getString(R.string.settings_report_send) + " ›", Ui.Kind.GREEN) {
            val text = field.text.toString().trim()
            if (text.length < 5) return@button Toast.makeText(this@MainActivity, R.string.report_empty, Toast.LENGTH_SHORT).show()
            hideKeyboard()
            send.isEnabled = false
            send.alpha = 0.5f
            state.visibility = View.VISIBLE
            state.setTextColor(Hud.PAPER_2)
            state.text = getString(R.string.report_sending)
            Report.send(this@MainActivity, text) { r ->
                send.isEnabled = true
                send.alpha = 1f
                state.setTextColor(if (r == "ok") Hud.GREEN else Hud.RED)
                state.text = getString(when (r) {
                    "ok" -> R.string.report_ok
                    "rate" -> R.string.report_rate
                    "off" -> R.string.report_off
                    "net" -> R.string.report_net
                    else -> R.string.report_bad
                })
                if (r == "ok") field.setText("")
            }
        }
        addView(send, ui.block(10))
        addView(state, ui.block(8))
    }

    // (1.12.0) her beta phones: the whole log in a file you choose (to send it as it is), or its end to Emma's Discord
    private var logText = ""
    private fun saveLog() {
        Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
        Threads.make {
            logText = Diag.phoneLog(this)
            runOnUiThread {
                val stamp = java.text.SimpleDateFormat("yyyyMMdd-HHmm", java.util.Locale.US).format(java.util.Date())
                runCatching {
                    @Suppress("DEPRECATION")
                    startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("text/plain")
                        .putExtra(Intent.EXTRA_TITLE, "capri-registro-$stamp.txt"), SAVE_LOG)
                }
            }
        }.start()
    }

    private fun sendLog() {
        Toast.makeText(this, R.string.account_working, Toast.LENGTH_SHORT).show()
        Threads.make {
            val log = Diag.phoneLog(this, compact = true)
            Report.send(this, "Registro de la beta", fullLog = log) { r ->
                Toast.makeText(this, if (r == "ok") "Registro enviado a Discord" else "No se pudo enviar ($r)", Toast.LENGTH_LONG).show()
            }
        }.start()
    }

    /** (1.12.0, Emma) before her design downloads: how it works, in a popup. */
    private fun skinSteps() {
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.MANE, Hud.CYAN).apply {
            addView(ui.label(getString(R.string.skin_title), Hud.MANE))
            addView(ui.text(getString(R.string.skin_rules), 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.25f) }, ui.block(8))
            addView(ui.button(getString(R.string.skin_get) + " ›", Ui.Kind.GREEN) { dialog.dismiss(); saveTemplate() }, ui.block(14))
            addView(ui.button(getString(R.string.community_later), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
    }

    private fun saveTemplate() = runCatching {
        @Suppress("DEPRECATION")
        startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/png")
            .putExtra(Intent.EXTRA_TITLE, "plantilla-capri.png"), SAVE_TEMPLATE)
    }

    /** (1.13.0, Emma) sending a skin is a form on her website now (name, credits, the PNG); it reaches Emma's panel and
     *  she only approves it. In the app's language where the form has it (es/en/pt/fr), English otherwise. */
    private fun openSkinForm() {
        val lang = Lang.current(this).takeIf { it in listOf("es", "en", "pt", "fr") } ?: "en"
        openLink("https://capri-web-sdkn.vercel.app/skins/subir?lang=$lang")
    }

    private fun pickSkin() = runCatching {
        @Suppress("DEPRECATION")
        startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/png"), PICK_SKIN)
    }

    /** (1.12.0, Emma: "que me envíen el PNG de su traje para refinarlo") any PNG of the outfit; a big one is made
     *  smaller (same look) until it fits what the website takes (1.5 MB). */
    private fun sendSkin(uri: android.net.Uri) {
        var bytes = runCatching { contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull()
        val size = bytes?.let { b -> android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }.also { android.graphics.BitmapFactory.decodeByteArray(b, 0, b.size, it) } }
        if (bytes == null || size == null || size.outWidth <= 0 || size.outMimeType != "image/png" || bytes.size > 40_000_000) {
            Toast.makeText(this, R.string.skin_bad, Toast.LENGTH_LONG).show(); return
        }
        if (bytes.size > 1_500_000) bytes = runCatching {
            var bmp = android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes!!.size)
            var out: ByteArray
            do {
                val w = (bmp.width * 0.8f).toInt().coerceAtLeast(1)
                val h = (bmp.height * 0.8f).toInt().coerceAtLeast(1)
                bmp = android.graphics.Bitmap.createScaledBitmap(bmp, w, h, true)
                out = java.io.ByteArrayOutputStream().also { bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
            } while (out.size > 1_500_000 && bmp.width > 200)
            out
        }.getOrNull()
        if (bytes == null || bytes.size > 1_500_000) { Toast.makeText(this, R.string.skin_bad, Toast.LENGTH_LONG).show(); return }
        val name = ui.field(getString(R.string.skin_name_hint)).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(80)) }
        val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0); addView(name) }
        android.app.AlertDialog.Builder(this).setTitle(R.string.skin_send).setView(box)
            .setPositiveButton(R.string.settings_report_send) { _, _ ->
                Toast.makeText(this, R.string.report_sending, Toast.LENGTH_SHORT).show()
                Report.sendSkin(this, bytes, name.text.toString().ifBlank { "skin" }) { r ->
                    Toast.makeText(this, if (r == "ok") R.string.skin_ok else when (r) { "rate" -> R.string.report_rate; "net" -> R.string.report_net; "off" -> R.string.report_off; else -> R.string.report_bad }, Toast.LENGTH_LONG).show()
                }
            }.setNegativeButton(android.R.string.cancel, null).show()
    }

    private fun showVoice() {
        if (!::voiceState.isInitialized) return
        val said = Ears.heardLast.take(80)
        val s = Ears.status
        voiceState.text = when {
            !Ears.enabled(this) -> ""
            !CapriService.running -> getString(R.string.voice_starting)
            s == "listening" -> getString(R.string.voice_listening)
            s == "heard" -> getString(R.string.voice_heard, said)
            s == "other" -> getString(R.string.voice_other, said)
            s == "moved" -> getString(R.string.voice_moved, said)
            s == "far" -> getString(R.string.voice_far)
            s == "busy" -> getString(R.string.voice_busy)
            s == "media" -> getString(R.string.voice_media)
            s == "silenced" -> getString(R.string.voice_silenced)
            s == "gamer" -> getString(R.string.voice_gamer)
            s == "nomic" -> getString(R.string.voice_nomic)
            s == "recmic" -> getString(R.string.voice_recmic)
            s == "screenoff" -> getString(R.string.voice_screenoff)
            s == "needmodel" -> getString(R.string.voice_needmodel)
            s == "norecognizer" -> getString(R.string.voice_norecognizer)
            s.startsWith("error:") -> getString(R.string.voice_error, s.removePrefix("error:"))
            else -> getString(R.string.voice_starting)
        }
        voiceState.visibility = if (voiceState.text.isEmpty()) View.GONE else View.VISIBLE
        if (::passiveState.isInitialized) {
            val lang = Lang.current(this).takeIf { it in WakeWord.Models.NAMES } ?: "en"
            val ready = WakeWord.Models.installed(this, lang)
            val m = WakeWord.Models
            passiveState.text = when {
                ready -> getString(R.string.ears_passive_ready)
                m.busy.isNotEmpty() -> getString(R.string.ears_passive_busy, maxOf(0, m.progress))
                m.lastError.isNotEmpty() -> getString(R.string.ears_passive_failed, m.lastError)
                else -> ""
            }
            passiveState.visibility = if (passiveState.text.isEmpty()) View.GONE else View.VISIBLE
            passiveBtn.visibility = if (ready || m.busy.isNotEmpty()) View.GONE else View.VISIBLE
        }
        showNeural()
    }

    private fun ears2Mb() = Ears2.sizeMb(this, Ears2.appLang(this) ?: "es")

    /** (1.14) El estado del oído neuronal (opcional, ears2/) en Ajustes. Lo llama showVoice() cada 1,5 s. */
    private fun showNeural() {
        if (!::neuralState.isInitialized) return
        val installed = Ears2.installedAll(this)
        val busy = Ears2.busy()
        val on = Ears2.wanted(this)
        neuralState.text = when {
            installed -> getString(R.string.neural_ears_ready)
            busy && on -> getString(R.string.neural_ears_on_busy, maxOf(0, ModelPacks.progress))
            busy -> getString(R.string.neural_ears_off_busy)
            ModelPacks.lastError.isNotEmpty() -> getString(R.string.neural_ears_failed, ModelPacks.lastError)
            on -> getString(R.string.neural_ears_wifi, ears2Mb())
            else -> ""
        }
        neuralState.visibility = if (neuralState.text.isEmpty()) View.GONE else View.VISIBLE
        neuralBtn.visibility = if (installed || busy) View.GONE else View.VISIBLE
        val anyInstalled = ModelPacks.Id.values().any { ModelPacks.installed(this, it) }
        neuralDelete.visibility = if (anyInstalled) View.VISIBLE else View.GONE
    }


    private fun saveName() {
        val n = nameField.text.toString().trim()
        hideKeyboard()
        if (n.isEmpty()) return
        CapriSettings.setName(this, n)
        Toast.makeText(this, getString(R.string.settings_name_saved, n), Toast.LENGTH_SHORT).show()
    }

    // ---------- state ----------

    // the things she remembers about you, each with a ✕ to forget it, and "forget everything"
    private fun showMemory(fresh: Boolean = false) {
        val facts = CapriSettings.facts(this)
        if (!fresh && facts == shownFacts) return
        shownFacts = facts
        memoryBox.removeAllViews()
        val later = { memoryBox.postDelayed({ showMemory(true) }, 500) } // her page saves it first
        // (1.17) correct one of her notes, or write one yourself: it stays as you wrote it and the old one never comes back
        fun edit(old: String?) {
            val field = ui.field(getString(R.string.settings_memory_hint)).apply { setText(old.orEmpty()); setSelection(text.length) }
            val box = ui.col().apply { setPadding(ui.dpi(20), ui.dpi(8), ui.dpi(20), 0); addView(field) }
            android.app.AlertDialog.Builder(this)
                .setTitle(if (old == null) R.string.settings_memory_add else R.string.settings_memory_edit)
                .setView(box)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(android.R.string.ok) { _, _ ->
                    CapriSettings.editFact(this, old, field.text.toString())
                    later()
                }.show()
        }
        if (facts.isEmpty()) {
            memoryBox.addView(ui.text(getString(R.string.settings_memory_none), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) })
            memoryBox.addView(ui.button(getString(R.string.settings_memory_add), Ui.Kind.LINE) { edit(null) }, ui.block(12))
            return
        }
        for (fact in facts) {
            val row = ui.row()
            row.addView(ui.text("• $fact", 13f, Hud.PAPER, ui.body).apply {
                setLineSpacing(0f, 1.15f)
                setPadding(0, ui.dpi(6), 0, ui.dpi(6))
                contentDescription = "$fact. ${getString(R.string.settings_memory_edit)}"
                setOnClickListener { edit(fact) }
            }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            row.addView(ui.iconText("close", Hud.RED, 15f).apply {
                setPadding(ui.dpi(14), ui.dpi(6), ui.dpi(4), ui.dpi(6))
                contentDescription = getString(R.string.settings_memory_forget_one)
                setOnClickListener {
                    CapriSettings.forget(this@MainActivity, fact)
                    row.alpha = 0.3f
                    later()
                }
            })
            memoryBox.addView(row, ui.block(6))
        }
        memoryBox.addView(ui.text(getString(R.string.settings_memory_tap), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        memoryBox.addView(ui.button(getString(R.string.settings_memory_add), Ui.Kind.LINE) { edit(null) }, ui.block(10))
        memoryBox.addView(ui.button(getString(R.string.settings_memory_forget), Ui.Kind.LINE) {
            // (1.12.0, community: "que salga una confirmación al tocar el botón de borrar los recuerdos")
            android.app.AlertDialog.Builder(this).setMessage(R.string.settings_memory_forget_sure)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(R.string.settings_memory_forget) { _, _ ->
                    CapriSettings.forget(this, null)
                    Toast.makeText(this, R.string.settings_memory_forgot, Toast.LENGTH_SHORT).show()
                    later()
                }.show()
        }, ui.block(12))
    }

    private fun refresh() {
        if (!::ui.isInitialized) return
        showMemory()
        chat.status()
        sleepDraw()
        neuroDraw()
        playerDraw()
        val running = CapriService.running
        statusDot.background = Hud.Plate(if (running) Hud.GREEN else Hud.RED, 0, cut = 0f, stroke = 0f, offset = 0f)
        statusWord.text = getString(if (running) R.string.main_status_on else R.string.main_status_off)
        statusWord.setTextColor(if (running) Hud.GREEN else Hud.RED)
        statusText.text = getString(if (running) R.string.main_running else R.string.main_idle)
        startBtn.text = getString(if (running) R.string.main_stop else R.string.main_start).uppercase()
        startBtn.alpha = if (Settings.canDrawOverlays(this)) 1f else 0.5f
        overlayBtn.visibility = if (Settings.canDrawOverlays(this)) View.GONE else View.VISIBLE // (1.17)
        startBtn.setTextColor(if (running) Hud.YELLOW else Hud.INK)
        startBtn.background = if (running) Hud.Plate(Hud.INK, Hud.YELLOW, Hud.RED, cut = ui.dp(14f), stroke = ui.dp(2f), offset = ui.dp(5f))
        else Hud.Plate(Hud.YELLOW, Hud.MANE, Hud.MANE, cut = ui.dp(14f), stroke = 0f, offset = ui.dp(5f))
        permRows.forEach { it() }
        settingStates.forEach { it() } // (1.17) the menu's live status lines (Listos, the AI, on or off)
        drawTodo()
        aiText.text = getString(R.string.settings_ai_now, when (val p = CapriSettings.provider(this)) {
            "pollinations" -> getString(R.string.main_ai_free)
            "ollama" -> getString(R.string.main_ai_pc) + " · " + CapriSettings.ollamaHost(this)
            "custom" -> getString(R.string.main_ai_custom)
            else -> CapriSettings.KEYED.firstOrNull { it.id == p }?.name ?: p
        })
        if (!nameField.hasFocus()) nameField.setText(CapriSettings.name(this))
        val voice = Ears.enabled(this)
        voiceText.text = getString(when {
            voice && !Ears.allowed(this) -> R.string.settings_voice_nomic
            voice -> R.string.settings_voice_on
            else -> R.string.settings_voice_off
        })
        voiceText.setTextColor(if (voice && Ears.allowed(this)) Hud.GREEN else Hud.PAPER)
        voiceBtn.text = getString(if (voice) R.string.settings_voice_turn_off else R.string.settings_voice_turn_on).uppercase()
        showVoice()
        choices.forEach { it() }
        lookBtn.text = getString(if (CapriService.current?.eyes?.live == true) R.string.settings_look_live_off else R.string.settings_look_live_on).uppercase()
    }

    // ---------- Community ----------

    // ---------- Games (1.11.0: their own tab) ----------

    /** (1.16.0) A section of the Juegos tab: its id (the fold is kept by it), its title and its games (ids of games.js). */
    private class GameGroup(val id: String, val title: Int, val games: List<String>)

    // (1.16.0) every game of games.js has a tile here (the same ids as its GAMES list)
    private val gameGroups = listOf(
        GameGroup("strategy", R.string.g16_group_strategy, listOf("rpg", "chess", "c4", "ttt", "cards", "merge")),
        GameGroup("arcade", R.string.g16_group_arcade, listOf("pong", "snake", "tetris", "pinball", "breakout", "flap", "gifts")),
        GameGroup("mind", R.string.g16_group_mind, listOf("mines", "memo", "simon", "guess", "hack", "breach", "lights", "sudoku", "hangman")),
        GameGroup("quick", R.string.g16_group_quick, listOf("rps", "dice", "react", "hilo")),
    )
    private val gameIcon = mapOf(
        "chess" to "♞", "mines" to "✹", "cards" to "♠", "ttt" to "✕", "pong" to "◐", "rps" to "✊", "c4" to "◉", "memo" to "▣",
        "simon" to "◈", "react" to "⚡", "guess" to "#", "hilo" to "⇅", "gifts" to "✦", "merge" to "▦", "dice" to "⚄", "hack" to "⌬", "breach" to "⌗",
        "snake" to "∿", "lights" to "☼", "hangman" to "⌁", "tetris" to "▤", "pinball" to "●", "breakout" to "▭", "flap" to "≋", "sudoku" to "⊞", "rpg" to "⚔",
    )
    private val gameName = mapOf(
        "chess" to R.string.g16_game_chess, "mines" to R.string.g16_game_mines, "cards" to R.string.g16_game_cards, "ttt" to R.string.g16_game_ttt,
        "pong" to R.string.g16_game_pong, "rps" to R.string.g16_game_rps, "c4" to R.string.g16_game_c4, "memo" to R.string.g16_game_memo,
        "simon" to R.string.g16_game_simon, "react" to R.string.g16_game_react, "guess" to R.string.g16_game_guess, "hilo" to R.string.g16_game_hilo,
        "gifts" to R.string.g16_game_gifts, "merge" to R.string.g16_game_merge, "dice" to R.string.g16_game_dice, "hack" to R.string.g16_game_hack, "breach" to R.string.g16_game_breach,
        "snake" to R.string.g16_game_snake, "lights" to R.string.g16_game_lights, "hangman" to R.string.g16_game_hangman,
        "tetris" to R.string.g16_game_tetris, "pinball" to R.string.g16_game_pinball, "breakout" to R.string.g16_game_breakout,
        "flap" to R.string.g16_game_flap, "sudoku" to R.string.g16_game_sudoku, "rpg" to R.string.g16_game_rpg,
    )
    /** (1.16.0) the games of this version: they carry NUEVO (1.15.0's hack, snake and lights are old now). */
    private val gameFresh = setOf("rpg", "breach")

    /** (1.17) the games you played last (ids, newest first, at most 3): kept on this phone, shown as a row at the top of Juegos. */
    private fun recentGames(): List<String> =
        getSharedPreferences("games_groups", MODE_PRIVATE).getString("recent", "").orEmpty().split(",").filter { it in gameName }

    /** (1.17) opens a game of the Juegos tab and remembers it as the last one. */
    private fun playGame(id: String) {
        val prefs = getSharedPreferences("games_groups", MODE_PRIVATE)
        prefs.edit().putString("recent", (listOf(id) + recentGames().filter { it != id }).take(3).joinToString(",")).apply()
        PageActivity.open(this, "games", id)
    }

    /** (1.17) one tile of the grid: a quiet plate, her glyph and the name; new games wear green. Big enough for a thumb (88 dp). */
    private fun gameTile(id: String, big: Boolean = false): LinearLayout {
        val fresh = id in gameFresh
        return ui.col().apply {
            gravity = Gravity.CENTER
            minimumHeight = ui.dpi(88)
            background = ui.plate(if (fresh) Hud.GREEN else Hud.LINE, Hud.INK_2)
            setPadding(ui.dpi(6), ui.dpi(12), ui.dpi(6), ui.dpi(10))
            isClickable = true
            isFocusable = true
            contentDescription = getString(gameName.getValue(id))
            setOnClickListener { playGame(id) }
            ui.press(this)
            addView(ui.text(gameIcon[id].orEmpty(), if (big) 28f else 24f, if (fresh) Hud.GREEN else Hud.YELLOW, ui.head).apply { gravity = Gravity.CENTER })
            addView(ui.text(getString(gameName.getValue(id)), 12f, Hud.PAPER, ui.mono).apply { gravity = Gravity.CENTER; maxLines = 2 }, ui.block(6))
            if (fresh) addView(ui.text(getString(R.string.games_new), 9f, Hud.GREEN, ui.mono).apply { gravity = Gravity.CENTER; letterSpacing = 0.12f }, ui.block(2))
        }
    }

    /** (1.17) cells of a grid row: [cols] equal cells, the missing ones empty so a short last row doesn't stretch. */
    private fun gridRows(into: LinearLayout, ids: List<String>, cols: Int = 3) {
        for (chunk in ids.chunked(cols)) {
            val row = ui.row().apply { weightSum = cols.toFloat() }
            for (i in 0 until cols) {
                val lp = LinearLayout.LayoutParams(0, MATCH_PARENT, 1f).apply { rightMargin = if (i < cols - 1) ui.dpi(8) else 0 }
                val id = chunk.getOrNull(i)
                if (id != null) row.addView(gameTile(id), lp) else row.addView(View(this), lp)
            }
            // equal height for every tile of the row
            into.addView(row, ui.block(8))
        }
    }

    private fun gamesPage() = page {
        val col = this
        val total = gameGroups.sumOf { it.games.size }
        addView(ui.label(getString(R.string.tab_games)))
        addView(ui.text(getString(R.string.games_sub, total), 14f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.18f) }, ui.block(6))
        // the two things you want most: the arcade, and "surprise me"
        val hero = ui.row().apply { weightSum = 3f }
        hero.addView(ui.button(getString(R.string.games_open), Ui.Kind.MAIN) { PageActivity.open(this@MainActivity, "games") },
            LinearLayout.LayoutParams(0, WRAP_CONTENT, 2f).apply { rightMargin = ui.dpi(10) })
        hero.addView(ui.button("⚄ " + getString(R.string.games_random), Ui.Kind.LINE) {
            val last = recentGames().firstOrNull()
            playGame(gameGroups.flatMap { it.games }.filter { it != last }.random())
        }.apply { minimumHeight = ui.dpi(56) }, LinearLayout.LayoutParams(0, MATCH_PARENT, 1f))
        addView(hero, ui.block(16))
        // (1.17) «Seguir jugando»: the last three, filled again each time the page is built or a game is picked
        val recentBox = ui.col()
        fun fillRecent() {
            recentBox.removeAllViews()
            val rec = recentGames()
            if (rec.isEmpty()) { recentBox.visibility = View.GONE; return }
            recentBox.visibility = View.VISIBLE
            recentBox.addView(ui.text(getString(R.string.games_recent).uppercase(), 12f, Hud.GREEN, ui.mono).apply { letterSpacing = 0.12f })
            gridRows(recentBox, rec)
        }
        fillRecent()
        addView(recentBox, ui.block(20))
        gamesRecentRefresh = { fillRecent() }
        // (1.16.0, Emma: "agrupa los minijuegos") each game in its section; a section folds on a tap, and the
        // fold stays on this phone (its own prefs, not the account's). (1.17) quieter heads, a smooth fold.
        val folds = this@MainActivity.getSharedPreferences("games_groups", MODE_PRIVATE)
        for (group in gameGroups) {
            val shut = folds.getBoolean(group.id, false)
            val arrow = ui.text(if (shut) "▸" else "▾", 16f, Hud.YELLOW, ui.mono)
            val head = ui.row().apply {
                isClickable = true
                isFocusable = true
                minimumHeight = ui.dpi(48)
                addView(ui.text(getString(group.title).uppercase(), 12f, Hud.CYAN, ui.mono).apply { letterSpacing = 0.12f },
                    LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                addView(ui.text(group.games.size.toString(), 12f, Hud.PAPER_3, ui.mono))
                addView(arrow, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = ui.dpi(10) })
            }
            ui.pressRow(head)
            val body = ui.col()
            gridRows(body, group.games)
            fun show(on: Boolean) {
                body.visibility = if (on) View.VISIBLE else View.GONE
                arrow.text = if (on) "▾" else "▸"
            }
            show(!shut)
            head.setOnClickListener {
                val on = body.visibility != View.VISIBLE
                if (ui.motionLevel > 0) android.transition.TransitionManager.beginDelayedTransition(col,
                    android.transition.AutoTransition().apply { duration = 220 })
                show(on)
                folds.edit().putBoolean(group.id, !on).apply()
            }
            addView(head, ui.block(10))
            addView(body)
        }
        // (1.11.0, Emma: "cuando juegues en la app debe desaparecer la Capri de encima, como opcional"), (1.17) one quiet line
        val hide = ui.row().apply { minimumHeight = ui.dpi(56) }
        val hideText = ui.col().apply {
            addView(ui.text(getString(R.string.games_hide_title), 14f, Hud.PAPER, ui.head))
            addView(ui.text(getString(R.string.games_hide_how), 12f, Hud.PAPER_3, ui.body).apply { setLineSpacing(0f, 1.15f); maxLines = 3 }, ui.block(2))
        }
        hide.addView(hideText, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(12) })
        hide.addView(choice(listOf(R.string.games_hide_on to true, R.string.games_hide_off to false),
            { PageActivity.hideWhilePlaying(this@MainActivity) }, { x, y -> x == y }) { PageActivity.setHideWhilePlaying(this@MainActivity, it) },
            LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        addView(hide, ui.block(22))
    }

    /** (1.17) refills the «Seguir jugando» row of Juegos (set by gamesPage). */
    private var gamesRecentRefresh: (() -> Unit)? = null

    // ---------- Comunidad (a tab again in 1.11.0): Discord, TikTok and supporting Capri ----------

    private fun communityPage() = page {
        cmdsInto(this)
    }

    // (1.12.0, Emma) Funciones: what she does for you every day, out of Ajustes: her sleep mode, your classes and
    // calendar, and her care (battery, breaks)
    private fun funcsPage() = page {
        // (the section bar above already says «Funciones»: no second title, just the one line of what this is)
        addView(ui.text(getString(R.string.funcs_intro), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.2f) }, ui.block(4))
        // (1.17, Emma: "que no se vea tan cargada") two groups of calm rows: one line each, a tap opens it softly;
        // only the open one carries its colour
        // (1.17 audit, Emma: «revisa que toda la UI sea consistente») like Ajustes: one panel per group, rows split by a hairline
        addView(groupTitle(getString(R.string.funcs_group_day)), ui.block(20))
        addView(groupPanel {
            addView(foldCalm(weeklyCard(), Hud.YELLOW, icon = "spark").also { spots["funcs:weekly"] = it }) // (Weekly.kt) Tu semana con Capri
            addView(foldCalm(sleepCard(), Hud.CYAN, icon = "moon"))
            addView(foldCalm(zenCard(), Hud.GREEN, icon = "heart")) // (Zen.kt) her focus mode: your unlocks, and the apps you leave alone
            addView(foldCalm(agendaCard(), Hud.CYAN, icon = "pin"))
        }, ui.block(6))
        addView(groupTitle(getString(R.string.photo_group)), ui.block(22))
        addView(groupPanel {
            addView(foldCalm(photoCapriCard(), Hud.MANE, icon = "spark").also { spots["funcs:photo"] = it }) // (PhotoCapri.kt) Foto con Capri
            addView(foldCalm(stickersCard(), Hud.GREEN, icon = "heart").also { spots["funcs:stickers"] = it }) // (StickerPack.kt) stickers
        }, ui.block(6))
        addView(groupTitle(getString(R.string.funcs_group_care)), ui.block(22))
        addView(groupPanel {
            addView(foldCalm(scanCard(), Hud.GREEN, icon = "shield").also { spots["funcs:scan"] = it })
            funcsCare()
        }, ui.block(6))
        addView(groupTitle(getString(R.string.funcs_group_voice)), ui.block(22))
        addView(groupPanel {
            addView(actionRow("chat", Hud.CYAN, R.string.interp_title, R.string.interp_how) { show(TAB_CHAT) })
            addView(actionRow("chat", Hud.GREEN, R.string.practice_title, R.string.practice_how) { show(TAB_CHAT) })
            addView(actionRow("shield", Hud.RED, R.string.scam_title, R.string.scam_how) { show(TAB_CHAT) })
            addView(actionRow("edit", Hud.MANE, R.string.vidideas_title, R.string.vidideas_how) { show(TAB_CHAT) })
            addView(actionRow("sparkle", Hud.CYAN, R.string.subs_title, R.string.subs_how) { show(TAB_CHAT) })
            addView(actionRow("pad", Hud.YELLOW, R.string.gamesum_title, R.string.gamesum_how) { openGroup("modes") })
            addView(actionRow("person", Hud.MANE, R.string.vip_title, R.string.vip_how) { openGroup("her") })
            addView(actionRow("spark", Hud.CYAN, R.string.parcels_title, R.string.parcels_how) { openGroup("her") })
            addView(actionRow("phone", Hud.CYAN, R.string.lockscreen_title, R.string.g_lockscreen_short) { openGroup("lockscreen") })
        }, ui.block(6))
        addView(groupTitle(getString(R.string.funcs_group_capri)), ui.block(22))
        addView(groupPanel {
            addView(pageRow("spark", Hud.CYAN, R.string.room_title, R.string.p_room_how, "room"))
            addView(pageRow("spark", Hud.CYAN, R.string.friends_title, R.string.p_friends_how, "friends"))
            addView(pageRow("chat", Hud.CYAN, R.string.widgets_title, R.string.p_widgets_how, "widgets"))
            addView(pageRow("spark", Hud.RED, R.string.moments_title, R.string.p_moments_how, "moments"))
        }, ui.block(6))
        addView(groupTitle(getString(R.string.funcs_group_wellbeing)), ui.block(22))
        addView(groupPanel {
            addView(pageRow("chat", Hud.CYAN, R.string.journal_title, R.string.p_journal_how, "journal"))
            addView(pageRow("spark", Hud.YELLOW, R.string.mood_title, R.string.p_mood_how, "mood"))
            addView(pageRow("spark", Hud.GREEN, R.string.breathe_title, R.string.p_breathe_how, "breathe"))
            addView(pageRow("eye", Hud.RED, R.string.stories_title, R.string.p_stories_how, "stories"))
        }, ui.block(6))
        addView(groupTitle(getString(R.string.funcs_group_home_work)), ui.block(22))
        addView(groupPanel {
            addView(pageRow("spark", Hud.YELLOW, R.string.cook_title, R.string.p_cook_how, "cook"))
            addView(pageRow("spark", Hud.CYAN, R.string.school_title, R.string.p_school_how, "school"))
            addView(pageRow("chat", Hud.GREEN, R.string.meetings_title, R.string.p_meetings_how, "meetings"))
            addView(pageRow("spark", Hud.GREEN, R.string.money_care_title, R.string.p_money_care_how, "care"))
            addView(pageRow("spark", Hud.YELLOW, R.string.bills_title, R.string.p_bills_how, "bills"))
            addView(pageRow("spark", Hud.RED, R.string.meds_title, R.string.p_meds_how, "meds"))
            addView(pageRow("spark", Hud.CYAN, R.string.leave_title, R.string.p_leave_how, "leave"))
            addView(pageRow("spark", Hud.GREEN, R.string.breaks_title, R.string.p_breaks_how, "breaks"))
        }, ui.block(6))
        addView(groupTitle(getString(R.string.funcs_group_yours)), ui.block(22))
        addView(groupPanel {
            addView(pageRow("spark", Hud.CYAN, R.string.calendar_title, R.string.p_calendar_how, "calendar"))
            addView(pageRow("chat", Hud.CYAN, R.string.lists_title, R.string.p_lists_how, "lists"))
            addView(pageRow("spark", Hud.GREEN, R.string.habits_title, R.string.p_habits_how, "habits"))
            addView(pageRow("spark", Hud.GREEN, R.string.routines_title, R.string.p_routines_how, "routines"))
            addView(pageRow("spark", Hud.GREEN, R.string.automations_title, R.string.p_automations_how, "automations"))
            addView(pageRow("eye", Hud.CYAN, R.string.places_title, R.string.p_places_how, "places"))
        }, ui.block(6))
    }

    /** (1.18) A quiet row of Funciones that opens one of her own pages (the same screens Ajustes › Personal lists). */
    private fun pageRow(icon: String, color: Int, title: Int, how: Int, page: String): LinearLayout =
        actionRow(icon, color, title, how) { PageActivity.open(this, page) }

    /** (1.18) The same row with any tap (an Ajustes screen, or her chat for what you ask by voice). */
    private fun actionRow(icon: String, color: Int, title: Int, how: Int, tap: () -> Unit): LinearLayout {
        val r = ui.row().apply {
            minimumHeight = ui.dpi(56)
            setPadding(ui.dpi(12), ui.dpi(8), ui.dpi(12), ui.dpi(8))
            gravity = Gravity.CENTER_VERTICAL
            isClickable = true
            isFocusable = true
        }
        r.addView(View(this).apply { background = Ui.Icon(icon, color) }, LinearLayout.LayoutParams(ui.dpi(22), ui.dpi(22)).apply { rightMargin = ui.dpi(12) })
        val texts = ui.col()
        texts.addView(ui.text(getString(title), 15f, Hud.PAPER, ui.head))
        texts.addView(ui.text(shortHow(getString(how)), 12f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f); maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END }, ui.block(2))
        r.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        r.addView(ui.text("›", 22f, color, ui.head).apply { setPadding(ui.dpi(10), 0, 0, 0) })
        ui.pressRow(r)
        r.setOnClickListener { tap() }
        return r
    }

    /** (1.17 audit) The first whole sentence of a description (what a closed row shows instead of a cut «…»). */
    private fun shortHow(full: String): String {
        val first = Regex("^(.+?[.!?])(\\s|$)").find(full)?.groupValues?.get(1) ?: full
        if (first.length <= 90) return first
        // a long first sentence: stop at the last clause break inside 90 characters, so it never ends in a cut «…»
        val head = first.substring(0, 90)
        val cut = listOf(", ", ": ", "; ", " (").maxOf { head.lastIndexOf(it) }
        if (cut < 25) return first
        var out = head.substring(0, cut).trimEnd(',', ':', ';', ' ')
        // never end on a dangling little word («…el móvil y»)
        val dangling = setOf("y", "o", "e", "u", "de", "del", "la", "el", "en", "con", "que", "a", "al", "se", "si", "tu", "tus", "sus", "su")
        while (true) {
            val last = out.substringAfterLast(' ', "")
            if (last.lowercase() in dangling && out.length > 25) out = out.substring(0, out.length - last.length).trimEnd(',', ':', ';', ' ') else break
        }
        return out
    }

    /** (1.17 audit) The rows built by [build] in one panel with a hairline between them (the look of Ajustes' sections). */
    private fun groupPanel(build: LinearLayout.() -> Unit): LinearLayout {
        val tmp = ui.col().apply(build)
        val kids = (0 until tmp.childCount).map { tmp.getChildAt(it) }
        tmp.removeAllViews()
        return ui.card(Hud.LINE_STRONG).apply {
            setPadding(ui.dpi(2), ui.dpi(2), ui.dpi(2), ui.dpi(2))
            kids.forEachIndexed { i, v ->
                if (i > 0) addView(View(this@MainActivity).apply { setBackgroundColor(Hud.LINE_STRONG) }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)).apply { setMargins(ui.dpi(12), 0, ui.dpi(12), 0) })
                addView(v, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            }
        }
    }

    /** (1.17) A small quiet group title between rows of Funciones. */
    private fun groupTitle(t: String) = ui.text(t.uppercase(), 11f, Hud.CYAN, ui.mono).apply { letterSpacing = 0.16f }

    /** (1.12.0) The voice commands (their own tab), scrolled to. */
    private fun showCmds() {
        show(TAB_CMDS)
        val top = cmdsTop ?: return
        (tabs[TAB_CMDS].page as? ScrollView)?.post { (tabs[TAB_CMDS].page as? ScrollView)?.smoothScrollTo(0, maxOf(0, top.top - ui.dpi(12))) }
    }

    // Emma's TikTok and Discord, as a card (the Comunidad tab, and the one-time invite)
    private fun communityCard(onOpen: () -> Unit = {}) = ui.card(Hud.RED).apply {
        addView(ui.label(getString(R.string.community_title), Hud.RED))
        addView(ui.text(getString(R.string.community_how), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
        addView(ui.button(getString(R.string.community_discord) + " ↗", Ui.Kind.MAIN) { onOpen(); openLink(DISCORD) }, ui.block(10))
        addView(ui.button(getString(R.string.community_tiktok) + " ↗", Ui.Kind.LINE) { onOpen(); openLink(TIKTOK) }, ui.block(8))
        addView(ui.button(getString(R.string.community_x) + " ↗", Ui.Kind.LINE) { onOpen(); openLink(X) }, ui.block(8))
    }

    private fun openLink(url: String) {
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    }

    /** (1.16.x) The tutorials: her TikTok (the TikTok app if it's there, else the browser). Called from her chat's header too. */
    fun openTutorials() = openLink(TIKTOK)

    // once, ever: "join the community" (and then it lives in the Comunidad tab)
    private fun inviteOnce() {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        if (wantsUpdate) return
        if (prefs.getBoolean("communityShown", false)) return supportMaybe()
        prefs.edit().putBoolean("communityShown", true).apply()
        val dialog = android.app.Dialog(this)
        val card = communityCard { dialog.dismiss() }
        card.addView(ui.button(getString(R.string.community_later), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
    }

    // (1.10.1, Emma: "una ventana flotante: ¿quieres apoyar a Capri?, con mi PayPal, que diga en grande «no
    // mostrar otra vez» y que no sea molesto"): never on the first days, at most once every two weeks, never
    // on top of an update, and gone for good with one tap (or once you've opened PayPal).
    private fun supportMaybe() {
        if (!BuildConfig.DONATE) return
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        if (prefs.getBoolean("supportNever", false)) return
        val now = System.currentTimeMillis()
        val first = prefs.getLong("supportFirst", 0L)
        if (first == 0L) return prefs.edit().putLong("supportFirst", now).apply()
        val day = 24 * 60 * 60 * 1000L
        if (now - first < 3 * day || now - prefs.getLong("supportAt", 0L) < 14 * day) return
        prefs.edit().putLong("supportAt", now).apply()
        showSupport(asked = false)
    }

    /** The PayPal window: on its own now and then (supportMaybe), or from DONAR (asked: no «No mostrar otra vez»). */
    private fun showSupport(asked: Boolean) {
        val prefs = getSharedPreferences("app", MODE_PRIVATE)
        val never = { prefs.edit().putBoolean("supportNever", true).apply() }
        val dialog = android.app.Dialog(this)
        val card = ui.card(Hud.YELLOW).apply {
            addView(ui.label(getString(R.string.support_title), Hud.YELLOW))
            addView(ui.text(getString(R.string.support_text), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(6))
            addView(ui.button(getString(R.string.support_paypal) + " ↗", Ui.Kind.MAIN) { never(); dialog.dismiss(); openLink(PAYPAL) }, ui.block(12))
            addView(ui.button("Buy Me a Coffee ↗", Ui.Kind.LINE) { never(); dialog.dismiss(); openLink(COFFEE) }, ui.block(8)) // (brand names, same in every language)
            addView(ui.button("Patreon ↗", Ui.Kind.LINE) { never(); dialog.dismiss(); openLink(PATREON) }, ui.block(8))
            if (!asked) addView(ui.button(getString(R.string.support_never), Ui.Kind.GREEN) { never(); dialog.dismiss() }.apply { textSize = 17f }, ui.block(10)) // (in big letters)
            addView(ui.button(getString(R.string.community_later), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        }
        val pad = FrameLayout(this).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((resources.displayMetrics.widthPixels * 0.9).toInt(), WRAP_CONTENT)
        dialog.show()
    }

    /** Her beta code was just accepted in the chat (ChatTab): the switch shows up and the channel is checked. */
    fun betaChanged() {
        release = null
        checkUpdate()
    }

    private fun showBeta() {
        if (!::betaBox.isInitialized) return
        val unlocked = Updater.ENABLED && Beta.unlocked(this) // (Play: updates only from the store)
        betaBox.visibility = if (unlocked) View.VISIBLE else View.GONE
        if (!unlocked) return
        val on = Beta.on(this)
        betaText.text = if (on) "Canal beta: ACTIVO · rama ${Beta.branch(this)}. Recibirás esa beta cuando exista una versión más reciente."
            else "Canal beta: apagado. Solo la versión de todos."
        betaBtn.text = (if (on) "Volver a la versión de todos" else "Recibir betas").uppercase()
    }

    private fun checkUpdate() {
        showBeta()
        if (!Updater.ENABLED || downloading) return
        if (release == null) updateText.text = getString(R.string.update_checking)
        Threads.make {
            val r = Updater.latest(this)
            runOnUiThread { showUpdate(r) }
        }.start()
    }

    private fun showUpdate(r: Updater.Release?) {
        if (downloading) return
        release = r?.takeIf { it.branchSwitch || Updater.isNewer(it.tag) }
        val mine = Beta.shown(this)
        updateText.text = when {
            r == null -> when (val why = Updater.problem) {
                "offline", null -> getString(R.string.update_offline, mine)
                "none" -> getString(R.string.update_check_failed, mine, "no release")
                else -> getString(R.string.update_check_failed, mine, why)
            }
            release != null -> getString(R.string.update_new, r.version, mine) + if (r.notes.isNotBlank()) "\n\n" + r.notes else ""
            // a beta stays until the release of its version (or a newer one) is out: Android never goes back a version
            Beta.running && Beta.unlocked(this) && !Beta.on(this) -> getString(R.string.update_latest, mine) +
                "\n\nTienes una beta. Volverás a la versión de todos en cuanto salga la ${mine.substringBefore("-beta.")} o una más nueva (Android no deja bajar de versión sin desinstalar)."
            else -> getString(R.string.update_latest, mine)
        }
        updateText.setTextColor(if (release != null) Hud.YELLOW else Hud.PAPER_2)
        updateBtn.visibility = if (release != null) View.VISIBLE else View.GONE
        updateBtn.text = getString(R.string.update_go).uppercase() + " ›"
        refreshBell()
        if (wantsUpdate && release != null) {
            wantsUpdate = false
            update()
        }
    }

    companion object {
        /** (1.16) Capri's own screen is the one in front right now (set in onResume/onPause). */
        @Volatile var inFront = false
        const val EXTRA_UPDATE = "update"
        const val EXTRA_BELL = "bell" // (1.15.7) the news notification: straight into the campanita
        const val EXTRA_TAB = "tab"
        const val EXTRA_WEEKLY = "weekly" // (Weekly.kt) the Sunday note's tap: Funciones, with «Tu semana» open
        const val TAB_CHAT = 0
        private const val PICK_VOICE = 4711 // (1.11.0) a Capri Voice pack from your files
        private const val PICK_MODEL = 4712 // (V8.5) one of the neural engine's .gguf files
        private const val PICK_PROFILE = 4713 // (V8.5) the private profiles ZIP
        private const val PICK_AVATAR = 4718 // (1.12.0) your profile picture
        private const val SAVE_LOG = 4717 // (1.12.0) her beta phones' log, saved where you choose
        private const val SAVE_TEMPLATE = 4716 // (1.12.0) her skin template, saved where you choose
        private const val PICK_SKIN = 4715 // (1.12.0) a community skin, to Emma
        private const val PICK_PHOTO = 4719 // (a picture taken for her; it was 4715, the same as PICK_SKIN)
        private const val PHOTO_SHOT = 4740 // (1.18) «Foto con Capri»: the phone's camera app took it
        private const val PHOTO_PICK = 4741 // (1.18) «Foto con Capri»: one from your gallery
        private const val STICKERS_ADD = 4742 // (1.18) the stickers handed to WhatsApp
        private const val PICK_SCAN = 4720 // (1.13.0) a file for the scanner
        private const val PICK_FOR_HER = 4714 // (1.12.0) a file for her, from the Chat tab
        private const val ZIP_SAVE = 4721 // (1.16.2) Tu cuenta: the copy saved as a ZIP, where you choose
        private const val ZIP_OPEN = 4722 // (1.16.2) Tu cuenta: a copy ZIP to bring back
        private const val ZIP_MAX = 30 * 1024 * 1024 // (1.16.2) copia.json unpacked, at most
        private val ZIP_README = "Esta es una copia de Capri: su memoria, tus ajustes, clases y conversaciones.\n\n" +
            "Para traerla de nuevo, abre Capri, ve a Tu cuenta › Importar copia (ZIP) y elige este archivo.\n\n" +
            "No cambies copia.json: si lo editas, Capri no podrá leerlo. Las claves de IA no están aquí: solo viven en el teléfono que las guardó.\n"
        const val TAB_NEWS = 1
        const val TAB_GAMES = 2
        const val TAB_FUNCS = 3 // (1.12.0) Funciones: her sleep mode, your classes, her care
        const val TAB_STYLE = 4
        const val TAB_MUSIC = 5 // (1.13.0) right before Ajustes
        const val TAB_SETTINGS = 6 // always the last one in the bar
        const val TAB_CMDS = 7 // (1.13.0) not in the bar: Novedades has the button
        const val EXTRA_MUSIC_QUERY = "musicQuery"
        const val EXTRA_ASK_CONTACTS = "askContacts" // (1.14.0) "llama a mamá" without the permission: Android asks here

        /** Ajustes › Reproductor (Spotify's setup lives there, not in the music tab). */
        fun openPlayerSettings(c: android.content.Context) {
            c.startActivity(Intent(c, MainActivity::class.java).putExtra(EXTRA_TAB, TAB_SETTINGS).putExtra(EXTRA_SUB, "player")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }

        /** Her music tab, with a song or artist already in its search (when she can't just play it). */
        fun openMusic(c: android.content.Context, query: String = "") {
            c.startActivity(Intent(c, MainActivity::class.java).putExtra(EXTRA_TAB, TAB_MUSIC)
                .apply { if (query.isNotBlank()) putExtra(EXTRA_MUSIC_QUERY, query) }
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        private const val TABS = 8
        const val EXTRA_SUB = "sub"
        private const val TIKTOK = "https://www.tiktok.com/@emma180516_"
        private const val X = "https://x.com/kiritor23"
        private const val DISCORD = "https://discord.gg/AeS7ccArY"
        private const val PAYPAL = "https://paypal.me/Joseemmanuelq"
        private const val COFFEE = "https://buymeacoffee.com/capri_emma"
        private const val PATREON = "https://www.patreon.com/cw/capriapp"
    }

    /** Download it and hand it to Android's installer (after letting Capri install apps, once). */
    private fun update() {
        val r = release ?: return
        if (downloading || Updater.downloading) return
        if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
            Toast.makeText(this, R.string.update_allow, Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            return
        }
        downloading = true
        updateBtn.isEnabled = false
        Threads.make {
            try {
                var shown = -1
                val title = getString(R.string.dl_update, r.version)
                DownloadNote.progress(this, title, -1f)
                val apk = try {
                    Updater.download(this, r) { k ->
                        val pct = (k * 100).toInt()
                        if (pct != shown) {
                            shown = pct
                            DownloadNote.progress(this, title, k)
                            runOnUiThread { updateBtn.text = getString(R.string.update_downloading, pct) }
                        }
                    }.also { DownloadNote.done(this, title, null) }
                } catch (e: Exception) { DownloadNote.done(this, title, e.message ?: "?"); throw e }
                Updater.install(this, apk)
                runOnUiThread { updateBtn.text = getString(R.string.update_installing) }
            } catch (e: Exception) {
                Diag.add("E", "update: ${e.message}")
                runOnUiThread {
                    // it didn't work from here: the browser, as before
                    Toast.makeText(this, R.string.update_failed, Toast.LENGTH_LONG).show()
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(r.page)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                }
            } finally {
                downloading = false
                runOnUiThread { updateBtn.isEnabled = true }
            }
        }.start()
    }

    // 1.8: her wardrobe, shown off. Her outfits one after another on a little stage (the wardrobe folder itself,
    // drawn by her own shader), what's in it, how to open it, and a button that opens it on her.
    // 1.13.0 (Emma: que el recuento sea real y lo nuevo salga solo): everything the card shows comes from the
    // wardrobe itself: assets/capri/assets/capri/wardrobe/catalog.json (each row: id, cat, since, secret) and the
    // drawings that are really in that folder; the animations from anims.json. Nothing is typed in here.
    private class ClosetFacts(val outfits: List<String>, val newest: List<String>, val things: Int, val anims: Int, val since: String)

    private fun closetFacts(): ClosetFacts {
        val dir = "capri/assets/capri/"
        fun ver(v: String) = v.split('.').fold(0L) { n, p -> n * 1000 + (p.toIntOrNull() ?: 0) }
        val files = runCatching { assets.list(dir + "wardrobe")?.toSet() }.getOrNull().orEmpty()
        val cat = runCatching { assets.open(dir + "wardrobe/catalog.json").use { org.json.JSONObject(it.bufferedReader().readText()) } }.getOrNull()
        class Row(val id: String, val since: String)
        val outfits = ArrayList<Row>()
        val things = ArrayList<Row>()
        fun read(arr: org.json.JSONArray?, into: MutableList<Row>, prefix: String, vector: Boolean) {
            for (i in 0 until (arr?.length() ?: 0)) {
                val o = arr!!.optJSONObject(i) ?: continue
                val id = o.optString("id")
                if (o.optBoolean("secret")) continue
                if (id.isEmpty() || (id != "default" && !vector && "$prefix$id.png" !in files)) continue
                into.add(Row(id, o.optString("since", "1.8.0")))
            }
        }
        read(cat?.optJSONArray("outfits"), outfits, "outfit-", false)
        // a thing without its own picture is drawn by wardrobe.js, so it counts as well
        read(cat?.optJSONArray("accessories"), things, "acc-", true)
        // a drawing in the folder nobody wrote a row for is still hers (the page shows it too)
        for (f in files) if (f.startsWith("outfit-") && f.endsWith(".png") && !f.startsWith("outfit-c-")) {
            val id = f.removePrefix("outfit-").removeSuffix(".png")
            if (outfits.none { it.id == id }) outfits.add(Row(id, "9999"))
        }
        val since = (outfits + things).map { it.since }.filter { it != "9999" }.maxWithOrNull(compareBy<String> { ver(it) }) ?: ""
        val latest = if (outfits.any { it.since == "9999" }) "9999" else since
        val anims = runCatching { assets.open(dir + "anims/anims.json").use { org.json.JSONObject(it.bufferedReader().readText()).length() } }.getOrDefault(0)
        // her own first, then the newest ones, so what just came is what you see first
        val shown = outfits.sortedWith(compareByDescending<Row> { ver(it.since) }).map { it.id }
        val fresh = outfits.filter { it.since == latest }.map { it.id }
        return ClosetFacts(shown, fresh, things.size, anims, since.split('.').take(2).joinToString("."))
    }

    /** (1.13.0) Her pictures have only the arm that reaches out; her shader draws the other as it mirrored. Here, the same:
     *  the arm's band (as in wardrobe.js / arms.js; 1.13.11: up to x = 108, as SPRITE.armRoot, so no gap at the shoulder), mirrored around x = 117, behind her. Without it the card's preview
     *  showed her with one hand. */
    private fun withBothArms(src: android.graphics.Bitmap): android.graphics.Bitmap {
        val kx = src.width / 240f
        val ky = src.height / 420f
        val out = android.graphics.Bitmap.createBitmap(src.width, src.height, android.graphics.Bitmap.Config.ARGB_8888)
        val c = android.graphics.Canvas(out)
        val band = android.graphics.Path()
        listOf(0f to 208f, 80f to 168f, 108f to 151.7f, 108f to 189.2f, 90f to 192.3f, 70f to 200f, 50f to 215.8f, 50f to 264f, 0f to 264f).forEachIndexed { n, (x, y) ->
            if (n == 0) band.moveTo(x * kx, y * ky) else band.lineTo(x * kx, y * ky)
        }
        band.close()
        c.save()
        c.translate(234f * kx, 0f)
        c.scale(-1f, 1f)
        c.clipPath(band)
        c.drawBitmap(src, 0f, 0f, null)
        c.restore()
        c.drawBitmap(src, 0f, 0f, null)
        return out
    }

    private fun wardrobeCard() = ui.card(Hud.YELLOW, Hud.MANE).apply {
        val facts = closetFacts()
        val top = ui.row()
        top.addView(ui.label(getString(R.string.closet_tag), Hud.YELLOW), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        addView(top)
        addView(ui.text(getString(R.string.closet_title), 26f, Hud.PAPER, ui.head).apply { includeFontPadding = false }, ui.block(10))

        // the stage: one look after another, each coming in with her glitch
        val looks = facts.outfits
        if (looks.isNotEmpty()) {
            val stage = FrameLayout(this@MainActivity).apply {
                background = Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(12f), stroke = ui.dp(1f), offset = 0f)
                setPadding(ui.dpi(6), ui.dpi(10), ui.dpi(6), ui.dpi(6))
            }
            val pic = ImageView(this@MainActivity).apply {
                scaleType = ImageView.ScaleType.FIT_CENTER
                // (1.13.11, Emma: «el traje navideño sale oscuro») as bright as her shader shows her (wardrobe.js: brightness 1.3, saturate 1.2)
                colorFilter = android.graphics.ColorMatrixColorFilter(android.graphics.ColorMatrix().apply {
                    setSaturation(1.2f)
                    postConcat(android.graphics.ColorMatrix(floatArrayOf(1.3f, 0f, 0f, 0f, 0f, 0f, 1.3f, 0f, 0f, 0f, 0f, 0f, 1.3f, 0f, 0f, 0f, 0f, 0f, 1f, 0f)))
                })
            }
            stage.addView(pic, FrameLayout.LayoutParams(MATCH_PARENT, ui.dpi(230)))
            val count = ui.text("", 10f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.12f }
            stage.addView(count, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.END).apply {
                rightMargin = ui.dpi(6); bottomMargin = ui.dpi(2)
            })
            var i = 0
            fun show() {
                val bmp = runCatching { assets.open(if (looks[i] == "default") "capri/assets/capri/capri-full.png" else "capri/assets/capri/wardrobe/outfit-" + looks[i] + ".png").use { BitmapFactory.decodeStream(it) } }.getOrNull()
                if (bmp != null) pic.setImageBitmap(withBothArms(bmp))
                count.text = String.format("%02d / %02d", i + 1, looks.size)
                ui.glitchIn(pic)
            }
            show()
            val next = object : Runnable {
                override fun run() {
                    if (!pic.isAttachedToWindow) return
                    if (pic.isShown) { i = (i + 1) % looks.size; show() }
                    pic.postDelayed(this, 2200)
                }
            }
            pic.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
                override fun onViewAttachedToWindow(v: View) { pic.removeCallbacks(next); pic.postDelayed(next, 2200) }
                override fun onViewDetachedFromWindow(v: View) { pic.removeCallbacks(next) }
            })
            stage.isClickable = true
            stage.setOnClickListener { i = (i + 1) % looks.size; show() } // a tap: the next one now
            addView(stage, ui.block(12))
        }

        // (1.17) what's in it, in one quiet line instead of three boxes and three paragraphs
        addView(ui.text(listOf(facts.outfits.size to R.string.closet_outfits, facts.things to R.string.closet_things, facts.anims to R.string.closet_anims)
            .joinToString("  ·  ") { (n, w) -> "$n ${getString(w).lowercase()}" }, 12f, Hud.PAPER_2, ui.mono), ui.block(2))
        // two ways to dress her (1.8.1): her own screen in the app, or over your screen as she is
        addView(ui.button(getString(R.string.closet_open) + " ›", Ui.Kind.MAIN) { startActivity(android.content.Intent(this@MainActivity, ClosetActivity::class.java)) }, ui.block(14))
        addView(ui.text(getString(R.string.closet_on_screen) + " ↗", 13f, Hud.YELLOW, ui.mono).apply {
            gravity = Gravity.CENTER
            minimumHeight = ui.dpi(48)
            isClickable = true
            setOnClickListener { openWardrobe() }
        }, ui.block(2))
    }

    /** Her wardrobe, open on her over whatever is on screen: she starts first if she isn't on yet. */
    private fun openWardrobe() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
            show(TAB_SETTINGS)
            return
        }
        if (CapriService.running) CapriService.send(this, CapriService.ACTION_WARDROBE)
        else CapriService.start(this, CapriService.ACTION_WARDROBE)
        moveTaskToBack(true)
    }

    /** Her setup panel, over whatever is on screen: she starts first if she isn't on yet. */
    private fun pickAi() {
        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
            return
        }
        if (CapriService.running) CapriService.send(this, CapriService.ACTION_SETUP)
        else CapriService.start(this, CapriService.ACTION_SETUP)
        moveTaskToBack(true)
    }

    private fun hideKeyboard() {
        val imm = getSystemService(InputMethodManager::class.java) ?: return
        currentFocus?.let { imm.hideSoftInputFromWindow(it.windowToken, 0); it.clearFocus() }
    }

    /** Her display face for part of a line (TypefaceSpan(Typeface) needs Android 9). */
    private class FaceSpan(private val face: android.graphics.Typeface) : MetricAffectingSpan() {
        override fun updateDrawState(tp: TextPaint) { tp.typeface = face }
        override fun updateMeasureState(tp: TextPaint) { tp.typeface = face }
    }
}
