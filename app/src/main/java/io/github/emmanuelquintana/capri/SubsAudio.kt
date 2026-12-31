package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * (1.18, «Subtítulos») The sound of a video you picked, cut into 60-second pieces of 16 kHz mono WAV in cacheDir/subs, one file
 * per piece (p0.wav, p1.wav…), up to 15 minutes. Her page (subtitles.js) asks for them one by one and sends only the sound to her
 * ear; the video itself is never copied and never leaves the phone. The pieces are deleted when she is done (clear) or after a day.
 */
object SubsAudio {
    const val CHUNK_SECONDS = 60
    const val MAX_SECONDS = 15 * 60
    private const val TARGET = 16_000
    private const val DAY_MS = 24L * 60 * 60 * 1000

    fun dir(c: Context) = File(c.cacheDir, "subs").apply { mkdirs() }

    fun clear(c: Context) {
        dir(c).listFiles()?.forEach { it.delete() }
    }

    /** One piece as base64 (null when there is no such piece). */
    fun chunk(c: Context, i: Int): String? {
        if (i < 0 || i >= MAX_SECONDS / CHUNK_SECONDS) return null
        val f = File(dir(c), "p$i.wav")
        return if (f.isFile) Base64.encodeToString(f.readBytes(), Base64.NO_WRAP) else null
    }

    private fun nameOf(c: Context, uri: Uri): String =
        runCatching {
            c.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
        }.getOrNull().orEmpty().take(120)

    /** Cuts the sound of [uri] into pieces. Returns { name, chunks, seconds } or { error } when Android can't read its sound. */
    fun decode(c: Context, uri: Uri): JSONObject {
        val dir = dir(c)
        val old = System.currentTimeMillis() - DAY_MS
        dir.listFiles()?.forEach { it.delete() }
        val name = nameOf(c, uri)
        val extractor = MediaExtractor()
        var codec: MediaCodec? = null
        try {
            extractor.setDataSource(c, uri, null)
            val track = (0 until extractor.trackCount).firstOrNull {
                extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: return JSONObject().put("error", "no audio").put("name", name)
            extractor.selectTrack(track)
            val format = extractor.getTrackFormat(track)
            val mime = format.getString(MediaFormat.KEY_MIME) ?: return JSONObject().put("error", "no audio").put("name", name)
            val micros = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L
            codec = MediaCodec.createDecoderByType(mime)
            codec.configure(format, null, null, 0)
            codec.start()
            var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT).coerceAtLeast(1)
            var mono = ShortArray(rate * CHUNK_SECONDS)
            var count = 0
            var pieces = 0
            var decoded = 0L // mono samples taken from the decoder, at its own rate
            val limit = { rate.toLong() * MAX_SECONDS }
            val info = MediaCodec.BufferInfo()
            var inputDone = false
            var outputDone = false
            val end = System.currentTimeMillis() + 180_000

            fun flush() {
                if (count >= rate) { // less than one second is not worth a piece
                    writeWav(File(dir, "p$pieces.wav"), mono, count, rate)
                    pieces++
                }
                count = 0
            }

            while (!outputDone && decoded < limit() && System.currentTimeMillis() < end) {
                if (!inputDone) {
                    val i = codec.dequeueInputBuffer(10_000)
                    if (i >= 0) {
                        val buf = codec.getInputBuffer(i)!!
                        val n = extractor.readSampleData(buf, 0)
                        if (n < 0) { codec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inputDone = true }
                        else { codec.queueInputBuffer(i, 0, n, extractor.sampleTime, 0); extractor.advance() }
                    }
                }
                val o = codec.dequeueOutputBuffer(info, 10_000)
                if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    val f = codec.outputFormat
                    if (f.containsKey(MediaFormat.KEY_SAMPLE_RATE) && f.getInteger(MediaFormat.KEY_SAMPLE_RATE) != rate) {
                        flush() // a piece never mixes two sample rates
                        rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        mono = ShortArray(rate * CHUNK_SECONDS)
                    }
                    if (f.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT).coerceAtLeast(1)
                } else if (o >= 0) {
                    val raw = codec.getOutputBuffer(o)!!
                    (raw as java.nio.Buffer).position(info.offset)
                    val out = raw.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                    val frames = info.size / 2 / channels
                    var f = 0
                    while (f < frames && decoded < limit()) {
                        var sum = 0
                        for (ch in 0 until channels) sum += out.get(f * channels + ch).toInt()
                        mono[count++] = (sum / channels).toShort()
                        decoded++
                        f++
                        if (count >= mono.size) flush()
                    }
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
                    codec.releaseOutputBuffer(o, false)
                }
            }
            flush()
            if (pieces == 0) return JSONObject().put("error", "empty").put("name", name)
            val seconds = if (micros > 0) (micros / 1_000_000L).toInt() else pieces * CHUNK_SECONDS
            return JSONObject().put("name", name).put("chunks", pieces).put("seconds", seconds)
        } finally {
            runCatching { codec?.stop() }
            runCatching { codec?.release() }
            runCatching { extractor.release() }
            dir.listFiles()?.forEach { if (it.lastModified() < old) it.delete() }
        }
    }

    /** [count] mono samples at [rate] Hz as a 16 kHz mono 16-bit WAV file: each new sample is the average of the old ones it covers. */
    private fun writeWav(file: File, mono: ShortArray, count: Int, rate: Int) {
        val n = (count.toLong() * TARGET / rate).toInt()
        val pcm = ByteBuffer.allocate(44 + n * 2).order(ByteOrder.LITTLE_ENDIAN)
        pcm.put("RIFF".toByteArray()).putInt(36 + n * 2).put("WAVE".toByteArray())
            .put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(1).putInt(TARGET).putInt(TARGET * 2).putShort(2).putShort(16)
            .put("data".toByteArray()).putInt(n * 2)
        for (k in 0 until n) {
            val from = (k.toLong() * rate / TARGET).toInt()
            val to = ((k + 1).toLong() * rate / TARGET).toInt().coerceIn(from + 1, count)
            var sum = 0L
            for (m in from until to) sum += mono[m]
            pcm.putShort((sum / (to - from)).toShort())
        }
        file.writeBytes(pcm.array())
    }
}
