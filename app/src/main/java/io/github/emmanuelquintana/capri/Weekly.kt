package io.github.emmanuelquintana.capri

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.view.View
import org.json.JSONArray
import org.json.JSONObject
import java.text.DateFormatSymbols
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * "Tu semana con Capri" (Emma, lote 2): the last 7 days on a card in Funciones, and on Sunday at 20:00 one
 * notification with her words about them (good, normal or a slow week: never a scolding).
 * - What it reads (this phone only, nothing goes out): Sleep's nights, Zen's days and sessions (its own prefs,
 *   read here as they are), and the finished activities of Agenda (prefs «agenda», key «actlog»: absent = none).
 * - Streaks: days in a row with a finished activity, days in a row sleeping 7 h or more, clean zen sessions in a row.
 *   The best ones kept in prefs «weekly». The history is what the phone keeps (14 days for sleep and zen).
 * - The same rules as assets/android/weekly-core.js (tested with node); if one changes, change the other.
 * - One inexact alarm (no exact-alarm permission), set again here at start, on boot (BootReceiver) and after each one.
 */
object Weekly {
    private const val PREFS = "weekly"
    private const val CHANNEL = "weekly"
    const val NOTIFICATION_ID = 91
    private const val ALARM_REQUEST = 92
    private const val TAP_REQUEST = 93
    private const val SLEEP_GOAL_H = 7.0
    private const val HOUR_MS = 3_600_000L
    private const val MIN_MS = 60_000L

    class Night(val start: Long, val end: Long, val awakeMs: Long)
    class Act(val kind: String, val min: Int, val at: Long)
    class Sess(val end: Long, val clean: Boolean)
    class Day(val key: String, val focusMin: Int, val done: Int, val sleepH: Double?, val unlocks: Int)
    class Best(val activity: Int, val sleep: Int, val zen: Int)
    class Summary(
        val days: List<Day>, val sleepCount: Int, val avgH: Double?,
        val bestNight: Pair<String, Double>?, val worstNight: Pair<String, Double>?,
        val unlocks: Int, val unlocksAvg: Double, val opens: Int, val sessions: Int, val clean: Int, val zenStreak: Int,
        val minutes: Int, val done: Int, val byKind: Map<String, Int>, val activeDays: Int,
        val streakAct: Int, val streakSleep: Int, val best: Best, val tone: String)

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** The Sunday note is on (by default). */
    fun on(c: Context) = prefs(c).getBoolean("remind", true)

    fun setRemind(c: Context, on: Boolean) {
        prefs(c).edit().putBoolean("remind", on).apply()
        plan(c)
    }

    // ---------- the days (local calendar days, yyyy-MM-dd, as Zen keeps them) ----------

    private fun dayKey(ms: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(ms))

    private fun addDays(key: String, n: Int): String {
        val p = key.split("-").map { it.toInt() }
        val cal = Calendar.getInstance().apply { clear(); set(p[0], p[1] - 1, p[2], 12, 0); add(Calendar.DAY_OF_YEAR, n) }
        return dayKey(cal.timeInMillis)
    }

    /** Days in a row with something, counted back from today (or from yesterday, if today has none yet). */
    private fun dayStreak(days: Set<String>, today: String): Int {
        var k = if (today in days) today else addDays(today, -1)
        var n = 0
        while (k in days) { n++; k = addDays(k, -1) }
        return n
    }

    /** The clean zen sessions in a row, from the last one back. */
    private fun cleanStreak(sessions: List<Sess>): Int {
        var n = 0
        for (s in sessions.sortedBy { it.end }.asReversed()) {
            if (!s.clean) break
            n++
        }
        return n
    }

    // ---------- the summary (the same as summarizeWeek in weekly-core.js) ----------

