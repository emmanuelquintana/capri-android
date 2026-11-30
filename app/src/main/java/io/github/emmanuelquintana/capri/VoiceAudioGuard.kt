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

    fun safePcm16(pcm: ByteArray): Boolean {
        if (pcm.isEmpty() || pcm.size % 2 != 0) return false
        // Fish was asked for headerless PCM, so common container or error payloads are not audio.
        val headers = listOf("RIFF", "OggS", "ID3", "{\"")
        if (headers.any { magic -> pcm.size >= magic.length && magic.indices.all { pcm[it] == magic[it].code.toByte() } }) return false
        var clipped = 0
        for (i in pcm.indices step 2) {
            val sample = ((pcm[i].toInt() and 0xff) or (pcm[i + 1].toInt() shl 8)).toShort().toInt()
            if (abs(sample) >= 32735) clipped++
        }
        return clipped.toLong() * 10 <= pcm.size / 2
    }

    fun safe(samples: FloatArray): Boolean {
        if (samples.isEmpty()) return false
        var clipped = 0
        for (sample in samples) {
            if (!sample.isFinite() || abs(sample) > 1.2f) return false
            if (abs(sample) >= 0.999f) clipped++
        }
        return clipped.toLong() * 10 <= samples.size
    }
}
