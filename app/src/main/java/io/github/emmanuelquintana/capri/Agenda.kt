package io.github.emmanuelquintana.capri

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.provider.CalendarContract
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.TimeZone

/**
 * Your classes and your calendar (1.9.0, Emma: "que pueda interactuar con tu calendario, te recuerde
 * fechas que se acercan y los días que tengas clase, que tenga una notificación especial").
 *
 * - Your classes: the days and the time you set in «Tú». An hour before, her special notification:
 *   her face on her ink card with her yellow echo. No permission at all.
 * - Your calendar: only if you turn it on (READ_CALENDAR, read only: she never writes there). What's
 *   coming: the evening before (from 19:00) and an hour before; an all-day one the evening before and
 *   that morning (from 8:00).
 * - Nothing leaves the phone: no AI and no network here, the titles only go to your notification
 *   (and to her bubble, when she's on your screen).
 * - One inexact alarm at the next reminder (no exact-alarm permission); every few hours anyway, to
 *   see what changed in your calendar. Set again on boot, from her update job and from the app.
 */
object Agenda {
    private const val PREFS = "agenda"
    private const val CHANNEL = "agenda"
    private const val HOUR = 3_600_000L
    private const val DAY = 24 * HOUR
    private const val BEFORE = HOUR           // her "in an hour" for classes and events
    private const val EVENING = 19            // the evening before, from 19:00
    private const val MORNING = 8             // an all-day one that morning, from 8:00
    private const val LOOK_AGAIN = 4 * HOUR   // a new look at the calendar at least this often
    private const val MIN = 60_000L
    private const val WINDOW = 10 * MIN       // a moment (start, focus, break, end) goes out within this long after it's due
    private const val RUSH_ID = 7311          // her ongoing notification of «Empezar ahora»
    private const val RUSH_CHANNEL = "act_now"
    private const val NAG_WINDOW = 3 * HOUR   // (1.17) a reminder that insists gives up after this long
    private const val LOG_MAX = 400           // what you finished, kept for the weekly summary: the newest 400

    /** Your activities: a class (k absent = a class, as always), or study, work, gym, focus, other. dur: minutes (0 = none;
     *  a class with none keeps only its hour before). pf and pb: pomodoro focus and break minutes (0 = no pomodoro). */
    class Lesson(val days: Set<Int>, val h: Int, val m: Int, val name: String,
                 val kind: String = "class", val dur: Int = 0, val pf: Int = 0, val pb: Int = 0) {
        fun json(): JSONObject = JSONObject().put("d", JSONArray(days.sorted())).put("h", h).put("m", m).put("n", name).also {
            if (kind != "class") it.put("k", kind)
            if (dur > 0) it.put("dur", dur)
            if (pf > 0 && pb > 0) it.put("pf", pf).put("pb", pb)
        }
    }

    val KINDS = listOf("class", "study", "work", "gym", "focus", "other")

    /** act, mins: for an activity's moments, its kind and its minutes of focus (noted when its end comes). */
    private class Due(val key: String, val at: Long, val until: Long, val kind: String, val title: String, val text: String,
                      val event: Long = 0, val phase: String = "", val act: String = "", val mins: Int = 0,
                      val nag: Boolean = false, val rid: String = "", val insists: Boolean = false)

    /** What's on now: the activity, its phase ("start", "focus", "break", or "start" with no pomodoro), whether it's a
     *  focus block, and when the phase changes next (epoch ms). */
    class Now(val name: String, val phase: String, val focus: Boolean, val next: Long)

    private class Beat(val at: Long, val phase: String)

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    // ---------- your classes ----------

    fun lessons(c: Context): List<Lesson> = runCatching {
        val a = JSONArray(prefs(c).getString("classes", "[]"))
        (0 until a.length()).mapNotNull { i ->
            val o = a.optJSONObject(i) ?: return@mapNotNull null
            val d = o.optJSONArray("d") ?: return@mapNotNull null
            val days = (0 until d.length()).map { d.optInt(it) }.filter { it in 1..7 }.toSet()
            if (days.isEmpty()) null else parse(o, days)
        }
    }.getOrDefault(emptyList())

    private fun parse(o: JSONObject, days: Set<Int>): Lesson {
        val k = o.optString("k", "class").takeIf { it in KINDS } ?: "other"
        return Lesson(days, o.optInt("h").coerceIn(0, 23), o.optInt("m").coerceIn(0, 59), o.optString("n").take(40),
            k, o.optInt("dur").coerceIn(0, 1440), o.optInt("pf").coerceIn(0, 240), o.optInt("pb").coerceIn(0, 240))
    }

    fun setLessons(c: Context, list: List<Lesson>) {
        prefs(c).edit().putString("classes", JSONArray(list.map { it.json() }).toString()).apply()
        plan(c)
    }

    /** The name of a kind, as she says it (a class, study, work, gym, focus, other). */
    fun kindName(c: Context, k: String): String = c.getString(when (k) {
        "study" -> R.string.act_t_study
        "work" -> R.string.act_t_work
        "gym" -> R.string.act_t_gym
        "focus" -> R.string.act_t_focus
        "other" -> R.string.act_t_other
        else -> R.string.act_t_class
    })

    /** What it's called: the subject of a class, the name of an other one, or the kind. */
    fun label(c: Context, l: Lesson): String = when (l.kind) {
        "class" -> l.name.ifBlank { c.getString(R.string.agenda_class_default) }
        "other" -> l.name.ifBlank { kindName(c, "other") }
        else -> kindName(c, l.kind)
    }