    fun summarize(now: Long, nights: List<Night>, zenDays: Map<String, Pair<Int, Int>>, sessions: List<Sess>, acts: List<Act>, best: Best): Summary {
        val today = dayKey(now)
        val keys = (6 downTo 0).map { addDays(today, -it) }
        val week = keys.toSet()

        // sleep, by the day you woke up (the last night of that day if there are two)
        val sleepByDay = LinkedHashMap<String, Double>()
        for (n in nights) {
            if (n.end <= 0) continue
            sleepByDay[dayKey(n.end)] = maxOf(0L, n.end - n.start - n.awakeMs).toDouble() / HOUR_MS
        }

        // finished activities: the history for the streak, the week for the sums
        val actDays = HashSet<String>()
        val byKind = LinkedHashMap<String, Int>()
        val minByDay = HashMap<String, Int>()
        val doneByDay = HashMap<String, Int>()
        var done = 0
        var minutes = 0
        for (a in acts) {
            if (a.at <= 0) continue
            val k = dayKey(a.at)
            actDays.add(k)
            if (k !in week) continue
            val min = maxOf(0, a.min)
            done++
            minutes += min
            minByDay[k] = (minByDay[k] ?: 0) + min
            doneByDay[k] = (doneByDay[k] ?: 0) + 1
            byKind[a.kind] = (byKind[a.kind] ?: 0) + min
        }

        // zen: unlocks and openings of the week, and its sessions
        var unlocks = 0
        var opens = 0
        val unlocksByDay = HashMap<String, Int>()
        for (k in keys) {
            val r = zenDays[k] ?: continue
            unlocks += r.first
            opens += r.second
            unlocksByDay[k] = r.first
        }
        val weekSessions = sessions.filter { it.end > 0 && dayKey(it.end) in week }
        val clean = weekSessions.count { it.clean }

        // the week's nights
        val weekNights = keys.filter { it in sleepByDay }.map { it to sleepByDay.getValue(it) }
        var avgH: Double? = null
        var bestNight: Pair<String, Double>? = null
        var worstNight: Pair<String, Double>? = null
        if (weekNights.isNotEmpty()) {
            avgH = weekNights.sumOf { it.second } / weekNights.size
            bestNight = weekNights.reduce { b, x -> if (x.second > b.second) x else b }
            worstNight = weekNights.reduce { b, x -> if (x.second < b.second) x else b }
        }

        val sleepGood = sleepByDay.filterValues { it >= SLEEP_GOAL_H }.keys
        val streakAct = dayStreak(actDays, today)
        val streakSleep = dayStreak(sleepGood, today)
        val streakZen = cleanStreak(sessions)
        val bestNow = Best(maxOf(best.activity, streakAct), maxOf(best.sleep, streakSleep), maxOf(best.zen, streakZen))

        val days = keys.map { k -> Day(k, minByDay[k] ?: 0, doneByDay[k] ?: 0, sleepByDay[k], unlocksByDay[k] ?: 0) }
        val activeDays = days.count { it.done > 0 || it.sleepH != null }
        val tone = when {
            activeDays >= 5 && (avgH == null || avgH >= SLEEP_GOAL_H) -> "good"
            activeDays <= 2 -> "low"
            else -> "normal"
        }
        return Summary(days, weekNights.size, avgH, bestNight, worstNight, unlocks, unlocks / 7.0, opens, weekSessions.size, clean,
            streakZen, minutes, done, byKind, activeDays, streakAct, streakSleep, bestNow, tone)
    }

    /** The week as it is on this phone now. Keeps the best streaks it has seen. */
    fun compute(c: Context, now: Long = System.currentTimeMillis()): Summary {
        val nightArr = Sleep.nights(c)
        val nights = (0 until nightArr.length()).mapNotNull { nightArr.optJSONObject(it) }
            .map { Night(it.optLong("start"), it.optLong("end"), it.optLong("awakeMs")) }

        val zp = c.getSharedPreferences("zen", Context.MODE_PRIVATE)
        val dayObj = runCatching { JSONObject(zp.getString("days", "{}") ?: "{}") }.getOrDefault(JSONObject())
        val zenDays = dayObj.keys().asSequence().associateWith { k ->
            dayObj.optJSONObject(k)?.let { it.optInt("u") to it.optInt("o") } ?: (0 to 0)
        }
        val sessArr = runCatching { JSONArray(zp.getString("sessions", "[]") ?: "[]") }.getOrDefault(JSONArray())
        val sessions = (0 until sessArr.length()).mapNotNull { sessArr.optJSONObject(it) }
            .map { Sess(it.optLong("end"), it.optBoolean("clean")) }

        val ap = c.getSharedPreferences("agenda", Context.MODE_PRIVATE)
        val actArr = runCatching { JSONArray(ap.getString("actlog", "[]") ?: "[]") }.getOrDefault(JSONArray())
        val acts = (0 until actArr.length()).mapNotNull { actArr.optJSONObject(it) }
            .map { Act(it.optString("k", "other").ifBlank { "other" }, it.optInt("min"), it.optLong("at")) }

        val wp = prefs(c)
        val best = Best(wp.getInt("bestAct", 0), wp.getInt("bestSleep", 0), wp.getInt("bestZen", 0))
        val s = summarize(now, nights, zenDays, sessions, acts, best)
        wp.edit().putInt("bestAct", s.best.activity).putInt("bestSleep", s.best.sleep).putInt("bestZen", s.best.zen).apply()
        return s
    }

    /** A number of hours or a mean, as this phone's language writes it ("7,5" or "7.5"). */
    fun decimal(c: Context, v: Double): String = String.format(c.resources.configuration.locales[0], "%.1f", v)

