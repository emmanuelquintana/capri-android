package io.github.emmanuelquintana.capri.ears2

import android.content.Context
import io.github.emmanuelquintana.capri.Diag
import io.github.emmanuelquintana.capri.VoiceId
import io.github.emmanuelquintana.capri.WakeWord
import org.json.JSONArray
import org.json.JSONObject

/**
 * (1.14.x) La huella de voz de una petición para el oído v2 ("solo mi voz", VoiceId.kt). Usa el mismo modelo de
 * hablantes de Vosk que el oído v1 (WakeWord.kt), así que la huella sale igual que allí y VoiceId.accept la compara
 * con la tuya. Los modelos se cargan una vez y se cierran con [release], que el cerebro del oído llama al acabar.
 */
class Voiceprint(private val context: Context) {
    private var model: org.vosk.Model? = null
    private var speakers: org.vosk.SpeakerModel? = null
    private var released = false

    /** Están los dos paquetes: el español (para el reconocedor) y la huella de voz. */
    fun isReady(): Boolean =
        WakeWord.Models.installed(context, "es") && WakeWord.Models.installed(context, VoiceId.MODEL)

    /**
     * La huella de [pcm] (muestras de 16 bits a [rate] Hz), o null si no hay o es demasiado corta (menos de 32 números).
     * Nunca lanza: cualquier fallo se anota en Diag y devuelve null.
     */
    @Synchronized
    fun of(pcm: ShortArray, rate: Int): JSONArray? {
        if (released || pcm.isEmpty() || rate <= 0) return null
        var rec: org.vosk.Recognizer? = null
        return try {
            val m = model ?: org.vosk.Model(WakeWord.Models.dir(context, "es").absolutePath).also { model = it }
            val s = speakers ?: org.vosk.SpeakerModel(WakeWord.Models.dir(context, VoiceId.MODEL).absolutePath).also { speakers = it }
            val r = org.vosk.Recognizer(m, rate.toFloat()).also { rec = it }
            r.setSpeakerModel(s)
            val chunk = ShortArray(CHUNK)
            var pos = 0
            while (pos < pcm.size) {
                val n = minOf(CHUNK, pcm.size - pos)
                System.arraycopy(pcm, pos, chunk, 0, n)
                r.acceptWaveForm(chunk, n)
                pos += n
            }
            JSONObject(r.finalResult).optJSONArray("spk")?.takeIf { it.length() >= 32 }
        } catch (e: Throwable) {
            Diag.add("W", "ears2: voiceprint failed")
            null
        } finally {
            runCatching { rec?.close() }
        }
    }

    /** Cierra los modelos. Después de esto [of] devuelve null. */
    @Synchronized
    fun release() {
        released = true
        runCatching { speakers?.close() }
        runCatching { model?.close() }
        speakers = null
        model = null
    }

    private companion object {
        const val CHUNK = 4000
    }
}
