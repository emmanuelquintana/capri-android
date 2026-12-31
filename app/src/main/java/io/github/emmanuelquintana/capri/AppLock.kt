package io.github.emmanuelquintana.capri

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.view.Window
import android.view.WindowManager

/**
 * (1.17, Emma: «bloqueo con huella») An optional lock on the app: your chat, your expenses, your keys and the rest of her screens ask for your
 * fingerprint, your face or the phone's own PIN/pattern (whatever the phone itself uses), through the system's own prompt. Capri never sees
 * a fingerprint or a PIN and keeps no code of her own: it's one more use of the phone's lock.
 *
 * Open for a grace time after you leave (never, 1, 5 or 15 minutes; the first has a couple of seconds so turning the phone doesn't ask again).
 * Kept in memory only: when the process dies the app is locked again. While locked:
 *  - the app's screens (and the chat history and recap pages) show a lock screen instead (UnlockActivity), and the recents list shows no picture;
 *  - her voice and her overlay keep working for what hands nothing of yours over: music, volume, timers, opening apps, her moves. Her chat, typed or
 *    spoken (expenses, history, memory, what she knows about you, your notices, messages, her AI, your keys), answers «estoy bloqueada» (assets/android/lock.js).
 */
object AppLock {
    private const val PREFS = "lock"
    private val GRACE = intArrayOf(0, 1, 5, 15)
    private const val SLACK_MS = 2_500L // «always when I leave» still survives turning the phone

    @Volatile private var until = 0L // SystemClock.elapsedRealtime() up to which it stays open; Long.MAX_VALUE while one of her screens is in front
    private var visible = 0
    /** What to do once a «confirm» prompt (settings) is answered. */
    @Volatile var pending: (() -> Unit)? = null
    /** A «confirm» prompt (settings) is up: her screen going behind it doesn't start the grace. */
    @Volatile private var confirming = false

    const val REQ_CONFIRM = 7117

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun enabled(c: Context) = prefs(c).getBoolean("on", false)

    /** The phone has a PIN, pattern, password or biometric to ask for. Without one there is nothing to lock with. */
    fun canLock(c: Context) = c.getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true

    fun setEnabled(c: Context, on: Boolean) {
        prefs(c).edit().putBoolean("on", on).apply()
        if (!on) until = Long.MAX_VALUE
        Diag.add("I", "lock: ${if (on) "on" else "off"}")
    }

    /**
     * What hands something of yours over waits when the app lock is closed, or when the phone itself is locked and «Pantalla bloqueada»
     * (LockScreen.kt) is on. Her page and the bridge ask this; the app's own screens ask isLocked.
     */
    fun gated(c: Context): Boolean = isLocked(c) || LockScreen.blocked(c)

    fun unlockNow() { until = Long.MAX_VALUE }

    /** The confirm prompt is over (passed or not). */
    fun confirmed() { confirming = false }

    /** Locked now: the lock is on, the phone still has a lock of its own (if it lost it, this one turns off: nothing to ask with), and the grace has run out. */
    fun isLocked(c: Context): Boolean {
        if (!enabled(c)) return false
        if (!canLock(c)) { setEnabled(c, false); return false }
        return SystemClock.elapsedRealtime() >= until
    }

    private fun graceMs(c: Context) = maxOf(GRACE[prefs(c).getInt("grace", 1).coerceIn(0, GRACE.size - 1)] * 60_000L, SLACK_MS)

    fun nextGrace(c: Context) { prefs(c).edit().putInt("grace", (prefs(c).getInt("grace", 1) + 1) % GRACE.size).apply() }
    fun graceLabel(c: Context): String = c.getString(when (GRACE[prefs(c).getInt("grace", 1).coerceIn(0, GRACE.size - 1)]) {
        0 -> R.string.lock_g0; 1 -> R.string.lock_g1; 5 -> R.string.lock_g5; else -> R.string.lock_g15
    })

    /** A screen of hers comes to the front: if locked, the lock screen goes over it. Returns true when it did. */
    fun onStart(a: Activity): Boolean {
        visible++
        if (isLocked(a)) {
            a.startActivity(Intent(a, UnlockActivity::class.java))
            return true
        }
        if (enabled(a)) until = Long.MAX_VALUE
        return false
    }

    /** A screen of hers goes away: when none is left, the grace starts to run (only if it was open: a lock screen covering one doesn't count). */
    fun onStop(c: Context) {
        visible = (visible - 1).coerceAtLeast(0)
        if (visible == 0 && !confirming && until == Long.MAX_VALUE && enabled(c)) until = SystemClock.elapsedRealtime() + graceMs(c)
    }

    /** The recents list and screenshots show nothing of her screens while the lock is on. */
    fun secure(w: Window, c: Context) {
        if (enabled(c)) w.addFlags(WindowManager.LayoutParams.FLAG_SECURE) else w.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    /** The system's prompt once, for a change in settings (turning the lock on or off); [ok] runs only after it was passed. Needs MainActivity.onActivityResult. */
    fun confirm(a: Activity, ok: () -> Unit) {
        pending = ok
        confirming = true
        @Suppress("DEPRECATION")
        a.startActivityForResult(Intent(a, UnlockActivity::class.java).putExtra(UnlockActivity.EXTRA_CONFIRM, true), REQ_CONFIRM)
    }
}
