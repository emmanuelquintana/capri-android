package io.github.emmanuelquintana.capri

import android.app.Activity
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.lang.ref.WeakReference

/**
 * (1.18, Emma: «un modo para pantalla bloqueada que lo piden mucho») The pure part of the lock-screen mode (JVM test: LockScreenTest.kt).
 */
internal object LockScreenRules {
    /** Her screen over the lock screen closes by itself after this long without anything said. */
    const val IDLE_MS = 90_000L
    /** «Hablar»: the mic stays open this long. */
    const val TALK_MS = 30_000L
    /** What is shown of what was said or answered: long answers are cut (the full text is in her chat, once unlocked). */
    const val SHOWN_MAX = 220

    /**
     * The phone is locked AND the mode is on: what hands something of yours over (the same list the app lock uses: chat history,
     * expenses, messages, agenda, mail…) waits for you to unlock the phone. Mode off: nothing changes from before.
     */
    fun blocks(enabled: Boolean, deviceLocked: Boolean): Boolean = enabled && deviceLocked

    /**
     * Her screen over the lock screen opens when: the mode is on, the phone is locked, she is allowed to draw (Android refuses to
     * start a screen from the background without it), and either «always when the screen turns on» is set, or she was just called by name.
     */
    fun opens(enabled: Boolean, deviceLocked: Boolean, canDraw: Boolean, always: Boolean, calledByName: Boolean): Boolean =
        enabled && deviceLocked && canDraw && (always || calledByName)

    /** A line for the lock screen: one line of text, cut at [SHOWN_MAX] with «…». Blank stays blank. */
    fun shown(text: String): String {
        val flat = text.replace(Regex("\\s+"), " ").trim()
        return if (flat.length <= SHOWN_MAX) flat else flat.take(SHOWN_MAX - 1).trimEnd() + "…"
    }
}

/**
 * (1.18) «Pantalla bloqueada». Her floating drawing cannot be drawn over the lock screen (Android doesn't allow it), so while the phone is
 * locked she gets a screen of her own that Android shows over it (LockScreen.Screen, showWhenLocked): her face, what you said and what she
 * answered, a button to talk and one to unlock.
 *
 * - Off by default (Ajustes › Pantalla bloqueada). Nothing changes while it is off.
 * - On, and the phone locked: what hands something of yours over (chat history, expenses, messages, agenda, mail, her AI…) answers
 *   «desbloquea el teléfono» (AppLock.gated, the same list the app lock uses). Music, volume, timers, the time, the weather and her moves
 *   work as always.
 * - It needs no new permission: it uses the «mostrar sobre otras apps» one she already has. There is no full-screen notification and no ad.
 * - The screen is off = she doesn't listen (as always): this is for when the lock screen is lit (on the desk, charging, on a stand).
 */
object LockScreen {
    private const val PREF = "capri_lockscreen"
    private val main by lazy { Handler(Looper.getMainLooper()) }
    private var screen = WeakReference<Screen>(null)

    private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    fun enabled(c: Context) = prefs(c).getBoolean("on", false)
    fun setEnabled(c: Context, on: Boolean) {
        prefs(c).edit().putBoolean("on", on).apply()
        Diag.add("I", "lockscreen: ${if (on) "on" else "off"}")
        if (!on) main.post { screen.get()?.finish() }
    }

    /** «Siempre que se encienda la pantalla bloqueada» (off by default: she shows up when you call her by name). */
    fun always(c: Context) = prefs(c).getBoolean("always", false)
    fun setAlways(c: Context, on: Boolean) = prefs(c).edit().putBoolean("always", on).apply()

    fun deviceLocked(c: Context): Boolean = c.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true

    /** The phone is locked and the mode is on: her page and the bridge hold back what is yours (AppLock.gated). */
    fun blocked(c: Context): Boolean = LockScreenRules.blocks(enabled(c), deviceLocked(c))

    fun canDraw(c: Context): Boolean = Settings.canDrawOverlays(c)

    // ---- from CapriService (the screen receiver) and Ears (what is heard and said) ----

    fun screenOn(c: Context) {
        val app = c.applicationContext
        // the lock state can lag a moment behind the screen coming on: look at once, and again a moment later
        fun look(why: String): Boolean {
            val on = enabled(app); val locked = deviceLocked(app); val draw = canDraw(app); val alw = always(app)
            android.util.Log.i("CapriLock", "$why: on=$on locked=$locked canDraw=$draw always=$alw")
            if (LockScreenRules.opens(on, locked, draw, alw, calledByName = false)) { open(app); return true }
            return false
        }
        if (!look("screen on") && enabled(app)) main.postDelayed({ if (screen.get() == null) look("screen on, again") }, 900)
    }

    fun screenOff() = main.post { screen.get()?.finish() }
    fun unlocked() = main.post { screen.get()?.finish() }

    /** Something was heard. [text] is what you said, [named] when it was her name (the passive ears) or the live conversation. */
    fun heard(c: Context, text: String, named: Boolean) {
        val app = c.applicationContext
        if (!enabled(app) || !deviceLocked(app)) return
        if (named && LockScreenRules.opens(true, true, canDraw(app), always(app), calledByName = true)) open(app)
        main.post { screen.get()?.said(true, text) }
    }

