package io.github.emmanuelquintana.capri

/**
 * (1.13.7, community: "problemas al leer números") What her voice reads: numbers written with thousands separators
 * («1.234», «1,234,567», «12 345») are read as one number, not as «uno punto dos tres cuatro». Decimals («3,5», «3.5»)
 * are left as they are: every voice reads them well.
 */
object SpeechText {
    private val DOT_THOUSANDS = setOf("es", "pt", "de", "it", "vi", "fr", "ru")
    private val GROUPS_DOT = Regex("(?<![\\d.,])\\d{1,3}(?:\\.\\d{3})+(?![\\d]|[.,]\\d)")
    private val GROUPS_COMMA = Regex("(?<![\\d.,])\\d{1,3}(?:,\\d{3})+(?![\\d]|[.,]\\d)")
    private val GROUPS_SPACE = Regex("(?<=\\d)[\\u00A0\\u202F](?=\\d{3}(?!\\d))")

    fun numbers(text: String, lang: String): String {
        if (text.none { it.isDigit() }) return text
        val l = lang.substringBefore('-').substringBefore('_').lowercase()
        var out = text.replace(GROUPS_SPACE, "")
        out = if (l in DOT_THOUSANDS) out.replace(GROUPS_DOT) { it.value.replace(".", "") }
        else out.replace(GROUPS_COMMA) { it.value.replace(",", "") }
        return out
    }

    /**
     * (1.13.7, community: "problemas al leer números") whole sentences, cut where a . ! ? … is followed by a space or the end:
     * never inside a number («3.5», «1.234», «$2.50», «v1.13.7»), which used to be split in two and read as two sentences.
     */
    fun sentences(clean: String): List<String> {
        val out = mutableListOf<String>()
        val sb = StringBuilder()
        var i = 0
        while (i < clean.length) {
            val c = clean[i]
            sb.append(c)
            if (c == '.' || c == '!' || c == '?' || c == '…') {
                while (i + 1 < clean.length && clean[i + 1].let { it == '.' || it == '!' || it == '?' || it == '…' }) { i++; sb.append(clean[i]) }
                val next = clean.getOrNull(i + 1)
                if (next == null || next.isWhitespace() || next in "\"'»”)]") { sb.toString().trim().takeIf { it.isNotEmpty() }?.let { out += it }; sb.setLength(0) }
            }
            i++
        }
        sb.toString().trim().takeIf { it.isNotEmpty() }?.let { out += it }
        return out
    }
}
