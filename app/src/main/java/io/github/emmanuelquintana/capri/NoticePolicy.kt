package io.github.emmanuelquintana.capri

import android.content.Context

/** A notification may still be kept for an explicit reply; this controls only Capri's announcements. */
internal object NoticeFilter {
    fun permits(pkg: String, quiet: Boolean, selectedOnly: Boolean, selected: Set<String>): Boolean =
        !quiet && (!selectedOnly || pkg in selected)
}

internal class NoticePolicy(context: Context) {
    private val prefs = context.getSharedPreferences("notice_policy", Context.MODE_PRIVATE)
    var quiet: Boolean
        get() = prefs.getBoolean("quiet", false)
        set(value) { prefs.edit().putBoolean("quiet", value).apply() }
    var selectedOnly: Boolean
        get() = prefs.getBoolean("selected_only", false)
        set(value) { prefs.edit().putBoolean("selected_only", value).apply() }
    var selected: Set<String>
        get() = prefs.getStringSet("apps", emptySet())?.toSet() ?: emptySet()
        set(value) { prefs.edit().putStringSet("apps", value.toSet()).apply() }
    /** (1.13.0, Emma: "leer notificaciones") "off", "who" (the app and who writes) or "full" (and the message too). Off unless you choose. */
    var read: String
        get() = prefs.getString("read", "off") ?: "off"
        set(value) { prefs.edit().putString("read", if (value == "who" || value == "full") value else "off").apply() }
    /** (1.17, Emma: "avisa de los correos importantes de Gmail") Off unless you turn it on; reads only the notice's sender and subject. */
    var mail: Boolean
        get() = prefs.getBoolean("mail", false)
        set(value) { prefs.edit().putBoolean("mail", value).apply() }
    /** (1.17, «¿qué me perdí?») keep the notices in memory (never on disk) so she can sum them up when you ask. Off unless you choose. */
    var missed: Boolean
        get() = prefs.getBoolean("missed", false)
        set(value) { prefs.edit().putBoolean("missed", value).apply() }
    /** (1.17) also let the AI you already use write that summary, from a cleaned copy (app, who, short text without long numbers). Off unless you choose. */
    var missedAi: Boolean
        get() = prefs.getBoolean("missed_ai", false)
        set(value) { prefs.edit().putBoolean("missed_ai", value).apply() }
    /** (1.17, «Responder correos») keep the important mail notices in memory (never on disk) so she can draft a reply you ask for. Needs the mail alerts. Off unless you choose. */
    var mailReply: Boolean
        get() = prefs.getBoolean("mail_reply", false)
        set(value) { prefs.edit().putBoolean("mail_reply", value).apply() }
    /** (1.17) also let the AI you already use word that reply, from a cleaned copy of the mail's sender and subject. Off unless you choose. */
    var mailReplyAi: Boolean
        get() = prefs.getBoolean("mail_reply_ai", false)
        set(value) { prefs.edit().putBoolean("mail_reply_ai", value).apply() }
    fun permits(pkg: String) = NoticeFilter.permits(pkg, quiet, selectedOnly, selected)
}