    private fun pomodoro(l: Lesson) = l.kind != "class" && l.kind != "gym" && l.pf > 0 && l.pb > 0

    // ---------- «Empezar ahora»: one pomodoro you start here, not programmed (kept only on this phone) ----------

    private fun rushPrefs(c: Context) = c.getSharedPreferences("actnow", Context.MODE_PRIVATE)

    /** The one you started, and when. */
    private fun rush(c: Context): Pair<Lesson, Long>? {
        val raw = rushPrefs(c).getString("rush", null) ?: return null
        return runCatching {
            val o = JSONObject(raw)
            parse(o, emptySet()) to o.optLong("s")
        }.getOrNull()
    }

    fun rushing(c: Context): Boolean = rush(c) != null

    /** Empezar ahora: a pomodoro of 25 and 5 minutes, four rounds (gym: one hour, no pomodoro). */
    fun startNow(c: Context, kind: String) {
        val probe = Lesson(emptySet(), 0, 0, "", kind, 0, 25, 5)
        val pomo = pomodoro(probe)
        val l = Lesson(emptySet(), 0, 0, "", kind, if (pomo) 4 * 30 else 60, if (pomo) 25 else 0, if (pomo) 5 else 0)
        rushPrefs(c).edit().putString("rush", l.json().put("s", System.currentTimeMillis()).toString()).putString("lastKind", kind).apply()
        plan(c)
    }

    /** The kind you last started «Empezar ahora» with (the widget's «Empezar» starts that one, 25 and 5; gym and class
     *  have no pomodoro, so focus then). Kept on this phone only. */
    fun lastKind(c: Context): String = rushPrefs(c).getString("lastKind", null)?.takeIf { it in KINDS && it != "class" && it != "gym" } ?: "focus"

    fun stopNow(c: Context) {
        rushPrefs(c).edit().remove("rush").apply()
        c.getSystemService(NotificationManager::class.java)?.cancel(RUSH_ID)
        plan(c)
    }

    private fun clearRush(c: Context) {
        rushPrefs(c).edit().remove("rush").apply()
        c.getSystemService(NotificationManager::class.java)?.cancel(RUSH_ID)
    }

    // ---------- what you finished (the weekly summary reads it): "actlog" in the agenda prefs, [{k, min, at}] ----------

    /** Notes one finished activity: its kind, its minutes of focus, and when it ended (epoch ms). The newest [LOG_MAX] are kept. */
    fun logDone(c: Context, kind: String, minutes: Int, at: Long = System.currentTimeMillis()) {
        synchronized(this) {
            val a = log(c)
            a.put(JSONObject().put("k", kind).put("min", minutes).put("at", at))
            val kept = JSONArray()
            for (i in maxOf(0, a.length() - LOG_MAX) until a.length()) kept.put(a.get(i))
            prefs(c).edit().putString("actlog", kept.toString()).apply()
        }
    }

    /** Everything noted so far, the oldest first: [{k: kind, min: minutes of focus, at: epoch ms}]. */
    fun log(c: Context): JSONArray = runCatching { JSONArray(prefs(c).getString("actlog", "[]")) }.getOrDefault(JSONArray())

    /** Minutes of focus in one activity: its focus blocks (with no pomodoro, a study, work, focus or other one is all focus;
     *  a class or a gym has none). */
    private fun focusMinutes(l: Lesson): Int {
        if (l.kind == "class" || l.kind == "gym") return 0
        val total = if (l.dur > 0) l.dur else 60
        if (!pomodoro(l)) return total
        var t = 0
        var focus = true
        var sum = 0
        while (t < total) {
            val len = if (focus) l.pf else l.pb
            if (focus) sum += minOf(len, total - t)
            t += len
            focus = !focus
        }
        return sum
    }

    // ---------- the focus block: what's on now, her quiet while it runs (focus.js), the phone's «No molestar» if you chose it ----------

    /** What's on for one activity at [now]: null when it isn't under way (a class is never «on» here). */
    private fun nowOf(c: Context, l: Lesson, start: Long, now: Long): Now? {
        if (l.kind == "class") return null
        val end = start + (if (l.dur > 0) l.dur else 60) * MIN
        if (now < start || now >= end) return null
        val moments = beats(l, start)
        val phase = moments.lastOrNull { it.at <= now }?.phase ?: return null
        val focus = when {
            l.kind == "gym" -> false
            pomodoro(l) -> phase == "start" || phase == "focus"
            else -> true
        }
        return Now(label(c, l), phase, focus, moments.firstOrNull { it.at > now }?.at ?: end)
    }

