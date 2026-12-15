package io.github.emmanuelquintana.capri

import android.app.Activity
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.CheckBox
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Modo Zen (Emma: "que lleve el conteo de veces que desbloqueaste tu móvil en modo zen y te felicité por no
 * abrir ciertas apps que tú pongas en una lista").
 * - On only when you turn it on (Funciones › Modo Zen, a time or until you turn it off, or "Capri, modo zen").
 *   Off, nothing is counted and nothing is checked: no timer, no usage queries.
 * - Every unlock (ACTION_USER_PRESENT, from CapriService) is counted.
 * - With "Acceso de uso" given (the same access as gamer mode, GameWatch.kt) and apps chosen in the list, she
 *   notices when one of them comes to the front (UsageStats, only while the screen is on) and says so: a
 *   notification, and her bubble if she is on your screen.
 * - When the time is up, or you turn it off: a notification with her words (congratulations if you opened none),
 *   and the session kept. Kept for the last 14 days: unlocks, openings, sessions and the streak of clean ones.
 * Only the package names of the apps you chose are kept, on this phone only.
 */
object Zen {
    private const val PREFS = "zen"
    private const val CHANNEL = "capri-zen"
    private const val DAYS = 14
    private const val TICK_MS = 3000L
    const val NOTIFICATION_ID = 88      // a app from your list opened
    const val END_NOTIFICATION_ID = 89  // the session's end
    private const val END_REQUEST = 84  // the alarm that ends it by itself
    private val OVERLAYS = setOf("com.android.systemui") // the shade and the like: not where you are

    private val main = Handler(Looper.getMainLooper())
    private var app: Context? = null
    private var ticking = false
    private var lastFront = ""

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun on(c: Context) = prefs(c).getBoolean("on", false)
    /** When it ends by itself (ms), or 0 until you turn it off. */
    fun until(c: Context) = prefs(c).getLong("until", 0L)
    /** The apps to avoid, by package name. */
    fun apps(c: Context): Set<String> = prefs(c).getStringSet("apps", emptySet())?.toSet() ?: emptySet()
    private fun setApps(c: Context, pkgs: Set<String>) { prefs(c).edit().putStringSet("apps", pkgs.toSet()).apply() }
    private fun days(c: Context): JSONObject = runCatching { JSONObject(prefs(c).getString("days", "{}") ?: "{}") }.getOrDefault(JSONObject())
    private fun sessions(c: Context): JSONArray = runCatching { JSONArray(prefs(c).getString("sessions", "[]") ?: "[]") }.getOrDefault(JSONArray())
    private fun dayKey(ms: Long) = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(ms))
    private fun cutoff(now: Long) = now - DAYS * 24L * 60 * 60 * 1000

    /** On, for `minutes` (0: until you turn it off). Turned on already: the time changes only if you give one. */
    fun start(c: Context, minutes: Int) {
        val now = System.currentTimeMillis()
        val p = prefs(c).edit()
        if (!on(c)) p.putBoolean("on", true).putLong("start", now).putInt("sUnlocks", 0).putInt("sOpens", 0)
        val end = if (minutes > 0) now + minutes.coerceAtMost(720) * 60_000L else if (on(c)) until(c) else 0L
        p.putLong("until", end).apply()
        lastFront = ""
        if (end > 0) scheduleEnd(c, end) else cancelEnd(c)
        ensureTick(c)
        Diag.add("I", "zen: on" + if (minutes > 0) " ($minutes min)" else "")
    }

    /** Off (the card, "Capri, apaga el modo zen", or its time is up): the session kept, and her words about it. */
    fun stop(c: Context): JSONObject? {
        cancelEnd(c)
        stopTick()
        if (!on(c)) return null
        val p = prefs(c)
        val now = System.currentTimeMillis()
        val unlocks = p.getInt("sUnlocks", 0)
        val opens = p.getInt("sOpens", 0)
        val session = JSONObject().put("start", p.getLong("start", now)).put("end", now)
            .put("unlocks", unlocks).put("opens", opens).put("clean", opens == 0)
        val kept = JSONArray()
        val list = sessions(c).put(session)
        for (i in 0 until list.length()) {
            val s = list.optJSONObject(i) ?: continue
            if (s.optLong("end") >= cutoff(now)) kept.put(s)
        }
        p.edit().putBoolean("on", false).putLong("until", 0L).putString("sessions", kept.toString()).apply()
        val line = if (opens == 0) clean(c, unlocks) else dirty(c, opens, unlocks)
        notify(c, END_NOTIFICATION_ID, c.getString(R.string.zen_end_title), line)
        emit("zen:end", JSONObject().put("line", line).put("face", if (opens == 0) "laugh" else "calm"))
        Diag.add("I", "zen: off ($unlocks unlocks, $opens opens)")
        return session
    }

    /** The phone was unlocked (CapriService, ACTION_USER_PRESENT). */
    fun unlocked(c: Context) {
        if (!on(c)) return
        val end = until(c)
        if (end in 1..System.currentTimeMillis()) { stop(c); return }
        bump(c, "u")
        ensureTick(c)
    }

    /** Her service is up again (or the phone restarted): the zen goes on where it was, or ends if its time is up. */
    fun resume(c: Context) {
        if (!on(c)) return
        val end = until(c)
        if (end > 0 && System.currentTimeMillis() >= end) { stop(c); return }
        if (end > 0) scheduleEnd(c, end)
        ensureTick(c)
    }

    /** What's kept for the last 14 days: unlocks, openings of your list, sessions, and the streak of clean ones. */
    fun summary(c: Context): JSONObject {
        val now = System.currentTimeMillis()
        val min = dayKey(cutoff(now))
        var unlocks = 0
        var opens = 0
        val d = days(c)
        for (k in d.keys().asSequence().toList()) {
            if (k < min) continue
            val r = d.optJSONObject(k) ?: continue
            unlocks += r.optInt("u")
            opens += r.optInt("o")
        }
        val list = sessions(c)
        var count = 0
        for (i in 0 until list.length()) if ((list.optJSONObject(i)?.optLong("end") ?: 0L) >= cutoff(now)) count++
        var streak = 0
        for (i in list.length() - 1 downTo 0) {
            val s = list.optJSONObject(i) ?: continue
            if (s.optLong("end") < cutoff(now) || !s.optBoolean("clean")) break
            streak++
        }
        return JSONObject().put("unlocks", unlocks).put("opens", opens).put("sessions", count).put("streak", streak)
    }

    /** The apps to avoid: the phone's apps with their icons, checked in a list (as the notices' picker). */
    fun pickApps(a: Activity) {
        val pm = a.packageManager
        val all = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .filter { it.first != a.packageName }.distinctBy { it.first }.sortedBy { it.second.lowercase() }
        val chosen = apps(a).toMutableSet()
        val density = a.resources.displayMetrics.density
        fun dp(v: Int) = (v * density).toInt()
        val rows = object : ArrayAdapter<Pair<String, String>>(a, 0, all) {
            override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
                val row = (convertView as? LinearLayout) ?: LinearLayout(a).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    setPadding(dp(16), dp(10), dp(16), dp(10))
                    addView(ImageView(a), LinearLayout.LayoutParams(dp(36), dp(36)).apply { rightMargin = dp(12) })
                    addView(TextView(a), LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
                    addView(CheckBox(a))
                }
                val item = getItem(position) ?: return row
                val (pkg, label) = item
                (row.getChildAt(0) as ImageView).setImageDrawable(runCatching { pm.getApplicationIcon(pkg) }.getOrNull())
                (row.getChildAt(1) as TextView).text = label
                val box = row.getChildAt(2) as CheckBox
                box.setOnCheckedChangeListener(null)
                box.isChecked = pkg in chosen
                box.setOnCheckedChangeListener { _, checked -> if (checked) chosen.add(pkg) else chosen.remove(pkg) }
                row.setOnClickListener { box.toggle() }
                return row
            }
        }
        val list = ListView(a).apply { adapter = rows }
        android.app.AlertDialog.Builder(a).setTitle(R.string.zen_pick_title)
            .setView(list)
            .setPositiveButton(android.R.string.ok) { _, _ -> setApps(a, chosen) }
            .setNegativeButton(android.R.string.cancel, null).show()
    }

    // ---------- inside ----------

    private fun bump(c: Context, kind: String) {
        val p = prefs(c)
        val now = System.currentTimeMillis()
        val key = if (kind == "u") "sUnlocks" else "sOpens"
        p.edit().putInt(key, p.getInt(key, 0) + 1).apply()
        val d = days(c)
        val today = dayKey(now)
        val rec = d.optJSONObject(today) ?: JSONObject().put("u", 0).put("o", 0)
        rec.put(kind, rec.optInt(kind) + 1)
        d.put(today, rec)
        val min = dayKey(cutoff(now))
        for (k in d.keys().asSequence().toList()) if (k < min) d.remove(k)
        p.edit().putString("days", d.toString()).apply()
    }

    private fun vetoed(c: Context, pkg: String) {
        bump(c, "o")
        val label = runCatching { c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(pkg, 0)).toString() }.getOrDefault(pkg)
        val line = String.format(c.resources.getStringArray(R.array.zen_veto_lines).random(), label)
        notify(c, NOTIFICATION_ID, c.getString(R.string.zen_notice_title), line)
        emit("zen:veto", JSONObject().put("line", line).put("face", "look"))
        Diag.add("I", "zen: an app from the list in front ($pkg)")
    }

    private fun clean(c: Context, unlocks: Int): String =
        String.format(c.resources.getStringArray(R.array.zen_clean_lines).random(), unlocks)

    private fun dirty(c: Context, opens: Int, unlocks: Int): String =
        String.format(c.resources.getStringArray(R.array.zen_dirty_lines).random(), opens, unlocks)

    // the tick runs only while the screen is on and the zen is on: nothing at all when it's off
    private val tick = object : Runnable {
        override fun run() {
            val c = app
            if (c == null || !on(c) || !interactive(c)) { ticking = false; return }
            runCatching { check(c) }.onFailure { Diag.add("W", "zen: ${it.message}") }
            if (ticking) main.postDelayed(this, TICK_MS)
        }
    }

    private fun ensureTick(c: Context) {
        app = c.applicationContext
        if (ticking) return
        ticking = true
        main.post(tick)
    }

    private fun stopTick() {
        ticking = false
        main.removeCallbacks(tick)
    }

    private fun interactive(c: Context) = c.getSystemService(PowerManager::class.java)?.isInteractive == true

    private fun check(c: Context) {
        val end = until(c)
        if (end > 0 && System.currentTimeMillis() >= end) { stop(c); return }
        val picked = apps(c)
        if (picked.isEmpty() || !GameWatch.allowed(c)) return // no list, or no "Acceso de uso": only the unlocks count
        val front = frontApp(c) ?: return // nothing came to the front in the last minute
        if (front == lastFront) return
        lastFront = front
        if (front in picked) vetoed(c, front)
    }

    // the app in front, from what Android says came to the front or went away in the last minute (as GameWatch does):
    // null when nothing happened, "" when the one in front went away and nothing came after
    private fun frontApp(c: Context): String? {
        val usm = c.getSystemService(UsageStatsManager::class.java) ?: return null
        val now = System.currentTimeMillis()
        val events = usm.queryEvents(now - 60_000, now)
        val e = UsageEvents.Event()
        var cur: String? = null
        var seen = false
        @Suppress("DEPRECATION")
        val resumed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) UsageEvents.Event.ACTIVITY_RESUMED else UsageEvents.Event.MOVE_TO_FOREGROUND
        @Suppress("DEPRECATION")
        val paused = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) UsageEvents.Event.ACTIVITY_PAUSED else UsageEvents.Event.MOVE_TO_BACKGROUND
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            val pkg = e.packageName ?: continue
            if (pkg in OVERLAYS || pkg == c.packageName) continue
            when (e.eventType) {
                resumed -> { cur = pkg; seen = true }
                paused -> if (pkg == cur || cur == null) { cur = ""; seen = true }
            }
        }
        return if (seen) cur else null
    }

    private fun emit(channel: String, json: JSONObject) {
        CapriService.current?.takeIf { it.pageReady }?.overlay?.emit(channel, json.toString())
    }

    private fun notify(c: Context, id: Int, title: String, text: String) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.zen_channel), NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = PendingIntent.getActivity(c, 90, Intent(c, MainActivity::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        runCatching { nm.notify(id, n) }
    }

    private fun endIntent(c: Context) = PendingIntent.getBroadcast(c, END_REQUEST, Intent(c, End::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun scheduleEnd(c: Context, at: Long) {
        val am = c.getSystemService(AlarmManager::class.java) ?: return
        runCatching { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, endIntent(c)) }.onFailure { Diag.add("W", "zen: end: ${it.message}") }
    }

    private fun cancelEnd(c: Context) {
        runCatching { c.getSystemService(AlarmManager::class.java)?.cancel(endIntent(c)) }
    }

    /** Its time is up (the alarm): the session ends by itself. */
    class End : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) {
            if (on(c) && until(c) in 1..System.currentTimeMillis()) stop(Lang.wrap(c))
        }
    }
}
