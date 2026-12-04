package io.github.emmanuelquintana.capri

/** Until calibrated intent validation exists, never introduce words from an unverified model. */
internal object NeuralAgreement {
    private fun normalize(s: String) = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim()

    fun same(first: String, second: String): Boolean = first.isNotBlank() && normalize(first) == normalize(second)

    // Complete, parameter-free commands: no need to hold the answer for another inference.
    fun fast(text: String): Boolean {
        val command = normalize(text).replace(Regex("^(?:(?:oye|hey|hola) )?capri\\s+"), "")
        return command in setOf("pausa", "pausa la musica", "siguiente cancion", "que hora es")
    }
}
