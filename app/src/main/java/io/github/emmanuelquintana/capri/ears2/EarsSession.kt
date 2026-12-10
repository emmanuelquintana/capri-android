package io.github.emmanuelquintana.capri.ears2

import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * Gestiona las sesiones de reconocimiento. Cada [begin] abre una sesión nueva e invalida la anterior;
 * los resultados de una sesión que ya no es la actual se descartan.
 *
 * [recognize] lanza todos los motores en paralelo. Entrega el primer resultado útil (texto no vacío)
 * y, si el motor de mayor prioridad (el primero de la lista) llega útil dentro de 400 ms desde ese
 * primer resultado, prefiere su resultado. Si ningún motor da texto útil, entrega null.
 */
class SessionManager(private val engines: List<AsrEngine>) {

    /** Último id emitido por [begin]; 0 significa que todavía no hay sesión. */
    private val current = AtomicLong(0L)

    private val pool: ExecutorService = Executors.newCachedThreadPool { runnable ->
        Thread(runnable, "ears2-asr").apply { isDaemon = true }
    }

    /** Abre una sesión nueva, cancela la anterior y devuelve su id (monótono). */
    fun begin(): Long = current.incrementAndGet()

    /** Cancela la sesión actual: ningún id anterior vuelve a ser vigente. */
    fun cancel() {
        current.incrementAndGet()
    }

    /** Indica si [id] es la sesión vigente. */
    fun isCurrent(id: Long): Boolean = id > 0L && current.get() == id

    /**
     * Reconoce [pcm] con todos los motores en paralelo y entrega el resultado con [onResult], desde un
     * hilo del pool. Si la sesión [id] deja de ser la actual, no se llama a [onResult].
     * Nota: la entrega y el cambio de sesión no son atómicos; puede colarse un resultado justo al
     * cancelar, pero nunca uno de una sesión ya cancelada tiempo atrás.
     */
    fun recognize(id: Long, pcm: ShortArray, rate: Int, lang: String, onResult: (Long, AsrResult?) -> Unit) {
        if (!isCurrent(id)) return
        // copia: el llamador puede reutilizar su array mientras los motores todavía leen
        val audio = pcm.copyOf()
        pool.execute { coordinate(id, audio, rate, lang, onResult) }
    }

    private fun coordinate(id: Long, pcm: ShortArray, rate: Int, lang: String, onResult: (Long, AsrResult?) -> Unit) {
        val finished = LinkedBlockingQueue<Pair<Int, AsrResult?>>()
        engines.forEachIndexed { index, engine ->
            pool.execute { finished.put(index to runEngine(engine, id, pcm, rate, lang)) }
        }

        val usable = HashMap<Int, AsrResult>()
        var pending = engines.size
        var haveFirst = false
        var firstUsableAt = 0L

        while (pending > 0) {
            if (!isCurrent(id)) return
            val item: Pair<Int, AsrResult?>? = if (haveFirst) {
                val left = GRACE_NANOS - (System.nanoTime() - firstUsableAt)
                if (left <= 0L) break
                finished.poll(left, TimeUnit.NANOSECONDS)
            } else {
                finished.poll(POLL_MS, TimeUnit.MILLISECONDS)
            }
            if (item == null) continue
            pending--
            val (index, result) = item
            if (result != null) {
                usable[index] = result
                if (!haveFirst) {
                    haveFirst = true
                    firstUsableAt = System.nanoTime()
                }
            }
        }

        if (!isCurrent(id)) return
        // la prioridad es el orden de la lista: gana el índice más bajo entre los útiles
        val best = usable.keys.minOrNull()?.let { usable[it] }
        onResult(id, best)
    }

    /** Ejecuta un motor. Cualquier fallo cuenta como resultado no útil, nunca se propaga. */
    private fun runEngine(engine: AsrEngine, id: Long, pcm: ShortArray, rate: Int, lang: String): AsrResult? =
        try {
            if (!engine.isReady()) {
                null
            } else {
                val result = engine.transcribe(pcm, rate, lang) { !isCurrent(id) }
                if (result.usable) result else null
            }
        } catch (t: Throwable) {
            // Throwable y no Exception: si un motor lanza un Error, el coordinador igualmente
            // recibe su entrega y no se queda esperando para siempre
            null
        }

    private companion object {
        const val GRACE_NANOS = 400_000_000L
        const val POLL_MS = 50L
    }
}
