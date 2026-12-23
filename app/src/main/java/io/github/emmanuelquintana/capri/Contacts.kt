package io.github.emmanuelquintana.capri

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import org.json.JSONArray
import org.json.JSONObject

/**
 * (1.14.0, Emma: "le pedí llamar por teléfono y no jalo") "Capri, llama a mamá": her page (call-core.js) understands who
 * you mean; this only hands it your contacts (names and numbers, read here and never sent anywhere: they stay in the
 * page that decides) and opens the dialer with the number written. The permission is READ_CONTACTS, only if you allow
 * it; she never places the call by herself (no CALL_PHONE): you press the green button.
 */
object Contacts {
    fun allowed(c: Context) = c.checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED

    /** [{ name, nums: [{ n, type }] }] (type: 1 home, 2 mobile, 3 work), at most 4000 people; [] without permission. */
    fun list(c: Context): JSONArray {
        val out = JSONArray()
        if (!allowed(c)) return out
        runCatching {
            val byName = LinkedHashMap<String, JSONObject>()
            c.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER, ContactsContract.CommonDataKinds.Phone.TYPE),
                null, null, null,
            )?.use { q ->
                while (q.moveToNext() && byName.size < 4000) {
                    val name = q.getString(0)?.trim().orEmpty()
                    val number = q.getString(1)?.filter { it.isDigit() || it == '+' || it == '*' || it == '#' }.orEmpty()
                    if (name.isEmpty() || number.length < 3) continue
                    val entry = byName.getOrPut(name) { JSONObject().put("name", name).put("nums", JSONArray()) }
                    val nums = entry.getJSONArray("nums")
                    if ((0 until nums.length()).none { nums.getJSONObject(it).getString("n") == number }) {
                        nums.put(JSONObject().put("n", number).put("type", q.getInt(2)))
                    }
                }
            }
            byName.values.forEach { out.put(it) }
        }.onFailure { Diag.add("W", "contacts: ${it.javaClass.simpleName} ${it.message}") }
        return out
    }

    /**
     * (1.17, «Responder correos») the e-mail address of the contact whose name is exactly [name] (ignoring case), and only
     * when that name has exactly one address. Uses READ_CONTACTS only if you already allowed it (never asked for here); null otherwise.
     */
    fun emailFor(c: Context, name: String): String? {
        val want = name.trim()
        if (want.isEmpty() || !allowed(c)) return null
        return runCatching {
            val found = LinkedHashSet<String>()
            c.contentResolver.query(
                ContactsContract.CommonDataKinds.Email.CONTENT_URI,
                arrayOf(ContactsContract.CommonDataKinds.Email.DISPLAY_NAME, ContactsContract.CommonDataKinds.Email.ADDRESS),
                null, null, null,
            )?.use { q ->
                while (q.moveToNext()) {
                    if (q.getString(0)?.trim().equals(want, ignoreCase = true)) {
                        q.getString(1)?.trim()?.takeIf { it.isNotEmpty() }?.let { found.add(it) }
                        if (found.size > 1) break
                    }
                }
            }
            found.singleOrNull()
        }.onFailure { Diag.add("W", "contacts email: ${it.javaClass.simpleName} ${it.message}") }.getOrNull()
    }

    /** The dialer with the number already written (she doesn't press call for you). */
    fun dial(c: Context, number: String): Boolean {
        val n = number.filter { it.isDigit() || it == '+' || it == '*' || it == '#' }
        if (n.length < 3 || n.length > 20) return false
        return runCatching {
            c.startActivity(Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", n, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }.isSuccess
    }

    /** Her app in front, asking for the contacts permission (a service can't show Android's prompt itself).
     *  This is the one front that is allowed by itself, and only for a «llama a…» you just asked for. But once Android
     *  stopped offering the prompt (denied for good, MainActivity keeps that as "contactsNoMore"), it is not brought up again. */
    fun ask(c: Context) {
        if (c.getSharedPreferences("app", Context.MODE_PRIVATE).getBoolean("contactsNoMore", false)) return
        c.startActivity(Intent(c, MainActivity::class.java).putExtra(MainActivity.EXTRA_ASK_CONTACTS, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
    }
}
