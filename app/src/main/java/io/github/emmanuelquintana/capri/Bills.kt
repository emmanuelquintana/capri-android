package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * (1.17.0) Your fixed payments and budgets (bills.js, the page bills.html): the page mirrors its list here, so Agenda.kt can
 * warn you about a charge with the app closed. Only the list is kept, in this phone's config under «bills» (LOCAL in Account.kt:
 * never in the account copy). Nothing is sent anywhere; the warnings are the phone's own notifications.
 */
object Bills {
    const val MAX = 60

    /** The list the page sent (a JSON array of objects, at most 60), kept as it is; then her warnings are planned again. */
    fun sync(c: Context, json: String) {
        runCatching {
            val list = JSONArray(json)
            val out = JSONArray()
            for (i in 0 until list.length()) {
                if (out.length() >= MAX) break
                list.optJSONObject(i)?.let { out.put(it) }
            }
            val store = Store(c)
            val cfg = JSONObject(store.read(Store.CONFIG) ?: "{}")
            cfg.put("bills", out)
            store.write(Store.CONFIG, cfg.toString())
            Agenda.plan(c)
        }.onFailure { Diag.add("W", "bills: ${it.message}") }
    }
}
