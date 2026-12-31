package io.github.emmanuelquintana.capri

import java.text.Normalizer

/**
 * (1.17.x, «saluda por su nombre») the pure part of joining her greeting and a name: «Hola, Ana.» is her recorded greeting
 * (hi.* in her pack, «Hola,») followed by her recorded name (name.*, «Ana.»), two pieces at most. No Android objects in here
 * (JVM test: VoiceComposeTest.kt). CapriVoice.compose does the lookups; Ears.kt plays the two pieces one after the other.
 */
internal object VoiceCompose {
    /** Words only: lower case, no accents, no punctuation or emoji ("¡Hola!" is "hola"). CapriVoice.plain is this. */
    fun plain(s: String): String = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim()

    /**
     * [folded] (already [plain]) read as «<prefix> <rest>», where the prefix is one of [prefixes] (plain too) and the rest is
     * a name ([isName] says so). The longest prefix that fits wins. Returns (prefix, rest), or null when it isn't that shape.
     */
    fun splitHi(folded: String, prefixes: Collection<String>, isName: (String) -> Boolean): Pair<String, String>? {
        val f = folded.trim()
        if (f.isEmpty()) return null
        for (p in prefixes.filter { it.isNotEmpty() }.sortedByDescending { it.length }) {
            if (!f.startsWith("$p ")) continue
            val rest = f.substring(p.length + 1).trim()
            if (rest.isNotEmpty() && isName(rest)) return p to rest
        }
        return null
    }
}