    /** A weekday's short name for a day key, in this phone's language. */
    fun dayLabel(c: Context, key: String): String {
        val p = key.split("-").map { it.toInt() }
        val dow = Calendar.getInstance().apply { clear(); set(p[0], p[1] - 1, p[2]) }.get(Calendar.DAY_OF_WEEK)
        return DateFormatSymbols(c.resources.configuration.locales[0]).shortWeekdays[dow].take(2)
    }

    // ---------- Sunday at 20:00 ----------

    /** The next Sunday at 20:00 after `after` (ms). */
    private fun nextSunday(after: Long): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = after
            set(Calendar.HOUR_OF_DAY, 20); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        cal.add(Calendar.DAY_OF_YEAR, (Calendar.SUNDAY - cal.get(Calendar.DAY_OF_WEEK) + 7) % 7)
        if (cal.timeInMillis <= after) cal.add(Calendar.DAY_OF_YEAR, 7)
        return cal.timeInMillis
    }

    private fun pending(c: Context) = PendingIntent.getBroadcast(c, ALARM_REQUEST, Intent(c, Fire::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    /** Sets the next Sunday's note (or cancels it, if it's off). Called at start, on boot, and after each note. */
    fun plan(c: Context) {
        val am = c.getSystemService(AlarmManager::class.java) ?: return
        runCatching {
            if (!on(c)) am.cancel(pending(c))
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextSunday(System.currentTimeMillis()), pending(c))
        }.onFailure { Diag.add("W", "weekly: ${it.message}") }
    }

    /** The Sunday note: her words about the week, tapping it opens the card. */
    private fun notifyWeek(c0: Context) {
        val c = Lang.wrap(c0)
        if (!on(c)) return
        val s = compute(c)
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.weekly_channel), NotificationManager.IMPORTANCE_DEFAULT))
        val streak = c.resources.getQuantityString(R.plurals.weekly_days, s.streakAct, s.streakAct)
        val text = if (s.avgH == null) c.getString(R.string.weekly_nonight, s.minutes, streak)
        else c.getString(when (s.tone) {
            "good" -> R.string.weekly_good
            "low" -> R.string.weekly_low
            else -> R.string.weekly_normal
        }, decimal(c, s.avgH), s.minutes, streak)
        val open = PendingIntent.getActivity(c, TAP_REQUEST,
            Intent(c, MainActivity::class.java).putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_FUNCS)
                .putExtra(MainActivity.EXTRA_WEEKLY, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(c.getString(R.string.weekly_notice_title))
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { nm.notify(NOTIFICATION_ID, n) }.onFailure { Diag.add("W", "weekly notify: ${it.message}") }
        Diag.add("I", "weekly: note sent (${s.tone})")
    }

    /** The alarm: the note, then the next Sunday (two minutes on, so it can't count the same moment twice). */
    class Fire : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) {
            runCatching { notifyWeek(c) }.onFailure { Diag.add("W", "weekly: ${it.message}") }
            val am = c.getSystemService(AlarmManager::class.java) ?: return
            if (on(c)) runCatching { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextSunday(System.currentTimeMillis() + 2 * MIN_MS), pending(c)) }
        }
    }

    // ---------- the bars of the card: one per day, the focus minutes; today in yellow ----------

    class Bars(c: Context) : View(c) {
        private var values = listOf<Int>()
        private var labels = listOf<String>()
        private val density = c.resources.displayMetrics.density
        private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Hud.PAPER_2
            textSize = 11 * density
            textAlign = Paint.Align.CENTER
            typeface = Typeface.MONOSPACE
        }

        fun set(v: List<Int>, l: List<String>) {
            values = v
            labels = l
            invalidate()
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val n = minOf(values.size, labels.size)
            if (n == 0) return
            val w = width.toFloat()
            val h = height.toFloat()
            val base = h - text.textSize * 1.5f // the labels under the bars
            val top = text.textSize * 1.4f      // room for the number over the tallest bar
            val area = base - top
            val max = maxOf(1, values.take(n).maxOrNull() ?: 1)
            val slot = w / n
            for (i in 0 until n) {
                val cx = slot * i + slot / 2
                val v = values[i]
                val bh = maxOf(2 * density, area * v / max)
                fill.color = if (i == n - 1) Hud.YELLOW else Hud.GREEN
                canvas.drawRect(cx - slot * 0.22f, base - bh, cx + slot * 0.22f, base, fill)
                if (v > 0) canvas.drawText(v.toString(), cx, base - bh - 3 * density, text)
                canvas.drawText(labels[i], cx, h - 2 * density, text)
            }
        }
    }
}
