package io.github.emmanuelquintana.capri

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject

/**
 * Amazon Music has no public API, so Capri cannot list or search its library. Search and play both open Amazon's
 * own search page: in the app when it handles the link, else in the browser.
 */
object AmazonMusic {
    private const val HOME = "https://music.amazon.com/"
    private const val SEARCH = "https://music.amazon.com/search/"

    fun status(c: Context): JSONObject = JSONObject()
        .put("connected", true)
        .put("pending", false)
        .put("client", "")
        .put("error", "")
        .put("lists", false)
        .put("installed", MusicSession.installed(c, "amazon"))
        .put("access", MusicSession.listening(c))

    /** Opens Amazon's search for the query. Always returns an empty list, since no results are read. */
    fun search(c: Context, query: String): JSONArray {
        val term = query.trim().take(200)
        if (term.isEmpty()) return JSONArray()
        MusicSession.open(c, "amazon", SEARCH + Uri.encode(term))
        return JSONArray()
    }

    /** Opens Amazon's search for the query (its front page when empty). Throws IllegalStateException("app") when nothing can open it. */
    fun play(c: Context, query: String) {
        val term = query.trim().take(200)
        val url = if (term.isEmpty()) HOME else SEARCH + Uri.encode(term)
        if (!MusicSession.open(c, "amazon", url)) throw IllegalStateException("app")
    }
}