    /** She said something (her answer, as written). */
    fun said(c: Context, text: String) {
        if (!enabled(c.applicationContext)) return
        main.post { screen.get()?.said(false, text) }
    }

    private fun open(c: Context) {
        main.post {
            if (screen.get() != null) return@post
            runCatching {
                c.startActivity(Intent(c, Screen::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
            }.onFailure { Diag.add("W", "lockscreen: ${it.message}") }
        }
    }

    /** What her page shows in Ajustes (lockscreen:status). */
    fun status(c: Context): org.json.JSONObject = org.json.JSONObject()
        .put("enabled", enabled(c)).put("always", always(c)).put("canDraw", canDraw(c)).put("locked", deviceLocked(c))

    // ---------------------------------------------------------------------------------------------

    /** Over the lock screen: her face, the last thing said and her answer, «Hablar» and «Desbloquear». */
    class Screen : Activity() {
        private val handler = Handler(Looper.getMainLooper())
        private lateinit var you: TextView
        private lateinit var her: TextView
        private lateinit var state: TextView
        private val close = Runnable { finish() }
        private val gone = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) { finish() }
        }

        override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

        override fun onCreate(savedInstanceState: Bundle?) {
            super.onCreate(savedInstanceState)
            if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true)
            else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED)
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            window.statusBarColor = Hud.INK
            window.navigationBarColor = Hud.INK
            val ui = Ui(this)
            val col = ui.col().apply { setPadding(ui.dpi(24), ui.dpi(48), ui.dpi(24), ui.dpi(32)); gravity = Gravity.CENTER_HORIZONTAL }
            col.addView(ImageView(this).apply {
                ui.face("smug")?.let { setImageBitmap(it) }
                contentDescription = getString(R.string.lockscreen_face)
            }, LinearLayout.LayoutParams(ui.dpi(140), ui.dpi(140)))
            state = ui.text(getString(R.string.lockscreen_listening), 16f, Hud.CYAN, ui.head).apply { gravity = Gravity.CENTER }
            col.addView(state, ui.block(16))
            you = ui.text("", 15f, Hud.PAPER_2, ui.body).apply { gravity = Gravity.CENTER; setLineSpacing(0f, 1.2f); setTypeface(typeface, Typeface.ITALIC) }
            col.addView(you, ui.block(18))
            her = ui.text("", 20f, Hud.YELLOW, ui.head).apply { gravity = Gravity.CENTER; setLineSpacing(0f, 1.2f) }
            col.addView(her, ui.block(12))
            col.addView(ui.text(getString(R.string.lockscreen_hint), 13f, Hud.PAPER_3, ui.body).apply { gravity = Gravity.CENTER; setLineSpacing(0f, 1.15f) }, ui.block(22))
            col.addView(ui.button(getString(R.string.lockscreen_talk), Ui.Kind.MAIN) { talk() }, ui.block(26))
            col.addView(ui.button(getString(R.string.lockscreen_unlock), Ui.Kind.LINE) { unlock() }, ui.block(12))
            col.addView(ui.button(getString(R.string.lockscreen_close), Ui.Kind.LINE) { finish() }, ui.block(12))
            setContentView(ScrollView(this).apply { background = Hud.Backdrop(ui.dp(3f)); isFillViewport = true; addView(col, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)) })
            screen = WeakReference(this)
            val filter = IntentFilter().apply { addAction(Intent.ACTION_USER_PRESENT); addAction(Intent.ACTION_SCREEN_OFF) }
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(gone, filter, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(gone, filter)
            touch()
        }

        override fun onDestroy() {
            handler.removeCallbacks(close)
            runCatching { unregisterReceiver(gone) }
            if (screen.get() === this) screen = WeakReference(null)
            super.onDestroy()
        }

        private fun touch() {
            handler.removeCallbacks(close)
            handler.postDelayed(close, LockScreenRules.IDLE_MS)
        }

        /** [mine]: what you said; else what she answered. */
        fun said(mine: Boolean, text: String) {
            val line = LockScreenRules.shown(text)
            if (line.isEmpty()) return
            if (mine) { you.text = "“$line”"; her.text = ""; state.text = getString(R.string.lockscreen_thinking) }
            else { her.text = line; state.text = getString(R.string.lockscreen_listening) }
            touch()
        }

        private fun talk() {
            touch()
            val app = applicationContext
            Ears.setConversation(app, true)
            state.text = getString(if (Ears.conversation) R.string.lockscreen_speak else R.string.lockscreen_cant)
            handler.postDelayed({ if (Ears.conversation) Ears.setConversation(app, false) }, LockScreenRules.TALK_MS)
        }

        private fun unlock() {
            val km = getSystemService(KeyguardManager::class.java)
            if (Build.VERSION.SDK_INT >= 26 && km != null) {
                km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
                    override fun onDismissSucceeded() { finish() }
                })
            } else finish()
        }
    }
}