    /** What's on now: the one you started with «Empezar ahora» first, else a programmed one (yesterday's too, past midnight). */
    fun current(c: Context, now: Long = System.currentTimeMillis()): Now? {
        rush(c)?.let { (l, s) -> nowOf(c, l, s, now)?.let { return it } }
        val today = Calendar.getInstance().apply { timeInMillis = now }
        for (plus in -1..0) {
            val day = (today.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, plus) }
            val dow = day.get(Calendar.DAY_OF_WEEK)
            for (l in lessons(c)) if (dow in l.days) nowOf(c, l, at(day, l.h, l.m), now)?.let { return it }
        }
        return null
    }

    /** True while a focus block runs (now or programmed): her page keeps quiet meanwhile. */
    fun focusing(c: Context, now: Long = System.currentTimeMillis()): Boolean = current(c, now)?.focus == true

    /** Your next programmed activity within a week (classes too), with its start; null when there's none. */
    fun next(c: Context, now: Long = System.currentTimeMillis()): Pair<Lesson, Long>? {
        val today = Calendar.getInstance().apply { timeInMillis = now }
        var best: Pair<Lesson, Long>? = null
        for (plus in 0..7) {
            val day = (today.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, plus) }
            val dow = day.get(Calendar.DAY_OF_WEEK)
            for (l in lessons(c)) {
                if (dow !in l.days) continue
                val start = at(day, l.h, l.m)
                val b = best
                if (start > now && (b == null || start < b.second)) best = l to start
            }
        }
        return best
    }

    private fun dndPrefs(c: Context) = c.getSharedPreferences("focusdnd", Context.MODE_PRIVATE) // (this phone only: not in the account)

    fun focusDnd(c: Context): Boolean = dndPrefs(c).getBoolean("on", false)
    fun dndAllowed(c: Context): Boolean = c.getSystemService(NotificationManager::class.java)?.isNotificationPolicyAccessGranted == true
    fun setFocusDnd(c: Context, on: Boolean) {
        dndPrefs(c).edit().putBoolean("on", on).apply()
        plan(c)
    }

    /** Priority only while a focus block runs (if you chose it and Android allowed it), and the filter it had put back when
     *  the block ends. Every look at the agenda does it, so the end alarm puts it back even after the app died. */
    private fun syncDnd(c: Context, focus: Boolean) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        val p = dndPrefs(c)
        val applied = p.getBoolean("applied", false)
        val want = focus && p.getBoolean("on", false) && nm.isNotificationPolicyAccessGranted
        if (want && !applied) {
            p.edit().putInt("prev", nm.currentInterruptionFilter).putBoolean("applied", true).apply()
            runCatching { nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY) }
                .onFailure { Diag.add("W", "focus dnd: ${it.javaClass.simpleName}") }
        } else if (!want && applied) {
            val prev = p.getInt("prev", NotificationManager.INTERRUPTION_FILTER_ALL)
            if (nm.isNotificationPolicyAccessGranted && prev in NotificationManager.INTERRUPTION_FILTER_ALL..NotificationManager.INTERRUPTION_FILTER_ALARMS) {
                runCatching { nm.setInterruptionFilter(prev) }.onFailure { Diag.add("W", "focus dnd back: ${it.javaClass.simpleName}") }
            }
            p.edit().remove("prev").putBoolean("applied", false).apply()
        }
    }

    /** Her page hears whether a focus block runs (focus.js): she keeps quiet meanwhile; her reminders still come. */
    private fun emitFocus(on: Boolean) {
        CapriService.current?.takeIf { it.pageReady }?.overlay?.emit("focus:set", JSONObject().put("on", on).toString())
    }

    // ---------- your calendar ----------

    fun calendarAllowed(c: Context) = c.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED
    fun calendarOn(c: Context) = prefs(c).getBoolean("calendar", false) && calendarAllowed(c)
    fun setCalendar(c: Context, on: Boolean) {
        prefs(c).edit().putBoolean("calendar", on).apply()
        plan(c)
    }

    // ---------- what's due ----------

    private fun at(day: Calendar, h: Int, m: Int = 0) = (day.clone() as Calendar).apply {
        set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, m); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    private fun clock(c: Context, t: Long) = android.text.format.DateFormat.getTimeFormat(c).format(java.util.Date(t))

    private fun upcoming(c: Context, now: Long): List<Due> {
        val out = mutableListOf<Due>()
        val who = CapriSettings.name(c).ifBlank { "choom" }
        // Chat reminders live in the same private config as the web renderer.  Keep them in
        // this alarm queue so they still fire when Capri's overlay is not running or after a
        // reboot.  The renderer removes/edits them from config; the next plan() then replaces
        // the pending alarm.
        // (1.17) Repeating ones («todos los días a las 8») and insisting ones («hasta que digas ya lo hice») come
        // with `rep` and `insist` (reminders-plus-core.js keeps `at` as the next time it rings). With her page
        // closed, the rounds it missed and the nags after each ring are worked out here from those two; with her
        // page open, her page does the nagging (its `at` moves on by itself), so nothing doubles.
        runCatching {
            val reminders = Store(c).configObjectArray("reminders")
            val pageOpen = CapriService.current != null
            for (i in 0 until reminders.length()) {
                val r = reminders.optJSONObject(i) ?: continue
                val at = r.optLong("at", 0L)
                if (at <= 0L) continue
                val id = r.optString("id").takeIf { it.isNotBlank() } ?: "${at}:$i"
                val text = r.optString("text").trim().take(140).ifBlank { c.getString(R.string.reminder_default) }
                val title = c.getString(R.string.reminder_title)
                val rep = r.optJSONObject("rep")
                val ins = r.optJSONObject("insist")
                val nags = r.optInt("nags", 0).coerceAtLeast(0)
                fun nagsAfter(t: Long, due0: Long, left: Int) {
                    if (ins == null || pageOpen || left <= 0) return
                    val every = ins.optInt("every", 10).coerceIn(2, 60) * MIN
                    for (k in 1..left) {
                        val n = t + k * every
                        if (n - due0 > NAG_WINDOW) break
                        out += Due("r:$id:$n", n, n + 15 * MIN, "reminder", title, c.getString(R.string.reminder_nag, text), nag = true, rid = id, insists = true)
                    }
                }
                out += Due("r:$id", at, at + 15 * MIN, "reminder", title, text, rid = id, insists = ins != null)
                val due0 = r.optLong("due0", at)
                nagsAfter(at, due0, ins?.optInt("max", 6)?.coerceIn(1, 12)?.minus(nags) ?: 0)
                // a repeating one her page didn't get to (closed): the rounds after, by the wall clock of today
                if (rep != null && at < now - 15 * MIN) {
                    var t = repeatAfter(rep, at, now - 15 * MIN - 1)
                    repeat(2) {
                        val round = t ?: return@repeat
                        out += Due("r:$id:$round", round, round + 15 * MIN, "reminder", title, text, rid = id, insists = ins != null)
                        nagsAfter(round, round, ins?.optInt("max", 6)?.coerceIn(1, 12) ?: 0)
                        t = repeatAfter(rep, at, round)
                    }
                }
            }
        }.onFailure { Diag.add("W", "reminders: ${it.message}") }
        // (1.17.0) your fixed payments (Bills.kt): their next charges, warned before them
        runCatching { out += billDues(c, now) }.onFailure { Diag.add("W", "bills: ${it.message}") }
        // activities: today, tomorrow and the day after (a class: its hour before, as always; and its end, if it has a length)
        val today = Calendar.getInstance().apply { timeInMillis = now }
        for (plus in 0..2) {
            val day = (today.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, plus) }
            val dow = day.get(Calendar.DAY_OF_WEEK)
            for (l in lessons(c)) {
                if (dow !in l.days) continue
                val start = at(day, l.h, l.m)
                if (l.kind == "class") {
                    val name = l.name.ifBlank { c.getString(R.string.agenda_class_default) }
                    out += Due("c:$start:${l.name.hashCode()}", start - BEFORE, start, "class",
                        c.getString(R.string.agenda_class_title, who), c.getString(R.string.agenda_class_text, name, clock(c, start)))
                    if (l.dur > 0) out += activityDues(c, l, start, "a:$start:${l.name.hashCode()}")
                } else out += activityDues(c, l, start, "a:$start:${l.kind}${l.name.hashCode()}")
            }
        }
        rush(c)?.let { (l, s) -> out += activityDues(c, l, s, "n:$s") }
        if (calendarOn(c)) out += events(c, now)
        return out
    }

    /** The moments of one activity from its start: the start, each change focus and break, and its end. A class
     *  with a length has only its end. */
    private fun beats(l: Lesson, start: Long): List<Beat> {
        val end = start + (if (l.dur > 0) l.dur else 60) * MIN
        val out = mutableListOf<Beat>()
        if (l.kind != "class") out += Beat(start, "start")
        if (pomodoro(l)) {
            var t = start
            var focus = true
            while (true) {
                t += (if (focus) l.pf else l.pb) * MIN
                if (t >= end) break
                out += Beat(t, if (focus) "break" else "focus")
                focus = !focus
            }
        }
        out += Beat(end, "end")
        return out
    }

    private fun activityDues(c: Context, l: Lesson, start: Long, id: String): List<Due> {
        val who = CapriSettings.name(c).ifBlank { "choom" }
        val name = label(c, l)
        return beats(l, start).mapIndexed { i, b ->
            val (title, text) = when (b.phase) {
                "start" -> c.getString(R.string.act_start_title, name) to
                    (if (pomodoro(l)) c.getString(R.string.act_start_pomo, l.pf, l.pb) else c.getString(R.string.act_start_text, l.dur.takeIf { it > 0 } ?: 60))
                "break" -> c.getString(R.string.act_break_title) to c.getString(R.string.act_break_text, l.pb)
                "focus" -> c.getString(R.string.act_focus_title, name) to c.getString(R.string.act_focus_text, l.pf)
                else -> c.getString(R.string.act_end_title, name) to c.getString(R.string.act_end_text, who)
            }
            Due("$id:$i", b.at, b.at + WINDOW, "act", title, text, 0, b.phase, l.kind, focusMinutes(l))
        }
    }

    private fun events(c: Context, now: Long): List<Due> {
        val out = mutableListOf<Due>()
        val uri = CalendarContract.Instances.CONTENT_URI.buildUpon().also {
            ContentUris.appendId(it, now - DAY)
            ContentUris.appendId(it, now + 3 * DAY)
        }.build()
        val cols = arrayOf(CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.SELF_ATTENDEE_STATUS)
        try {
            c.contentResolver.query(uri, cols, "${CalendarContract.Instances.VISIBLE} = 1", null, null)?.use { q ->
                while (q.moveToNext() && out.size < 60) {
                    val id = q.getLong(0)
                    val title = (q.getString(1) ?: "").trim().take(80).ifBlank { c.getString(R.string.agenda_event_default) }
                    val begin = q.getLong(2)
                    val allDay = q.getInt(3) == 1
                    if (q.getInt(4) == CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED) continue // (one you said no to)
                    if (allDay) {
                        // stored at midnight UTC: that date, here
                        val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = begin }
                        val day = Calendar.getInstance().apply { clear(); set(utc.get(Calendar.YEAR), utc.get(Calendar.MONTH), utc.get(Calendar.DAY_OF_MONTH)) }
                        val dayStart = day.timeInMillis
                        val eve = (day.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, -1) }
                        out += Due("a:$id:$dayStart:eve", at(eve, EVENING), dayStart, "event",
                            c.getString(R.string.agenda_tomorrow_title, title), c.getString(R.string.agenda_tomorrow_allday), id)
                        out += Due("a:$id:$dayStart:day", at(day, MORNING), dayStart + DAY, "event",
                            c.getString(R.string.agenda_today_title, title), c.getString(R.string.agenda_today_text), id)
                    } else {
                        val day = Calendar.getInstance().apply { timeInMillis = begin }
                        val eve = (day.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, -1) }
                        out += Due("e:$id:$begin:eve", at(eve, EVENING), begin - BEFORE, "event",
                            c.getString(R.string.agenda_tomorrow_title, title), c.getString(R.string.agenda_tomorrow_text, clock(c, begin)), id)
                        out += Due("e:$id:$begin:soon", begin - BEFORE, begin, "event",
                            c.getString(R.string.agenda_soon_title, clock(c, begin), title), c.getString(R.string.agenda_soon_text), id)
                    }
                }
            }
        } catch (e: Exception) {
            Diag.add("W", "agenda: ${e.javaClass.simpleName}") // (no titles in her log)
        }
        return out
    }

    /**
     * (1.17) What on your calendar just ended (between 1 and 30 hours ago, not all-day, not one you declined), so she can
     * ask how it went. Only with the calendar permission and switch you already gave (never asks for them); titles go
     * to her page only, which uses them in one local sentence (initiative.js) and never sends them anywhere.
     */
    fun recentEvents(c: Context, now: Long = System.currentTimeMillis()): JSONArray {
        val out = JSONArray()
        if (!calendarOn(c)) return out
        val uri = CalendarContract.Instances.CONTENT_URI.buildUpon().also {
            ContentUris.appendId(it, now - 30 * HOUR)
            ContentUris.appendId(it, now)
        }.build()
        val cols = arrayOf(CalendarContract.Instances.EVENT_ID, CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN,
            CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.SELF_ATTENDEE_STATUS)
        try {
            c.contentResolver.query(uri, cols, "${CalendarContract.Instances.VISIBLE} = 1", null, null)?.use { q ->
                while (q.moveToNext() && out.length() < 20) {
                    val end = q.getLong(3)
                    if (q.getInt(4) == 1 || end > now - HOUR || end < now - 30 * HOUR) continue
                    if (q.getInt(5) == CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED) continue
                    val title = (q.getString(1) ?: "").trim().take(80)
                    if (title.isEmpty()) continue
                    out.put(JSONObject().put("id", q.getLong(0)).put("title", title).put("begin", q.getLong(2)).put("end", end))
                }
            }
        } catch (e: Exception) {
            Diag.add("W", "agenda: ${e.javaClass.simpleName}") // (no titles in her log)
        }
        return out
    }

    // ---------- (1.17.0) Mi agenda: el calendario del teléfono, solo para leer ----------

    /** Lo que hay en tu calendario entre `from` y `to` (ms): título, at, end, allDay; nunca uno que dijiste que no. Vacío salvo que
     *  lo hayas encendido (Ajustes › Agenda). Solo lectura: ella nunca escribe ahí, y los títulos se quedan en este teléfono. */
    fun eventsBetween(c: Context, from: Long, to: Long): JSONArray {
        val out = JSONArray()
        if (!calendarOn(c) || to <= from) return out
        val uri = CalendarContract.Instances.CONTENT_URI.buildUpon().also {
            ContentUris.appendId(it, from)
            ContentUris.appendId(it, to)
        }.build()
        val cols = arrayOf(CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.SELF_ATTENDEE_STATUS)
        try {
            c.contentResolver.query(uri, cols, "${CalendarContract.Instances.VISIBLE} = 1", null, null)?.use { q ->
                while (q.moveToNext() && out.length() < 60) {
                    if (q.getInt(4) == CalendarContract.Attendees.ATTENDEE_STATUS_DECLINED) continue
                    val title = (q.getString(0) ?: "").trim().take(80)
                    if (title.isEmpty()) continue
                    out.put(JSONObject().put("title", title).put("at", q.getLong(1)).put("end", q.getLong(2)).put("allDay", q.getInt(3) == 1))
                }
            }
        } catch (e: Exception) {
            Diag.add("W", "agenda: ${e.javaClass.simpleName}") // (no titles in her log)
        }
        return out
    }

    // ---------- repeating reminders (1.17) ----------

    /** The first round of a repeating reminder strictly after `after`: `rep` as reminders-plus-core.js saves it
     *  ({ k: "day" | "days" | "every", h, m, days (0 = Sunday), ms }). By the wall clock of today, so a new time zone or
     *  daylight saving never moves «at 8». */
    private fun repeatAfter(rep: JSONObject, at: Long, after: Long): Long? {
        if (rep.optString("k") == "every") {
            val ms = rep.optLong("ms", 0L)
            if (ms < MIN) return null
            return if (after < at) at else at + ((after - at) / ms + 1) * ms
        }
        if (!rep.has("h") || !rep.has("m")) return null
        val days = rep.optJSONArray("days")?.let { a -> (0 until a.length()).map { a.optInt(it) }.toSet() }
        val base = Calendar.getInstance().apply { timeInMillis = after }
        for (i in 0..14) {
            val c = (base.clone() as Calendar).apply {
                add(Calendar.DAY_OF_YEAR, i)
                set(Calendar.HOUR_OF_DAY, rep.optInt("h")); set(Calendar.MINUTE, rep.optInt("m")); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }
            if (c.timeInMillis <= after) continue
            if (days != null && (c.get(Calendar.DAY_OF_WEEK) - 1) !in days) continue
            return c.timeInMillis
        }
        return null
    }

    /** Her sleep mode, her zen mode or a focus block: a reminder that insists waits for it to end, unless the person chose «always». */
    private fun nagsWait(c: Context, now: Long): Boolean {
        if (Store(c).configString("remindQuiet") == "always") return false
        return Sleep.on(c) || Zen.on(c) || focusing(c, now)
    }

    private fun hasReminders(c: Context): Boolean = runCatching { Store(c).configObjectArray("reminders").length() > 0 }.getOrDefault(false)
    private fun hasBills(c: Context): Boolean = runCatching { Store(c).configObjectArray("bills").length() > 0 }.getOrDefault(false)

    /** (1.17.0) Your fixed payments (Bills.kt; bills-core.js has the same rules): the next two charges of each, warned the lead
     *  days before at the hour the page keeps. A paused one, or a charge you already paid by hand, is left out. Days are the
     *  phone's own calendar (a month day past the month's end is its last day). */
    private fun billDues(c: Context, now: Long): List<Due> {
        val out = mutableListOf<Due>()
        val list = Store(c).configObjectArray("bills")
        val today = Calendar.getInstance().apply {
            timeInMillis = now
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        for (i in 0 until list.length()) {
            val b = list.optJSONObject(i) ?: continue
            if (b.optBoolean("paused", false)) continue
            val id = b.optString("id").takeIf { it.isNotBlank() } ?: continue
            val name = b.optString("name").trim().take(40)
            val rep = b.optJSONObject("rep") ?: continue
            if (name.isEmpty()) continue
            val lead = b.optInt("lead", 1).coerceIn(0, 14)
            val hour = b.optInt("h", 9).coerceIn(0, 23)
            val paidFor = b.optInt("paidFor", 0)
            val amount = if (b.isNull("amount")) null else b.optDouble("amount", Double.NaN).takeIf { it.isFinite() && it > 0 }
            val cur = b.optString("cur", "")
            val probe = today.clone() as Calendar
            var found = 0
            var guard = 0
            while (found < 2 && guard < 800) { // (two years of days: a yearly charge on the 29th of February is found too)
                guard++
                if (billOn(rep, probe)) {
                    val key = probe.get(Calendar.YEAR) * 10000 + (probe.get(Calendar.MONTH) + 1) * 100 + probe.get(Calendar.DAY_OF_MONTH)
                    if (key != paidFor) {
                        found++
                        val left = Math.round((probe.timeInMillis - today.timeInMillis).toDouble() / DAY).toInt()
                        val warnDay = probe.clone() as Calendar
                        warnDay.add(Calendar.DAY_OF_YEAR, -lead)
                        val label = if (amount == null) name else c.getString(R.string.bill_text_amount, name, billMoney(amount, cur))
                        val text = when (left) {
                            0 -> c.getString(R.string.bill_today, label)
                            1 -> c.getString(R.string.bill_tomorrow, label)
                            else -> c.getString(R.string.bill_in_days, label, left)
                        }
                        val until = (probe.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, 1) }.timeInMillis
                        out += Due("b:$id:$key", at(warnDay, hour), until, "bill", c.getString(R.string.bill_title), text)
                    }
                }
                probe.add(Calendar.DAY_OF_YEAR, 1)
            }
        }
        return out
    }

    /** Does a charge fall on this day: a week day (dow, 0 = Sunday), a month day (d) or a year's (mo, d), clamped to the month's last day. */
    private fun billOn(rep: JSONObject, day: Calendar): Boolean {
        val dom = day.get(Calendar.DAY_OF_MONTH)
        val last = day.getActualMaximum(Calendar.DAY_OF_MONTH)
        val month = day.get(Calendar.MONTH) + 1
        val d = rep.optInt("d", -1)
        return when (rep.optString("k")) {
            "week" -> day.get(Calendar.DAY_OF_WEEK) - 1 == rep.optInt("dow", -1)
            "month" -> dom == d || (d > last && dom == last)
            "year" -> month == rep.optInt("mo", -1) && (dom == d || (d > last && dom == last))
            else -> false
        }
    }

    private fun billMoney(amount: Double, cur: String): String = runCatching {
        java.text.NumberFormat.getCurrencyInstance(java.util.Locale.getDefault()).apply {
            if (cur.length == 3) currency = java.util.Currency.getInstance(cur)
        }.format(amount)
    }.getOrDefault(java.math.BigDecimal.valueOf(amount).stripTrailingZeros().toPlainString())

    // ---------- the alarm ----------

    /** Sends what's due now (once each), then sets the alarm for the next one. Off the main thread. */
    fun run(c0: Context) {
        val c = Lang.wrap(c0)
        val now = System.currentTimeMillis()
        val list = upcoming(c, now)
        val p = prefs(c)
        // what was already sent, with when it was for: forgotten 4 days later
        val sent = (p.getStringSet("sent", emptySet()) ?: emptySet()).filter { (it.substringAfterLast('@').toLongOrNull() ?: 0) > now - 4 * DAY }.toMutableSet()
        for (d in list.sortedBy { it.at }) {
            if (d.at > now) continue
            val mark = "${d.key}@${d.until}"
            if (mark in sent) continue
            if (d.nag && now < d.until && nagsWait(c, now)) continue // (1.17) not marked: it goes out once she wakes, if it is still in its window
            // (an activity's end is noted once, even when her alarm came late: the window below is for her words only)
            if (d.phase == "end" && d.act.isNotEmpty()) logDone(c, d.act, d.mins, d.at)
            sent += mark
            if (now >= d.until) continue
            notify(c, d)
        }
        p.edit().putStringSet("sent", sent).apply()
        // «Empezar ahora»: its ongoing notification says how long until the next change (a timer the phone counts itself)
        rush(c)?.let { (l, s) ->
            val moments = beats(l, s)
            val next = moments.firstOrNull { it.at > now }
            if (next == null) clearRush(c) // (its end went out above, if the phone was awake)
            else moments.lastOrNull { it.at <= now }?.let { showRush(c, label(c, l), it.phase, next.at) }
        }
        // the focus block: her quiet and the phone's «No molestar» follow it; the widget redraws with the phase
        val focus = focusing(c, System.currentTimeMillis())
        syncDnd(c, focus)
        emitFocus(focus)
        PomodoroWidget.update(c)
        schedule(c, list.map { it.at }.filter { it > now }.minOrNull(), now)
    }

    /** Her ongoing one while you're in «Empezar ahora»: the phase, and a countdown to the next change. */
    private fun showRush(c: Context, name: String, phase: String, until: Long) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        Compat.channel(nm, RUSH_CHANNEL, c.getString(R.string.act_now_channel), NotificationManager.IMPORTANCE_LOW)
        val focus = phase == "start" || phase == "focus"
        val tap = PendingIntent.getActivity(c, RUSH_ID, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = Compat.builder(c, RUSH_CHANNEL, NotificationManager.IMPORTANCE_LOW)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(if (focus) Hud.GREEN else Hud.CYAN)
            .setContentTitle(if (focus) c.getString(R.string.act_now_focus, name) else c.getString(R.string.act_now_break))
            .setContentText(c.getString(if (focus) R.string.act_now_next_break else R.string.act_now_next_focus))
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setWhen(until)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_PROGRESS)
            .setContentIntent(tap)
        runCatching { nm.notify(RUSH_ID, b.build()) }.onFailure { Diag.add("W", "agenda now: ${it.message}") }
    }

    /** Sets the next alarm (from the app, at boot, from her update job). */
    fun plan(c: Context) = Threads.make { runCatching { run(c) }.onFailure { Diag.add("W", "agenda: ${it.message}") } }.start()

    private fun schedule(c: Context, next: Long?, now: Long) {
        val am = c.getSystemService(AlarmManager::class.java) ?: return
        val pi = PendingIntent.getBroadcast(c, 0, Intent(c, Fire::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        if (lessons(c).isEmpty() && !calendarOn(c) && !rushing(c) && !hasReminders(c) && !hasBills(c)) return am.cancel(pi) // (1.17) chat reminders too: they were left without an alarm when there were no classes
        val at = minOf(next ?: Long.MAX_VALUE, now + LOOK_AGAIN).coerceAtLeast(now + 60_000)
        // (1.17 audit) a reminder said for 9:00 rings at 9:00, not minutes late in Doze: exact when Android lets her app (Ajustes › Alarmas y recordatorios), else as before
        val exact = android.os.Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()
        runCatching {
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi) else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
        }.onFailure { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi) }
    }

    /** «Ya lo hice» on a reminder's notification (1.17): it goes away, or a repeating one sets its next round (as
     *  reminders-plus-core.js onDone does), and her page, if it is open, hears the new list. */
    class Done : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val id = intent.getStringExtra("id") ?: return
            val nid = intent.getIntExtra("nid", 0)
            val pending = goAsync()
            val app = context.applicationContext
            Threads.make {
                try {
                    markDone(app, id)
                    app.getSystemService(NotificationManager::class.java)?.cancel(nid)
                } catch (e: Exception) { Diag.add("W", "reminder done: ${e.message}") } finally { pending.finish() }
            }.start()
        }
    }

    private fun markDone(c: Context, id: String) {
        val store = Store(c)
        val cfg = JSONObject(store.read(Store.CONFIG) ?: "{}")
        val list = cfg.optJSONArray("reminders") ?: return
        val out = JSONArray()
        var changed = false
        val now = System.currentTimeMillis()
        for (i in 0 until list.length()) {
            val r = list.optJSONObject(i) ?: continue
            if (r.optString("id") != id) { out.put(r); continue }
            changed = true
            // (1.17) a reminder of a habit: her page counts it once (habits.js drain), as the voice «ya lo hice» does
            r.optString("habit").takeIf { it.isNotEmpty() }?.let { h ->
                val k = "$id:${r.optLong("due0", r.optLong("at"))}"
                val done = cfg.optJSONArray("habitsDone") ?: JSONArray().also { cfg.put("habitsDone", it) }
                if ((0 until done.length()).none { done.optJSONObject(it)?.optString("k") == k }) done.put(JSONObject().put("h", h).put("k", k))
            }
            // (1.18) a medicine's reminder: her page logs that dose once (meds.js drain)
            r.optString("med").takeIf { it.isNotEmpty() }?.let { m ->
                val k = "$id:${r.optLong("due0", r.optLong("at"))}"
                val done = cfg.optJSONArray("medsDone") ?: JSONArray().also { cfg.put("medsDone", it) }
                if ((0 until done.length()).none { done.optJSONObject(it)?.optString("k") == k }) done.put(JSONObject().put("m", m).put("s", r.optString("slot")).put("k", k))
            }
            val rep = r.optJSONObject("rep") ?: continue // a one-time reminder: gone
            val next = repeatAfter(rep, r.optLong("due0", r.optLong("at")), now) ?: continue
            out.put(r.put("at", next).put("due0", next).put("nags", 0))
        }
        if (!changed) return
        cfg.put("reminders", out)
        store.write(Store.CONFIG, cfg.toString())
        CapriService.current?.onConfig(cfg)
        plan(c)
    }

    class Fire : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val done = goAsync()
            val app = context.applicationContext
            Threads.make {
                try { run(app) } catch (e: Exception) { Diag.add("W", "agenda: ${e.message}") } finally { done.finish() }
            }.start()
        }
    }

    /** Debug builds (CI): her class notification right now, to see it. */
    fun demo(c0: Context) = Threads.make {
        val c = Lang.wrap(c0)
        val start = System.currentTimeMillis() + BEFORE
        notify(c, Due("demo:$start", 0, start, "class", c.getString(R.string.agenda_class_title, CapriSettings.name(c).ifBlank { "choom" }),
            c.getString(R.string.agenda_class_text, c.getString(R.string.agenda_class_default), clock(c, start))))
    }.start()

    // ---------- her notification ----------

    // Only ever run from Compat.channel, which calls its configure lambda on 26+ only (NotificationChannel is an Android 8 class).
    @android.annotation.TargetApi(26)
    private fun describeChannel(ch: android.app.NotificationChannel, c: Context) {
        ch.description = c.getString(R.string.agenda_channel_how)
    }

    private fun face(c: Context): Bitmap? = runCatching {
        c.assets.open("capri/assets/capri/capri-face.png").use { BitmapFactory.decodeStream(it) }?.let { Bitmap.createScaledBitmap(it, 144, 144, true) }
    }.getOrNull()

    private fun notify(c: Context, d: Due) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        Compat.channel(nm, CHANNEL, c.getString(R.string.agenda_channel), NotificationManager.IMPORTANCE_HIGH) {
            describeChannel(this, c)
        }
        val open = if (d.event > 0) Intent(Intent.ACTION_VIEW, ContentUris.withAppendedId(CalendarContract.Events.CONTENT_URI, d.event))
        else Intent(c, MainActivity::class.java)
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        // (1.17) a reminder keeps ONE notification: each nag replaces the one before, and «Ya lo hice» clears it
        val nid = (if (d.rid.isNotEmpty()) "r:${d.rid}" else d.key).hashCode()
        val tap = PendingIntent.getActivity(c, d.key.hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val face = face(c)
        val b = Compat.builder(c, CHANNEL, NotificationManager.IMPORTANCE_HIGH)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(if (d.kind == "class") Hud.YELLOW else Hud.GREEN)
            .setContentTitle(d.title)
            .setContentText(d.text)
            .setStyle(Notification.BigTextStyle().bigText(d.text))
            .setCategory(if (d.kind == "class" || d.kind == "reminder" || d.kind == "bill") Notification.CATEGORY_REMINDER else Notification.CATEGORY_EVENT)
            .setContentIntent(tap)
            .setAutoCancel(true)
        if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(maxOf(d.until - System.currentTimeMillis(), 15 * 60_000L) + HOUR)
        if (AppLock.enabled(c)) { // (1.17) with the app lock on, a locked phone's screen shows that something is due, not what
            b.setVisibility(Notification.VISIBILITY_PRIVATE)
            b.setPublicVersion(Compat.builder(c, CHANNEL, NotificationManager.IMPORTANCE_HIGH).setSmallIcon(R.drawable.ic_notify).setContentTitle(c.getString(R.string.agenda_channel)).build())
        }
        if (d.insists && d.rid.isNotEmpty()) {
            // «Ya lo hice» right on the notification, also from the lock screen (a broadcast: it needs no unlocking)
            val done = PendingIntent.getBroadcast(c, nid, Intent(c, Done::class.java).putExtra("id", d.rid).putExtra("nid", nid),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            b.addAction(Notification.Action.Builder(null, c.getString(R.string.reminder_done_action), done).build())
        }
        if (d.kind == "class") {
            // her special one: her ink card, her yellow echo, her face (on it, so no second face beside it);
            // folded, a line of each so it fits; open, all of it
            fun card(lines: Int) = RemoteViews(c.packageName, R.layout.notify_class).apply {
                if (face != null) setImageViewBitmap(R.id.n_face, face)
                setTextViewText(R.id.n_title, d.title)
                setTextViewText(R.id.n_text, d.text)
                if (lines > 0) {
                    setInt(R.id.n_title, "setMaxLines", 1)
                    setInt(R.id.n_text, "setMaxLines", lines)
                }
            }
            b.setStyle(Notification.DecoratedCustomViewStyle()).setCustomContentView(card(1)).setCustomBigContentView(card(0))
        } else if (face != null) b.setLargeIcon(face)
        runCatching { nm.notify(nid, b.build()) }.onFailure { Diag.add("W", "agenda notify: ${it.message}") }
        // and she says it herself when she's on your screen
        CapriService.current?.overlay?.emit("agenda:remind", JSONObject().put("kind", d.kind).put("phase", d.phase)
            .put("title", d.title).put("text", d.text).toString())
    }
}
