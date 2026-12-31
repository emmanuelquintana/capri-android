package io.github.emmanuelquintana.capri

import android.content.Context

/**
 * (1.18) «Modo fácil»: bigger letters and only the buttons you need, for people who want it simple (older people, first-timers).
 * Nothing is removed: the full app is one switch away, and search and the guided tour still reach every screen.
 *
 * What changes while it is on:
 *  - every text is [SCALE] times bigger (Ui.text), the buttons a little taller;
 *  - the bar keeps three buttons: Chat, Inicio and Ajustes ([barSlots]);
 *  - Inicio keeps «Iniciar», the update card and three big buttons (talk, help, back to the full app) ([homeKeeps]);
 *  - her own pages (WebView) zoom in (PageActivity.info → a11y.js).
 *
 * The pure part (no Android types) is what the JVM tests run; [on] and [set] keep the switch in the "app" preferences.
 */
object Easy {
    /** Letters are this much bigger. 1.3 keeps the 48 dp targets and the bar inside the screen on a 360 dp phone. */
    const val SCALE: Float = 1.3f

    /** Pages (WebView) zoom a little less than native text: they already use bigger type than the bar. */
    const val PAGE_ZOOM: Float = 1.25f

    private const val PREFS = "app"
    private const val KEY = "easyMode"

    /** The text size in sp, bigger when [on]. */
    fun scaled(size: Float, on: Boolean): Float = if (on) size * SCALE else size

    /** A minimum height in dp, taller when [on] (a thumb-sized target gets a bigger thumb). */
    fun taller(dp: Int, on: Boolean): Int = if (on) Math.round(dp * 1.25f) else dp

    /** The bar's buttons that stay (0 Chat, 1 Inicio, 2 Mi Capri, 3 Ocio, 4 Ajustes). */
    fun barSlots(on: Boolean): List<Int> = if (on) listOf(0, 1, 4) else listOf(0, 1, 2, 3, 4)

    /** The blocks of Inicio that stay in easy mode. Unknown ids stay (a new block shows until someone decides). */
    val HOME_HIDDEN: Set<String> = setOf("community", "recap", "todo", "discover", "selfcheck", "commands")

    fun homeKeeps(block: String, on: Boolean): Boolean = !on || block !in HOME_HIDDEN

    /** Whether easy mode is on. */
    fun on(ctx: Context): Boolean = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY, false)

    fun set(ctx: Context, on: Boolean) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY, on).apply()
    }
}
