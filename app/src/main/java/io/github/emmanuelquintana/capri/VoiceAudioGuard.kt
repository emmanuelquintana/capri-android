package io.github.emmanuelquintana.capri

import kotlin.math.abs

/** Reject corrupt or severely clipped generated PCM; this does not classify what the voice says. */
internal object VoiceAudioGuard {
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
