package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * (1.16.0, Emma: "que deje seleccionar varios temas… debo de poder elegir qué tipos de noticias recibo… añade varias
 * fuentes") Ajustes › Noticias: the topics, your own interests and the sources of her news. The list of topics and
 * sources is the page's own (assets/android/news-catalog.js, the JSON between its markers), so the app and her news
 * (news.js) never disagree. What you pick goes to config.json as
 *   news: { topics: ["geek"], interests: ["Doomsday"], sources: ["ign.com"] }
 * (news.js cleans it again before using it).
 */
object NewsPrefs {
    class Topic(val id: String, val label: String)
    class Source(val site: String, val name: String, val group: String)
    class Catalog(val topics: List<Topic>, val groups: List<Pair<String, String>>, val sources: List<Source>)

    @Volatile private var json: JSONObject? = null

    private fun raw(context: Context): JSONObject {
        json?.let { return it }
        val text = context.assets.open("android/news-catalog.js").bufferedReader().use { it.readText() }
        val start = text.indexOf("/*JSON*/") + "/*JSON*/".length
        val end = text.indexOf("/*END*/")
        return JSONObject(text.substring(start, end)).also { json = it }
    }

    /** The topics and sources with their names in [lang]; the sources in your language first within each group. */
    fun catalog(context: Context, lang: String): Catalog = runCatching {
        val j = raw(context)
        fun name(o: JSONObject?) = o?.optString(lang)?.ifEmpty { null } ?: o?.optString("en") ?: ""
        val tArr = j.getJSONArray("topics")
        val topics = (0 until tArr.length()).map { tArr.getJSONObject(it) }.map { Topic(it.getString("id"), name(it.optJSONObject("label"))) }
        val g = j.getJSONObject("groups")
        val groups = g.keys().asSequence().map { it to name(g.optJSONObject(it)) }.toList()
        val sArr = j.getJSONArray("sources")
        val all = (0 until sArr.length()).map { sArr.getJSONObject(it) }
        val mine = { o: JSONObject -> o.optJSONArray("langs")?.let { a -> (0 until a.length()).any { a.optString(it) == lang } } == true }
        val sources = all.sortedWith(compareBy<JSONObject>({ o -> groups.indexOfFirst { it.first == o.optString("group") } }, { o -> if (mine(o)) 0 else 1 }))
            .map { Source(it.getString("site"), it.getString("name"), it.optString("group")) }
        Catalog(topics, groups, sources)
    }.getOrElse { Catalog(emptyList(), emptyList(), emptyList()) }

    private fun list(o: JSONObject, key: String): MutableList<String> {
        val a = o.optJSONArray(key) ?: return mutableListOf()
        return (0 until a.length()).mapNotNull { a.optString(it).ifEmpty { null } }.toMutableList()
    }

    /** What you picked: (topics, interests, sources). */
    fun read(context: Context): Triple<MutableList<String>, MutableList<String>, MutableList<String>> {
        val o = Store(context).configObject("news") ?: JSONObject()
        return Triple(list(o, "topics"), list(o, "interests"), list(o, "sources"))
    }

    fun save(context: Context, topics: List<String>, interests: List<String>, sources: List<String>) {
        CapriSettings.set(context, "news", JSONObject()
            .put("topics", JSONArray(topics)).put("interests", JSONArray(interests)).put("sources", JSONArray(sources)))
    }

    private val SITE = Regex("^(?=.{3,80}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:/[\\w\\-./]*)?$")

    /** A site as you'd type it ("https://www.IGN.com/") as news.js keeps it ("ign.com"), or "" if it isn't one. */
    fun cleanSite(s: String): String {
        val t = s.trim().lowercase().replace(Regex("^[a-z]+://"), "").removePrefix("www.").replace(Regex("[?#].*$"), "").trimEnd('/')
        return if (SITE.matches(t)) t else ""
    }

    /** An interest as news.js keeps it: no quotes, one space, at most 40 letters; "" if too short. */
    fun cleanInterest(s: String): String = s.replace(Regex("[\"\\s]+"), " ").trim().take(40).takeIf { it.length >= 2 } ?: ""
}
