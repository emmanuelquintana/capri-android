package io.github.emmanuelquintana.capri.ears2

/**
 * Buffer circular de audio PCM de 16 bits mono. Solo guarda las últimas [capacitySamples] muestras:
 * las más antiguas se sobrescriben. Todas las operaciones están sincronizadas, porque se escribe desde
 * el hilo de captura y se lee desde los hilos de reconocimiento.
 *
 * Las muestras tienen una numeración absoluta que empieza en 0 (contador monótono de [totalWritten]);
 * su posición física dentro del array es `muestra % capacidad`.
 */
class CircularAudioBuffer(val capacitySamples: Int) {

    init {
        require(capacitySamples > 0) { "La capacidad debe ser positiva" }
    }

    private val samples = ShortArray(capacitySamples)
    private var written = 0L

    /**
     * Escribe las primeras [len] muestras de [data]. No bloquea ni lanza excepciones: [len] se
     * ajusta al intervalo [0, data.size]. Si llegan más muestras que la capacidad, solo sobreviven
     * las últimas.
     */
    @Synchronized
    fun write(data: ShortArray, len: Int) {
        val n = len.coerceIn(0, data.size)
        val cap = capacitySamples.toLong()
        val skip = if (n > capacitySamples) n - capacitySamples else 0
        for (i in skip until n) {
            samples[((written + i) % cap).toInt()] = data[i]
        }
        written += n
    }

    /** Número total de muestras escritas desde la creación. Solo crece. */
    @Synchronized
    fun totalWritten(): Long = written

    /**
     * Devuelve las muestras en el rango [fromSample, toSample) que todavía están en el buffer.
     * La parte ya sobrescrita se descarta y el rango se recorta a lo que haya; si no queda nada,
     * devuelve un array vacío.
     */
    @Synchronized
    fun readRange(fromSample: Long, toSample: Long): ShortArray {
        val oldest = maxOf(0L, written - capacitySamples)
        val start = maxOf(fromSample, oldest)
        val end = minOf(toSample, written)
        if (end <= start) return ShortArray(0)
        val cap = capacitySamples.toLong()
        return ShortArray((end - start).toInt()) { i -> samples[((start + i) % cap).toInt()] }
    }

    /** Never include a previous turn or audio queued after the frame that ended this one. */
    @Synchronized
    fun utterance(previousEnd: Long, end: Long, framesAgo: Int, frameSamples: Int): ShortArray {
        val from = maxOf(previousEnd, end - (framesAgo + 1L) * frameSamples)
        if (from < written - capacitySamples || end > written) return ShortArray(0)
        return readRange(from, end)
    }

    /**
     * Devuelve los últimos [ms] milisegundos de audio a la frecuencia [rate] (por defecto 16 kHz).
     * Si hay menos audio retenido, devuelve solo lo que existe.
     */
    @Synchronized
    fun lastMillis(ms: Int, rate: Int = 16000): ShortArray {
        if (ms <= 0 || rate <= 0) return ShortArray(0)
        val wanted = ms.toLong() * rate / 1000
        val end = written
        return readRange(end - wanted, end)
    }
}
