package io.github.emmanuelquintana.capri

import android.content.Context

/**
 * (1.18) «Descubre a Capri»: once a week Capri shows ONE thing she can do that you have not tried yet, on Inicio, with a
 * button that opens it. «Ya la uso» (or opening it from there) marks it tried and the week's pick moves to the next one.
 * It never nags: no notification, no sound, nothing outside the card.
 *
 * To add a feature: add its id to [ORDER] (the order is the order they are offered) and a case in MainActivity.discoverItem(id)
 * (its title, one line, icon, colour and what opens). Nothing else.
 *
 * The pure part (no Android types) is what the JVM tests run; the rest keeps the state in the "app" preferences.
 */
object Discover {
    /** The ids, in the order they are offered. */
    val ORDER: List<String> = listOf("agenda", "lists", "habits", "bills", "routines", "automations", "widgets", "meetings", "places", "moments", "selfcheck", "cook", "mood", "journal", "breathe", "stories", "room", "easy", "recap")

    const val WEEK_MS: Long = 7L * 24L * 3600L * 1000L

    private const val PREFS = "app"
    private const val KEY_TRIED = "discTried"
    private const val KEY_ID = "discId"
    private const val KEY_WEEK = "discWeek"

    /** The week number of [now] (weeks since the epoch; what matters is that it changes every 7 days). */
    fun week(now: Long): Long = Math.floorDiv(now, WEEK_MS)

    /**
     * This week's pick. The stored pick stays for the whole week (it does not change under her finger) unless she tried it
     * meanwhile; a new week takes the first id of [order] that is not tried, is not the one that was offered last week
     * (so a «luego» does not repeat at once) and [applies]. Null when everything was tried.
     */
    fun pick(tried: Set<String>, storedId: String?, storedWeek: Long, now: Long, order: List<String> = ORDER, applies: (String) -> Boolean = { true }): String? {
        val w = week(now)
        if (storedId != null && storedWeek == w && storedId in order && storedId !in tried && applies(storedId)) return storedId
        val fresh = order.firstOrNull { it !in tried && it != storedId && applies(it) }
        // only one thing left and it is the one offered last week: offer it again rather than nothing
        return fresh ?: order.firstOrNull { it !in tried && applies(it) }
    }

    /** How many of [order] were tried, for «3 de 13». */
    fun triedCount(tried: Set<String>, order: List<String> = ORDER): Int = order.count { it in tried }

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun tried(ctx: Context): Set<String> = HashSet(prefs(ctx).getStringSet(KEY_TRIED, emptySet()) ?: emptySet())

    /** This week's pick (stored, so it holds all week), or null when everything was tried. */
    fun current(ctx: Context, applies: (String) -> Boolean = { true }, now: Long = System.currentTimeMillis()): String? {
        val p = prefs(ctx)
        val id = pick(tried(ctx), p.getString(KEY_ID, null), p.getLong(KEY_WEEK, 0L), now, ORDER, applies)
        if (id != null) p.edit().putString(KEY_ID, id).putLong(KEY_WEEK, week(now)).apply()
        return id
    }

    /** She tried it (opened it from here, or said she already uses it). */
    fun markTried(ctx: Context, id: String) {
        val set = tried(ctx).toMutableSet()
        set.add(id)
        prefs(ctx).edit().putStringSet(KEY_TRIED, set).apply()
    }

    /** «Ver consejos otra vez»-style reset (Ajustes › Avanzado). */
    fun reset(ctx: Context) {
        prefs(ctx).edit().remove(KEY_TRIED).remove(KEY_ID).remove(KEY_WEEK).apply()
    }
}
