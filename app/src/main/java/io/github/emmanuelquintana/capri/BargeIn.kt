package io.github.emmanuelquintana.capri

import java.text.Normalizer

/**
 * (1.18) Interrumpirla hablando: while she speaks, a STOP or CHANGE phrase said by you is obeyed, with or without
 * her name first; anything else is not. Pure Kotlin (no Android), so it is tested on the JVM (BargeInTest).
 * The tables are the same ones the PC's ears use (src-tauri/src/followup.rs): change them in both places.
 */
object BargeIn {
    enum class Kind { NONE, STOP, CHANGE }

    /** Nothing is taken before this long after her voice started: the first moments are her own sound. */
    const val MIN_MS = 600L

    /** The whole utterance, her name included, has at most this many words. */
    const val MAX_WORDS = 4

    private val NAMES = listOf("capri", "kapri", "капри", "カプリ").map { normalize(it) }

    val STOP: Map<String, List<String>> = mapOf(
        "es" to listOf("es para", "detente", "basta", "silencio", "cállate", "ya basta", "ya", "cancela", "alto"),
        "en" to listOf("stop", "stop it", "enough", "quiet", "cancel"),
        "fr" to listOf("arrête", "arrete", "stop", "assez", "tais-toi"),
        "pt" to listOf("para", "pare", "chega", "silêncio"),
        "de" to listOf("stopp", "halt", "genug", "ruhe"),
        "it" to listOf("basta", "fermati", "silenzio", "smettila"),
        "ru" to listOf("стоп", "хватит", "замолчи"),
        "vi" to listOf("dừng lại", "thôi", "im đi"),
        "ja" to listOf("やめて", "ストップ", "止めて", "もういい"),
    )

    val CHANGE: Map<String, List<String>> = mapOf(
        "es" to listOf("es mejor otra cosa", "otra cosa", "mejor no", "espera", "espera espera", "olvídalo", "cambia de tema"),
        "en" to listOf("never mind", "something else", "wait", "hold on", "forget it"),
        "fr" to listOf("autre chose", "attends", "laisse tomber"),
        "pt" to listOf("outra coisa", "espera", "esquece"),
        "de" to listOf("etwas anderes", "warte", "vergiss es"),
        "it" to listOf("altra cosa", "aspetta", "lascia stare"),
        "ru" to listOf("другое", "подожди", "забудь"),
        "vi" to listOf("cái khác", "đợi đã"),
        "ja" to listOf("別のこと", "ちょっと待って"),
    )

    private val STOP_ALL: Set<String> = STOP.values.flatten().map { normalize(it) }.toSet()
    private val CHANGE_ALL: Set<String> = CHANGE.values.flatten().map { normalize(it) }.toSet()

    /** Lowercase, accents and punctuation out, single spaces: both sides of every comparison go through this.
     *  (The Japanese voiced mark ゛ stays: プ and フ are different sounds.) */
    fun normalize(text: String): String = Normalizer.normalize(text.lowercase(), Normalizer.Form.NFD)
        .replace(Regex("[\\p{M}&&[^\\u3099\\u309A]]+"), "")
        .replace(Regex("[^\\p{L}\\p{N}]+"), " ")
        .trim()

    /**
     * What she should do about [heard], said [elapsedMs] after her voice started, while she says [spoken].
     * The whole utterance (optionally prefixed by her name) must be exactly a phrase. A phrase that is also a
     * word sequence of her own words is her echo, not you, unless her name came first.
     */
    fun classify(heard: String, spoken: String, elapsedMs: Long): Kind {
        if (elapsedMs < MIN_MS) return Kind.NONE
        val all = normalize(heard)
        if (all.isEmpty() || all.split(' ').size > MAX_WORDS) return Kind.NONE
        // her name first: «Capri, para» (Japanese and Russian names may be said without a space)
        val name = NAMES.firstOrNull { all.startsWith("$it ") || (it.any { c -> c.code > 127 } && all.startsWith(it)) }
        val phrase = if (name != null) all.removePrefix(name).trim() else all
        if (phrase.isEmpty()) return Kind.NONE
        val kind = when (phrase) {
            in STOP_ALL -> Kind.STOP
            in CHANGE_ALL -> Kind.CHANGE
            else -> return Kind.NONE
        }
        if (name == null && echoes(phrase, spoken)) return Kind.NONE
        return kind
    }

    /** The phrase as a word sequence of her text (Japanese has no spaces: there it is a plain substring). */
    private fun echoes(phrase: String, spoken: String): Boolean {
        val said = normalize(spoken)
        if (said.isEmpty()) return false
        if (phrase.any { isCjk(it) }) return said.contains(phrase)
        return " $said ".contains(" $phrase ")
    }

    private fun isCjk(c: Char) = c.code in 0x3040..0x30FF || c.code in 0x4E00..0x9FFF
}
