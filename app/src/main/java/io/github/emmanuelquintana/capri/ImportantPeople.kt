package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONArray

/**
 * (1.18, «Personas importantes») the pure part: how a sender's name is cleaned and matched, and what to do with a notice
 * (announce it, hold it for «qué me perdí», or leave it to the usual rules). No Android objects in here (JVM test:
 * ImportantRulesTest.kt).
 */
internal object ImportantRules {
    enum class Decision { ANNOUNCE, HOLD, PASS }

    private val POSSESSIVES = setOf(
        "mi", "mis", "my", "ma", "mon", "mes", "meu", "minha", "meus", "meine", "mein", "mio", "mia",
        "моя", "мой",
    )
    private val LEADING_MULTI = listOf("il mio", "il mia", "của tôi")
    private val ARTICLES = setOf("a", "to", "de")

    /** Words that name the same person in other languages (already normalized: no accents, lowercase). */
    private val GROUPS: List<Set<String>> = listOf(
        setOf("mama", "mami", "mommy", "mom", "mum", "mother", "madre", "mae", "maman", "mutter", "mamma", "mamy",
            "мама", "мамa", "母", "ママ", "お母さん"),
        setOf("papa", "pap", "dad", "daddy", "father", "padre", "pai", "pere", "vater", "papa", "папа", "父", "パパ", "お父さん"),
        setOf("hermano", "brother", "irmao", "frere", "bruder", "fratello", "брат", "兄", "弟"),
        setOf("hermana", "sister", "irma", "soeur", "schwester", "sorella", "сестра", "姉", "妹"),
        setOf("abuela", "abuelita", "grandma", "granny", "nana", "avo", "oma", "nonna", "бабушка"),
        setOf("abuelo", "abuelito", "grandpa", "opa", "nonno", "дедушка"),
        setOf("esposo", "esposa", "novio", "novia", "pareja", "husband", "wife", "boyfriend", "girlfriend", "marido",
            "mulher", "namorado", "namorada", "mari", "femme", "cheri", "mann", "frau", "marito", "moglie", "муж", "жена"),
    )

    /** Lowercase, accents and marks gone, every character that is not a letter or a digit turned into a space. */
    fun normalize(s: String): String {
        val decomposed = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD)
        val noMarks = decomposed.replace(Regex("\\p{M}+"), "")
        val sb = StringBuilder(noMarks.length)
        for (ch in noMarks) sb.append(if (Character.isLetterOrDigit(ch)) ch else ' ')
        return sb.toString().split(' ').filter { it.isNotEmpty() }.joinToString(" ")
    }

    private fun hasCjk(s: String): Boolean = s.any {
        val script = Character.UnicodeScript.of(it.code)
        script == Character.UnicodeScript.HAN || script == Character.UnicodeScript.HIRAGANA || script == Character.UnicodeScript.KATAKANA
    }

    /** The name as it is matched: normalized, without a leading possessive («mi», «my», «私の») or article («a», «de»), 40 characters at most. */
    fun cleanName(raw: String): String {
        var s = normalize(raw)
        var again = true
        while (again) {
            again = false
            val multi = LEADING_MULTI.firstOrNull { s.startsWith("$it ") }
            if (multi != null) {
                s = s.substring(multi.length + 1)
                again = true
                continue
            }
            if (s.startsWith("私の") && s.length > 2) {
                s = s.substring(2).trimStart()
                again = true
                continue
            }
            val first = s.substringBefore(' ')
            if (s.contains(' ') && (first in POSSESSIVES || first in ARTICLES)) {
                s = s.substringAfter(' ')
                again = true
            }
        }
        return s.take(40).trim()
    }

    /**
     * Whether the sender [who] is one of [names]: all the name's words are in it (whole words only, so «Ana» is not in
     * «Banana»), or a name in Han/kana matches inside it, or a name is one of the same person in another language (mom and mamá).
     */
    fun matches(who: String, names: Collection<String>): Boolean {
        val nw = normalize(who)
        if (nw.isEmpty()) return false
        val tokens = nw.split(' ').toSet()
        for (raw in names) {
            val n = cleanName(raw)
            if (n.isEmpty()) continue
            if (tokens.containsAll(n.split(' '))) return true
            if (hasCjk(n) && nw.contains(n)) return true
            val group = GROUPS.firstOrNull { n in it }
            if (group != null && group.any { it in tokens }) return true
        }
        return false
    }

    /**
     * What to do with one notice. PASS: the mode is off, it is not a message (or an email), or nobody is chosen.
     * ANNOUNCE: one of the candidate senders is a chosen person. HOLD: a message from someone else.
     */
    fun decide(active: Boolean, isMessage: Boolean, who: List<String>, names: Collection<String>): Decision {
        if (!active || !isMessage || names.isEmpty()) return Decision.PASS
        return if (who.any { matches(it, names) }) Decision.ANNOUNCE else Decision.HOLD
    }
}

/**
 * (1.18, «Personas importantes», Emma: "avísame solo si escribe mi mamá") With it on and people chosen, Capri announces only
 * the messages from them; the others are held in memory for «qué me perdí» (CapriNotifications.kt). The names are stored only in
 * SharedPreferences "important_people" on this phone, never logged or sent.
 */
internal object ImportantPeople {
    private const val PREF = "important_people"
    private const val MAX = 20

    /** Messages held since the mode was last cleared (in memory only, not on disk). */
    @Volatile var held: Int = 0

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    fun on(ctx: Context): Boolean = prefs(ctx).getBoolean("on", false)

    fun setOn(ctx: Context, on: Boolean) {
        prefs(ctx).edit().putBoolean("on", on).apply()
    }

    fun names(ctx: Context): List<String> {
        val raw = prefs(ctx).getString("names", null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
        }.getOrDefault(emptyList())
    }

    /** Replaces the list: each name cleaned, blanks and repeats dropped, 20 at most. */
    fun setNames(ctx: Context, list: List<String>) {
        val clean = list.map { ImportantRules.cleanName(it) }.filter { it.isNotEmpty() }.distinct().take(MAX)
        val arr = JSONArray()
        clean.forEach { arr.put(it) }
        prefs(ctx).edit().putString("names", arr.toString()).apply()
    }

    fun add(ctx: Context, name: String) {
        if (ImportantRules.cleanName(name).isEmpty()) return
        setNames(ctx, names(ctx) + name)
    }

    fun remove(ctx: Context, name: String) {
        val wanted = ImportantRules.cleanName(name)
        if (wanted.isEmpty()) return
        setNames(ctx, names(ctx).filter { ImportantRules.cleanName(it) != wanted })
    }

    /** On, and at least one person chosen. */
    fun active(ctx: Context): Boolean = on(ctx) && names(ctx).isNotEmpty()

    fun clearHeld() {
        held = 0
    }
}
