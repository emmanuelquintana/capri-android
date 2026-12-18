package io.github.emmanuelquintana.capri

import android.content.Context

/**
 * (1.15.0) The campanita of what's new: how many things you haven't seen yet. Three kinds: a newer version to
 * update to, each version of the changelog newer than the last one you saw, and each news item of the feed you
 * haven't seen (a key of title, date and version). Kept in SharedPreferences 'capri_bell'.
 * The first time it runs, what was already there doesn't count: only the newest changelog version does.
 */
object Bell {
    private const val PREFS = "capri_bell"
    private const val K_INIT = "init"
    private const val K_NEWS_INIT = "newsInit"
    private const val K_CHANGELOG = "changelog" // the newest changelog version seen
    private const val K_UPDATE = "update" // the update version seen
    private const val K_NEWS = "news" // the keys of the news seen

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun key(item: NewsFeed.Item): String = listOf(item.title, item.date.orEmpty(), item.version.orEmpty()).joinToString("|")

    /** (1.15.7) true when the campanita hasn't shown that item yet (the background watch tells only those). */
    fun unseenKey(c: Context, item: NewsFeed.Item): Boolean = key(item) !in prefs(c).getStringSet(K_NEWS, emptySet()).orEmpty()

    /** [versions]: the changelog's versions shown, newest first. [update]: the version to update to, if there's one. */
    fun unseen(c: Context, versions: List<String>, news: List<NewsFeed.Item>, update: String?): Int {
        val p = prefs(c)
        if (!p.getBoolean(K_INIT, false)) {
            // the versions before the newest were there already: only the newest one counts (1)
            p.edit().putBoolean(K_INIT, true).putString(K_CHANGELOG, versions.getOrNull(1).orEmpty()).apply()
        }
        if (!p.getBoolean(K_NEWS_INIT, false) && NewsFeed.loadedOnce(c)) {
            // the news there at the first look were there already (even none: the first one ever published is news)
            p.edit().putBoolean(K_NEWS_INIT, true).putStringSet(K_NEWS, news.map { key(it) }.toSet()).apply()
        }
        val idx = versions.indexOf(p.getString(K_CHANGELOG, null).orEmpty())
        val changes = if (idx < 0) versions.size else idx // a version not seen yet (or gone from the list): all of them
        val updates = if (update != null && update != p.getString(K_UPDATE, null)) 1 else 0
        val seen = p.getStringSet(K_NEWS, emptySet()).orEmpty()
        val newsCount = news.count { key(it) !in seen }
        val recap = if (Recap.unseen(c)) 1 else 0 // (1.16.0) Tu recap's first card
        return changes + updates + newsCount + recap
    }

    /** Opening the popup (or closing it) has shown all of it: the badge goes away until something new comes. */
    fun markSeen(c: Context, versions: List<String>, news: List<NewsFeed.Item>, update: String?) {
        val e = prefs(c).edit().putBoolean(K_INIT, true)
        versions.firstOrNull()?.let { e.putString(K_CHANGELOG, it) }
        update?.let { e.putString(K_UPDATE, it) }
        if (news.isNotEmpty() || NewsFeed.loadedOnce(c)) e.putBoolean(K_NEWS_INIT, true).putStringSet(K_NEWS, news.map { key(it) }.toSet())
        e.apply()
    }
}
