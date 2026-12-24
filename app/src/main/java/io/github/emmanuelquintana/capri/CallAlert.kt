package io.github.emmanuelquintana.capri

/**
 * (1.17, «Capri te avisa cuando te llaman») the pure part of the call alert: which notice is an incoming call, who is
 * calling, which recorded line to say next, and whether to say it again. No Android objects in here (JVM test:
 * CallAlertTest.kt; the same rules in assets/android/call-alert-core.js).
 *
 * It only reads the notification the phone already shows (the notification access you gave Capri). No phone-state,
 * call-log or contacts permission is asked, and nothing about the call is kept.
 */
internal object CallAlert {
    /** Notification.CATEGORY_CALL, and the extras of Android 12+ (EXTRA_CALL_TYPE = "android.callType"; 1 = incoming). */
    const val CATEGORY_CALL = "call"
    const val EXTRA_CALL_TYPE = "android.callType"
    const val CALL_TYPE_INCOMING = 1

    /**
     * An incoming call that is ringing now: a call notice that is not a call in progress (no chronometer, not an ongoing
     * call type). From Android 12 it is the call type; before, a full-screen or ongoing call notice (ringing ones are).
     */
    fun isIncoming(category: String?, callType: Int, sdk: Int, fullScreen: Boolean, ongoing: Boolean, chronometer: Boolean): Boolean {
        if (category != CATEGORY_CALL || chronometer) return false
        return if (sdk >= 31) callType == CALL_TYPE_INCOMING else (fullScreen || ongoing)
    }

    /**
     * Who is calling, as the call app titles it, or "" when the name must not be said: the notice hides its content on the
     * lock screen, there is no title, or the title is a long number (a phone number, not a name). At most 40 characters.
     */
    fun callWho(title: String, secret: Boolean): String {
        if (secret) return ""
        val t = title.replace(Regex("\\s+"), " ").trim()
        if (t.isEmpty()) return ""
        val digits = t.replace(Regex("[\\s+()\\-.]"), "")
        if (digits.length >= 7 && digits.all { it.isDigit() }) return ""
        return t.take(40)
    }

    /** Titles that come before a name, not part of it (Dr. López, Mr. Smith). Compared without the dot, in lower case. */
    private val HONORIFICS = setOf("dr", "dra", "sr", "sra", "lic", "ing", "mr", "mrs", "ms")
    private val NOT_NAME_CHARS = Regex("[^\\p{L}\\p{M}\\p{N}'’.\\- ]")

    /**
     * The first name in the caller's title, for her recorded name clip: the first word with letters, without emojis, symbols
     * and honorifics ("mamá ❤" → "mamá", "Ana García Trabajo" → "Ana", "Dr. López" → "López", "+52 55 1234" → ""). When the whole
     * title is a name clip ([isNameClip] takes the words as they are), the whole title is it ("María José", if she has that one).
     */
    fun firstName(title: String, isNameClip: (String) -> Boolean = { false }): String {
        val clean = title.replace(NOT_NAME_CHARS, " ").replace(Regex("\\s+"), " ").trim()
        if (clean.isEmpty()) return ""
        if (isNameClip(clean)) return clean.take(40)
        return clean.split(' ')
            .map { it.trim('.', '-', '\'', '’') }
            .firstOrNull { it.any { c -> c.isLetter() } && it.lowercase() !in HONORIFICS }
            .orEmpty()
    }

    /** What she says after her call line: [word] as her recorded name ([recorded]) when she has a clip for it, else the whole
     *  name in the phone's voice ("Es …"), as before. Null when the name must not be said at all (see [callWho]). */
    data class NameSpeech(val word: String, val recorded: Boolean)

    fun nameSpeech(title: String, secret: Boolean, isNameClip: (String) -> Boolean): NameSpeech? {
        if (secret) return null
        val first = firstName(title, isNameClip)
        if (first.isNotEmpty() && isNameClip(first)) return NameSpeech(first, recorded = true)
        val who = callWho(title, secret = false)
        return if (who.isEmpty()) null else NameSpeech(who, recorded = false)
    }

    /** The next line to say: one of [lines], never the same as [last] when there is another one. "" when there are none. */
    fun pickCallLine(lines: List<String>, last: String, random: (Int) -> Int = { n -> kotlin.random.Random.nextInt(n) }): String {
        if (lines.isEmpty()) return ""
        val fresh = lines.filter { it != last }
        val pool = if (fresh.isEmpty()) lines else fresh
        return pool[random(pool.size)]
    }

    /** Say it again? Only after the first time (two times at most for one call), and only while the call still rings. */
    fun shouldRepeat(timesSaid: Int, stillRinging: Boolean): Boolean = stillRinging && timesSaid == 1

    /** The recorded lines of her call pack (call.n1710-01…08), exact words, for es and en; none for other languages. */
    val PACK = mapOf(
        "es" to listOf(
            "Te están llamando, choom.", "Oye, entra una llamada.", "Suena tu teléfono, ¿contestas?", "Llamada entrante.",
            "¡Ey, te marcan!", "Alguien te está llamando.", "Te llaman, no lo dejes sonando.", "¡Uy, suena el teléfono!",
        ),
        "en" to listOf(
            "You're getting a call, choom.", "Hey, a call just came in.", "Your phone's ringing. Going to pick up?", "Incoming call.",
            "Hey, someone is calling you!", "Someone is calling you.", "They're calling, don't let it ring out.", "Whoa, the phone's ringing!",
        ),
    )
}
