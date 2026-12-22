package io.github.emmanuelquintana.capri

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * (1.16.0) Tu recap: your year with Capri in numbers, kept on this phone only (SharedPreferences 'capri_recap').
 * Nothing is sent anywhere. The page (recap.html, recap.js, recap-core.js) draws the slides from [snapshot];
 * the counters are bumped where the things happen. A missing key is zero.
 *
 * Keys: first (ms, the install), since (the version it began with, "1.0" when not known), days (the days she
 * was opened, YYYY-MM-DD, comma-separated, newest 400), a counter per [COUNTERS], gameBest (JSON {game: times}),
 * seen (the campanita's card was opened), offered (the one offer after 1.16 was made).
 */
object Recap {
    private const val PREFS = "capri_recap"
    private const val DAY_MS = 86_400_000L
    private const val MAX_DAYS = 400
    private val lock = Any()

    /** The counters the page can bump (from her page, "recap:bump"): anything else is refused. */
    val COUNTERS = setOf("chat", "voice", "pets", "games", "acts", "focusMin", "music", "convos")

    /** Emma's profiles and her Discord, the only links the recap opens. */
    val LINKS = mapOf(
        "tiktok" to "https://www.tiktok.com/@emma180516_",
        "instagram" to "https://www.instagram.com/emmanuel__torre",
        "discord" to "https://discord.gg/AeS7ccArY",
    )

    /** The app each share button goes to (when it's there; else the share sheet). */
    private val TARGETS = mapOf(
        "tiktok" to "com.zhiliaoapp.musically",
        "instagram" to "com.instagram.android",
        "whatsapp" to "com.whatsapp",
        "x" to "com.twitter.android",
    )

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun today(ms: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(ms))

    private fun days(p: android.content.SharedPreferences): List<String> =
        p.getString("days", null).orEmpty().split(',').filter { it.length == 10 }

    /** Sets the install date and the version it began with, once. A fresh install says its version; else "1.0". */
    private fun ensureFirst(c: Context, p: android.content.SharedPreferences) {
        if (p.contains("first")) return
        val now = System.currentTimeMillis()
        val first = runCatching { c.packageManager.getPackageInfo(c.packageName, 0).firstInstallTime }.getOrDefault(now)
        val fresh = now - first < DAY_MS
        p.edit()
            .putLong("first", first)
            .putString("since", if (fresh) BuildConfig.VERSION_NAME.substringBefore('-') else "1.0")
            .apply()
    }

    /** One more of [key] (a counter in [COUNTERS], or any other key of this store). */
    fun bump(c: Context, key: String, n: Int = 1) = synchronized(lock) {
        if (n <= 0) return@synchronized
        val p = prefs(c)
        val ed = p.edit().putLong(key, p.getLong(key, 0L) + n)
        // (1.17) «Tu semana»: the same count per day (counts only, no text), the last 14 days kept
        if (key in COUNTERS) {
            val now = System.currentTimeMillis()
            val dk = "wk:" + today(now) + ":" + key
            ed.putLong(dk, p.getLong(dk, 0L) + n)
            val old = "wk:" + today(now - 15 * DAY_MS) + ":" + key
            if (p.contains(old)) ed.remove(old)
        }
        ed.apply()
    }

    /** (1.17) [key] counted in the last 7 days (today included): what «Tu semana» shows. */
    fun weekCount(c: Context, key: String, now: Long = System.currentTimeMillis()): Long {
        val p = prefs(c)
        var sum = 0L
        for (i in 0..6) sum += p.getLong("wk:" + today(now - i * DAY_MS) + ":" + key, 0L)
        return sum
    }

    /** From her page (HostBridge "recap:bump"): only the counters of [COUNTERS]. */
    fun count(c: Context, key: String) {
        if (key in COUNTERS) bump(c, key)
    }

    /** Once a day, when Capri opens (MainActivity): the day goes into the list of days she was used. */
    fun bumpDay(c: Context, now: Long = System.currentTimeMillis()) = synchronized(lock) {
        val p = prefs(c)
        ensureFirst(c, p)
        val day = today(now)
        val list = days(p)
        if (day in list) return@synchronized
        p.edit().putString("days", (list + day).sorted().takeLast(MAX_DAYS).joinToString(",")).apply()
    }

    /** A game's end (PageActivity.played): one more game, and one more of that game (for the favourite). */
    fun game(c: Context, id: String) = synchronized(lock) {
        val game = id.trim().take(24)
        if (game.isEmpty()) return@synchronized
        bump(c, "games")
        val p = prefs(c)
        val best = runCatching { JSONObject(p.getString("gameBest", null) ?: "{}") }.getOrDefault(JSONObject())
        best.put(game, best.optInt(game, 0) + 1)
        p.edit().putString("gameBest", best.toString()).apply()
    }

    /** The longest run of days in a row (UTC dates, so the phone's clock changes don't matter). */
    private fun streak(list: List<String>): Int {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
        val times = list.mapNotNull { runCatching { fmt.parse(it)?.time }.getOrNull() }.distinct().sorted()
        var best = 0
        var run = 0
        var prev = Long.MIN_VALUE
        for (t in times) {
            run = if (prev != Long.MIN_VALUE && t - prev == DAY_MS) run + 1 else 1
            if (run > best) best = run
            prev = t
        }
        return best
    }

    /**
     * Every number the slides need, already worked out. Nothing here leaves the phone.
     * (1.16.1) The numbers that were already kept before the counters existed are read too: the chat's own history
     * (ChatLog: messages, the days and the first one), memory.json's history (the times you talked to her), the
     * conversations, and what she remembers about you (CapriSettings.facts). The counters stay as they are and the
     * larger of the two is taken; nothing is written back. The other stores are read BEFORE the lock: ChatLog.add
     * holds its own lock and calls bump(), which takes this one, so reading them inside it could deadlock.
     */
    fun snapshot(c: Context): JSONObject {
        val chat = ChatLog.all(c)
        val chatDays = HashSet<String>()
        var chatFirst = Long.MAX_VALUE
        for (i in 0 until chat.length()) {
            val at = chat.optJSONObject(i)?.optLong("at", 0L) ?: 0L
            if (at <= 0L) continue
            chatDays.add(today(at))
            if (at < chatFirst) chatFirst = at
        }
        val memory = runCatching { JSONObject(Store(c).read(Store.MEMORY) ?: "{}") }.getOrDefault(JSONObject())
        val history = memory.optJSONArray("history")
        var said = 0
        if (history != null) for (i in 0 until history.length()) if (history.optJSONObject(i)?.optString("role") == "user") said++
        val convCount = Conversations.list(c).count { it.id != Conversations.MAIN }
        val facts = runCatching { CapriSettings.facts(c) }.getOrDefault(emptyList())
        return synchronized(lock) {
            val p = prefs(c)
            ensureFirst(c, p)
            val now = System.currentTimeMillis()
            val first = minOf(p.getLong("first", now), if (chatFirst == Long.MAX_VALUE) now else chatFirst)
            val list = (days(p) + chatDays).distinct().sorted()
            val best = runCatching { JSONObject(p.getString("gameBest", null) ?: "{}") }.getOrDefault(JSONObject())
            var top = ""
            var topTimes = 0
            best.keys().forEach { k ->
                val n = best.optInt(k)
                if (n > topTimes) { top = k; topTimes = n }
            }
            fun n(key: String) = p.getLong(key, 0L)
            JSONObject()
                .put("daysTogether", ((now - first) / DAY_MS).toInt() + 1)
                .put("daysUsed", list.size)
                .put("streak", streak(list))
                .put("chat", maxOf(n("chat"), chat.length().toLong()))
                .put("voice", maxOf(n("voice"), said.toLong()))
                .put("pets", n("pets"))
                .put("games", n("games"))
                .put("topGame", top)
                .put("topGameTimes", topTimes)
                .put("acts", n("acts"))
                .put("focusMin", n("focusMin"))
                .put("music", n("music"))
                .put("convos", maxOf(n("convos"), convCount.toLong()))
                .put("first", first)
                .put("since", p.getString("since", "1.0"))
                .put("version", BuildConfig.VERSION_NAME.substringBefore('-'))
                .put("speak", Store(c).configFlag("speak", true))
                .put("factsCount", facts.size)
                .put("facts", JSONArray(facts.take(3).map { it.replace(Regex("\\s+"), " ").trim().take(120) }))
        }
    }

    /** The campanita's first card, until you've opened your recap once. */
    fun unseen(c: Context): Boolean = !prefs(c).getBoolean("seen", false)

    fun markSeen(c: Context) = prefs(c).edit().putBoolean("seen", true).apply()

    /**
     * (1.16.0) The one offer after the update to 1.16 (MainActivity.recapOnce: «¿Quieres ver tu recap?», Sí / Luego).
     * It is never opened by itself, and a fresh install (which began in 1.16) is not offered.
     */
    fun offerDue(c: Context): Boolean {
        val p = prefs(c)
        if (p.getBoolean("offered", false) || !BuildConfig.VERSION_NAME.startsWith("1.16")) return false
        // "1.0": it was installed before (an update); a fresh install says the version it began with
        return p.getString("since", "1.0") == "1.0"
    }

    fun markOffered(c: Context) = prefs(c).edit().putBoolean("offered", true).apply()

    /** Her page's «Emma's profile» and «Discord» buttons: only the links of [LINKS]. */
    fun open(c: Context, which: String): Boolean {
        val url = LINKS[which] ?: return false
        return runCatching {
            c.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }.isSuccess
    }

    /**
     * The picture (PNG) to one of the apps in [TARGETS] (a share button), or to the system's share sheet when
     * that app isn't there. The text goes along as the message, and the page copies it to the clipboard too.
     */
    fun share(c: Context, target: String, png: ByteArray, text: String): Boolean {
        val file = File(File(c.cacheDir, "inbox").apply { mkdirs() }, "recap.png")
        file.writeBytes(png)
        val uri = ApkProvider.recap(c)
        val send = Intent(Intent.ACTION_SEND)
            .setType("image/png")
            .putExtra(Intent.EXTRA_STREAM, uri)
            .putExtra(Intent.EXTRA_TEXT, text)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = ClipData.newRawUri("", uri)
        val pkg = TARGETS[target]
        if (pkg != null && runCatching { c.startActivity(Intent(send).setPackage(pkg)) }.isSuccess) return true
        return runCatching { c.startActivity(Intent.createChooser(send, null)) }.isSuccess
    }

    /** «Guardar imagen»: the PNG into Downloads (in a Capri folder on Android 10 and up, through MediaStore). */
    fun saveImage(c: Context, png: ByteArray, name: String): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, "image/png")
                    put(MediaStore.Downloads.RELATIVE_PATH, "Download/Capri")
                }
                val uri = c.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
                c.contentResolver.openOutputStream(uri)?.use { it.write(png) } ?: return false
            } else {
                @Suppress("DEPRECATION")
                val dir = File(android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS), "Capri")
                dir.mkdirs()
                File(dir, name).writeBytes(png)
            }
            true
        } catch (e: Exception) {
            Diag.add("W", "recap save: ${e.message}")
            false
        }
    }
}
