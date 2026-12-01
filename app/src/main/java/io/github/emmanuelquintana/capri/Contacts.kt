package io.github.emmanuelquintana.capri

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.ContactsContract
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

/**
 * (1.13.0, Emma: "le pedí llamar por teléfono y no jala") "Capri, llama a mamá": she looks the name up in your contacts
 * and opens the dialer with that number written; you press call. Only if you turn it on (Ajustes › Tú › Tus contactos,
 * then Android asks): read only, the contacts never leave the phone and are never sent to her AI. She never calls by
 * herself (no CALL_PHONE): the call is always yours to start.
 */
object Contacts {
    private const val PREFS = "contacts"

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun allowed(c: Context) = c.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED
    fun on(c: Context) = prefs(c).getBoolean("on", false) && allowed(c)
    fun setOn(c: Context, on: Boolean) = prefs(c).edit().putBoolean("on", on).apply()

    private fun plain(s: String) = Normalizer.normalize(s, Normalizer.Form.NFD)
        .replace(Regex("\\p{Mn}+"), "").lowercase().replace(Regex("[^\\p{L}\\p{N} ]"), " ").replace(Regex("\\s+"), " ").trim()

    private fun score(name: String, query: String): Int {
        if (name == query) return 100
        if (name.startsWith("$query ")) return 85
        if (name.startsWith(query)) return 80
        if (name.split(' ').any { it.startsWith(query) }) return 70
        if (query.length >= 3 && name.contains(query)) return 50
        // "Juan Pérez" said as "Juan Perez López": all the words said are in the name
        val words = query.split(' ').filter { it.length >= 2 }
        if (words.size >= 2 && words.all { w -> name.split(' ').any { it.startsWith(w) } }) return 75
        return 0
    }

    /**
     * { state: "off" | "none" | "many" | "ok", name?, number?, names? } for the names she may go by
     * ("mamá", "mom"…): the best match, or the few that tie.
     */
    fun find(c: Context, queries: List<String>): JSONObject {
        if (!on(c)) return JSONObject().put("state", "off")
        val wanted = queries.map { plain(it) }.filter { it.isNotEmpty() }
        if (wanted.isEmpty()) return JSONObject().put("state", "none")
        class Hit(val contact: Long, val name: String, val number: String, val score: Int, val starred: Boolean, val primary: Boolean)
        val hits = ArrayList<Hit>()
        runCatching {
            c.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(
                    ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER,
                    ContactsContract.CommonDataKinds.Phone.STARRED,
                    ContactsContract.CommonDataKinds.Phone.IS_PRIMARY,
                ),
                null, null, null,
            )?.use { cur ->
                var seen = 0
                while (cur.moveToNext() && seen++ < 20000) {
                    val display = cur.getString(1) ?: continue
                    val number = cur.getString(2) ?: continue
                    val norm = plain(display)
                    val best = wanted.maxOf { score(norm, it) }
                    if (best > 0) hits += Hit(cur.getLong(0), display, number, best, cur.getInt(3) == 1, cur.getInt(4) > 0)
                }
            }
        }
        if (hits.isEmpty()) return JSONObject().put("state", "none")
        val top = hits.maxOf { it.score }
        val best = hits.filter { it.score == top }
        val people = best.map { it.contact }.distinct()
        if (people.size > 1) {
            val starred = best.filter { it.starred }.map { it.contact }.distinct()
            if (starred.size != 1) {
                val names = JSONArray(best.map { it.name }.distinct().take(3))
                return JSONObject().put("state", "many").put("names", names)
            }
        }
        val who = if (people.size > 1) best.first { it.starred } else best.first()
        val mine = best.filter { it.contact == who.contact }
        val pick = mine.firstOrNull { it.primary } ?: mine.first()
        return JSONObject().put("state", "ok").put("name", pick.name).put("number", pick.number.filter { it.isDigit() || it == '+' })
    }
}
