package io.github.emmanuelquintana.capri

import android.content.Context

/**
 * (1.17) «Pistas en el momento»: Capri teaches ONE small tip at a time, each tip only once ever, never insisting.
 * The first call only records when the app was first opened. Then the first tip comes a day later, and the next
 * one at least 20 hours after the last. The tips come in a fixed order, and a tip that does not apply is skipped.
 *
 * [pick] is the pure core (no Android types, so the JVM tests run it); [next] and [markShown] keep the state in
 * the "app" preferences, the same file MainActivity uses.
 */
object Hints {
    /** What the caller knows about the phone right now. */
    class Ctx(val menuOk: Boolean, val sizeAsked: Boolean, val earsOn: Boolean, val notifyMissing: Boolean, val searchSeen: Boolean)

    /** The ids in the order they are offered. */
    val ORDER: List<String> = listOf("menu", "size", "ears", "notify", "search")

    const val HOUR_MS: Long = 3600L * 1000L
    /** The first tip waits this long after the first opening. */
    const val FIRST_AFTER_HOURS: Long = 24L
    /** Two tips are at least this far apart. */
    const val GAP_HOURS: Long = 20L

    private const val PREFS = "app"
    private const val KEY_SEEN = "hintsSeen"
    private const val KEY_START = "hintsStart"
    private const val KEY_LAST = "hintsLast"

    /** The first tip of [ORDER] that is not seen yet and applies to [ctx]; null when none is due now. */
    fun pick(seen: Set<String>, startedAt: Long, lastAt: Long, now: Long, ctx: Ctx): String? {
        if (startedAt == 0L) return null
        if (now - startedAt < FIRST_AFTER_HOURS * HOUR_MS) return null
        if (lastAt != 0L && now - lastAt < GAP_HOURS * HOUR_MS) return null
        for (id in ORDER) {
            if (seen.contains(id)) continue
            if (!applies(id, ctx)) continue
            return id
        }
        return null
    }

    /** Whether the tip [id] still makes sense for this phone. */
    fun applies(id: String, ctx: Ctx): Boolean = when (id) {
        "menu" -> ctx.menuOk
        "size" -> !ctx.sizeAsked
        "ears" -> !ctx.earsOn
        "notify" -> ctx.notifyMissing
        "search" -> !ctx.searchSeen
        else -> false
    }

    /**
     * The tip to show now, or null. The first call ever only stores the start of the count (and returns null).
     */
    fun next(ctx: Context, c: Ctx): String? {
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val started = prefs.getLong(KEY_START, 0L)
        if (started == 0L) {
            prefs.edit().putLong(KEY_START, now).apply()
            return null
        }
        val seen = HashSet<String>(prefs.getStringSet(KEY_SEEN, emptySet()) ?: emptySet())
        return pick(seen, started, prefs.getLong(KEY_LAST, 0L), now, c)
    }

    /** Remember that the tip [id] was shown: it is never shown again, and the next one waits 20 hours. */
    /** (1.17) A tip tied to what she is doing right now: only if it was never shown, and not right after another tip (2 min). */
    fun moment(ctx: Context, id: String, now: Long = System.currentTimeMillis()): Boolean {
        val prefs = ctx.getSharedPreferences("app", Context.MODE_PRIVATE)
        if (id in (prefs.getStringSet(KEY_SEEN, emptySet()) ?: emptySet())) return false
        return now - prefs.getLong("hintsLast", 0L) >= 2 * 60 * 1000L
    }

    fun markShown(ctx: Context, id: String) {
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val seen = HashSet<String>(prefs.getStringSet(KEY_SEEN, emptySet()) ?: emptySet())
        seen.add(id)
        prefs.edit().putStringSet(KEY_SEEN, seen).putLong(KEY_LAST, System.currentTimeMillis()).apply()
    }

    /** The text of the tip [id] (R.string.hint_<id>). */
    fun textOf(id: String): Int = when (id) {
        "menu" -> R.string.hint_menu
        "size" -> R.string.hint_size
        "ears" -> R.string.hint_ears
        "notify" -> R.string.hint_notify
        else -> R.string.hint_search
    }

    /** The button of the tip [id] (R.string.hint_<id>_do), or null for a tip with no button. */
    fun actionOf(id: String): Int? = when (id) {
        "size" -> R.string.hint_size_do
        "ears" -> R.string.hint_ears_do
        "notify" -> R.string.hint_notify_do
        else -> null
    }
}
