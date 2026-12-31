package io.github.emmanuelquintana.capri

import kotlin.math.abs
import java.io.ByteArrayOutputStream
import java.io.InputStream

/** Reject corrupt or severely clipped generated PCM; this does not classify what the voice says. */
internal object VoiceAudioGuard {
    /** Collect a complete bounded PCM16 response before any part reaches the speaker. */
    fun readPcm16(input: InputStream, maxBytes: Int, live: () -> Boolean): ByteArray? {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(4096)
        while (live()) {
            val count = input.read(buf)
            if (count < 0) break
            if (count == 0) continue
            require(count <= maxBytes - out.size()) { "voice audio too large" }
            out.write(buf, 0, count)
        }
        if (!live()) return null
        val pcm = out.toByteArray()
        require(safePcm16(pcm)) { "invalid voice audio" }
        return pcm
    }

    /**
     * (1.18.2, community: «dice cosas que no están en el texto») the cloud voice sometimes adds words of its own (it
     * continues a sample's story) before or after what it was given. Those extra words make the audio longer than any
     * reading of this text at this speed could be. True when [pcm] (24 kHz mono PCM16, [rate] samples/s) is clearly too
     * long for [text]. Generous on purpose (slow readers and pauses pass), so it only catches a clear invention.
     */
    fun runsLong(pcm: ByteArray, text: String, speed: Double, rate: Int): Boolean {
        val weight = spokenWeight(text) ?: return false
        if (weight <= 0.0) return false
        val seconds = pcm.size / 2.0 / rate
        val pauses = text.count { it in ",;:.!?…—–¿¡" } * 0.25
        val limit = weight / (8.0 * speed.coerceIn(0.5, 2.0)) + 1.5 + pauses
        return seconds > limit
    }

    /**
     * How much speech [text] holds, in «letters» of an ordinary word: a digit takes about five (a number is read as words),
     * a short word in capitals is spelled out (about three each). Null for writing systems where a character is a whole
     * syllable or word (Japanese, Chinese, Korean, Thai): letters can't measure those, so the guard stays out.
     */
    internal fun spokenWeight(text: String): Double? {
        var total = 0.0
        for (word in text.split(Regex("[\\s]+"))) {
            val letters = word.filter { it.isLetter() }
            if (letters.any { Character.UnicodeScript.of(it.code) in NO_COUNT }) return null
            val spelled = letters.length in 2..6 && letters.all { it.isUpperCase() }
            total += letters.length * (if (spelled) 3.0 else 1.0) + word.count { it.isDigit() } * 5.0
        }
        return total
    }

    private val NO_COUNT = setOf(
        Character.UnicodeScript.HAN, Character.UnicodeScript.HIRAGANA, Character.UnicodeScript.KATAKANA,
        Character.UnicodeScript.HANGUL, Character.UnicodeScript.THAI,
    )

    fun safePcm16(pcm: ByteArray): Boolean {
        if (pcm.isEmpty() || pcm.size % 2 != 0) return false
        // Fish was asked for headerless PCM, so common container or error payloads are not audio.
        val headers = listOf("RIFF", "OggS", "ID3", "{\"")
        if (headers.any { magic -> pcm.size >= magic.length && magic.indices.all { pcm[it] == magic[it].code.toByte() } }) return false
        var clipped = 0
        var crossings = 0
        var previous = 0
        var sum = 0.0
        var energy = 0.0
        for (i in pcm.indices step 2) {
            val sample = ((pcm[i].toInt() and 0xff) or (pcm[i + 1].toInt() shl 8)).toShort().toInt()
            if (abs(sample) >= 32735) clipped++
            if ((sample < 0) != (previous < 0) && sample != 0) crossings++
            if (sample != 0) previous = sample
            sum += sample
            energy += sample.toDouble() * sample
        }
        val n = pcm.size / 2
        return clipped.toLong() * 10 <= n && !noiseLike(n, crossings, sum / 32768.0, energy / (32768.0 * 32768.0))
    }

    /**
     * (1.14.0, Emma: "ruidos raros que hacía aleatoriamente") audio that is neither clipped nor broken but isn't a
     * voice either: static, a buzz, a wrong-format stream read as samples. A sentence of speech crosses zero in about
     * 5 to 20 % of its samples; noise does so in a third or more, loudly, or sits far off the middle.
     */
    private fun noiseLike(count: Int, crossings: Int, sum: Double, energy: Double): Boolean {
        if (count < 2400) return false // too short to say (a tenth of a second)
        val rms = kotlin.math.sqrt(energy / count)
        val mean = sum / count
        if (abs(mean) > 0.25) return true
        return rms >= 0.02 && crossings.toDouble() / count >= 0.35
    }

    fun safe(samples: FloatArray): Boolean {
        if (samples.isEmpty()) return false
        var clipped = 0
        var crossings = 0
        var previous = 0f
        var sum = 0.0
        var energy = 0.0
        for (sample in samples) {
            if (!sample.isFinite() || abs(sample) > 1.2f) return false
            if (abs(sample) >= 0.999f) clipped++
            if ((sample < 0f) != (previous < 0f) && sample != 0f) crossings++
            if (sample != 0f) previous = sample
            sum += sample
            energy += sample.toDouble() * sample
        }
        return clipped.toLong() * 10 <= samples.size && !noiseLike(samples.size, crossings, sum, energy)
    }
}
