package io.github.emmanuelquintana.capri.ears2

import android.content.Context
import android.net.ConnectivityManager
import android.os.Handler
import android.os.Looper
import io.github.emmanuelquintana.capri.Diag
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Paquetes de modelos neuronales para el oído v2 (VAD, palabra clave en español y ASR Parakeet).
 * Cada archivo se baja a "<dir>/<savedAs>.part", se verifica (tamaño y SHA-256) y solo entonces
 * se renombra. ".ok" se escribe al final, cuando todos los archivos están verificados.
 */
object ModelPacks {

    enum class Id { SILERO, KWS_ES, KWS_EN, PARAKEET, WHISPER }

    class Item(val savedAs: String, val url: String, val sha256: String, val bytes: Long)

    // Bases y revisiones fijadas: no cambiar sin cambiar también los hashes.
    private const val WHISPER_BASE = "https://huggingface.co/csukuangfj/sherpa-onnx-whisper-base/resolve/bb53ee204431c90d314c1cc08d28d23e5b7927cc/"
    private const val SILERO_BASE = "https://huggingface.co/onnx-community/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/"
    private const val KWS_BASE = "https://huggingface.co/jguerrisi/sherpa-onnx-kws-zipformer-es-3M-2026-08-08/resolve/b55eae785857eba4af1e24b200104354be23a975/"
    private const val KWS_EN_BASE = "https://huggingface.co/mobilebytesensei/sherpa-onnx-kws-zipformer-gigaspeech-3.3M/resolve/e8ca74a794ce66e38a100e7c60c0214189ff4100/"
    private const val PARAKEET_BASE = "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/ed5d745623472f97cfc2e6c2916ee248798fc5a8/"

    private val PACKS: Map<Id, List<Item>> = mapOf(
        Id.SILERO to listOf(
            Item("silero_vad.onnx", SILERO_BASE + "onnx/model.onnx",
                "a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808", 2243022L),
        ),
        Id.KWS_ES to listOf(
            Item("encoder.int8.onnx", KWS_BASE + "encoder-epoch-20-avg-2-chunk-16-left-64.int8.onnx",
                "9be6dc2de54bd741abd53b45c0563ad27b8facfc375b6f5ff016a8528ee28595", 4609401L),
            Item("decoder.int8.onnx", KWS_BASE + "decoder-epoch-20-avg-2-chunk-16-left-64.int8.onnx",
                "aa27b702297feeb211d961d1e020955715a8f7a6aa6c0ce572cfd14094b5c3ad", 271266L),
            Item("joiner.int8.onnx", KWS_BASE + "joiner-epoch-20-avg-2-chunk-16-left-64.int8.onnx",
                "fe70980bbc5a9e7b40a24b1e3f8fee5400683b88fcd9eec09e69d5be28ac6777", 163417L),
            Item("tokens.txt", KWS_BASE + "tokens.txt",
                "556298e4c8e3173076a285f9b9191e2aceb8d476aed02dcb87f25f9db2ac1142", 5018L),
        ),
        Id.KWS_EN to listOf(
            Item("encoder.int8.onnx", KWS_EN_BASE + "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                "1e721676515bcd42a186979733981213c66c80db680e1cc582dfedf3be76e678", 4807159L),
            Item("decoder.int8.onnx", KWS_EN_BASE + "decoder-epoch-12-avg-2-chunk-16-left-64.onnx",
                "f61ebd3eed3773a44d088d53dfae92dbb6aec4839f4dcaee2d402414741663a3", 1063189L),
            Item("joiner.int8.onnx", KWS_EN_BASE + "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                "eae9da0c7e1e6c6a3f4cc42d167899c388f6c6701b94cb96320e4f55df79624c", 163380L),
            Item("tokens.txt", KWS_EN_BASE + "tokens.txt",
                "fd2ded4050a55d2b1578870ba8697d02371980217806b7558bd0a5cc60f3ba53", 5006L),
        ),
        Id.WHISPER to listOf(
            Item("encoder.int8.onnx", WHISPER_BASE + "base-encoder.int8.onnx",
                "0b8fb1304b6109976038efff5ace81720e00386f3ff6b54ee8c75291ca0a1e11", 29120534L),
            Item("decoder.int8.onnx", WHISPER_BASE + "base-decoder.int8.onnx",
                "9759d217388a01b3a4c7c15533201067b48ae819c4daafc8624e64b9409dc02d", 130672026L),
            Item("tokens.txt", WHISPER_BASE + "base-tokens.txt",
                "b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126", 816730L),
        ),
        Id.PARAKEET to listOf(
            Item("encoder.int8.onnx", PARAKEET_BASE + "encoder.int8.onnx",
                "1afbe69c1ffdabee94755f42e4daf1d93549131a3da11356bda84fcef0f2c479", 652282294L),
            Item("decoder.int8.onnx", PARAKEET_BASE + "decoder.int8.onnx",
                "0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5", 11845274L),
            Item("joiner.int8.onnx", PARAKEET_BASE + "joiner.int8.onnx",
                "cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98", 6355277L),
            Item("tokens.txt", PARAKEET_BASE + "tokens.txt",
                "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d", 93939L),
        ),
    )

    fun items(id: Id): List<Item> = PACKS.getValue(id)

    fun dir(context: Context, id: Id): File = File(context.filesDir, "ears2/${id.name.lowercase()}")

    /** Hash de la lista de hashes de los archivos del paquete: lo que guarda ".ok" para dar por bueno el paquete. */
    private val packHashes = java.util.concurrent.ConcurrentHashMap<Id, String>() // (1.18.1) it is constant: not rebuilt on every check (memory churn)
    private fun packHash(id: Id): String = packHashes.getOrPut(id) { computePackHash(id) }

    private fun computePackHash(id: Id): String =
        hexOf(MessageDigest.getInstance("SHA-256").digest(items(id).joinToString("\n") { it.sha256 }.toByteArray()))

    fun installed(context: Context, id: Id): Boolean {
        val d = dir(context, id)
        if (items(id).any { val f = File(d, it.savedAs); !f.isFile || f.length() != it.bytes }) return false
        val ok = runCatching { File(d, ".ok").readText() }.getOrNull() ?: return false
        return ok.lineSequence().firstOrNull()?.trim() == packHash(id)
    }

    fun path(context: Context, id: Id, savedAs: String): String = File(dir(context, id), savedAs).absolutePath

    /** Borra el paquete del teléfono (lo que se bajó; la app no lo trae de serie). */
    fun delete(context: Context, id: Id) {
        dir(context, id).deleteRecursively()
    }

    /** Bytes que ocupan en total los paquetes [ids] una vez bajados. */
    fun totalBytes(ids: List<Id>): Long = ids.sumOf { id -> items(id).sumOf { it.bytes } }

    /** Hay sitio en el almacenamiento interno para el paquete completo, con 30 % de margen. */
    fun freeBytesOk(context: Context, id: Id): Boolean {
        val total = items(id).sumOf { it.bytes }
        return context.filesDir.usableSpace >= total * 13 / 10
    }

    @Volatile var busy: String = ""      // el paquete que se descarga ("" si ninguno)
        private set
    @Volatile var progress: Int = -1     // su porcentaje total (bytes), -1 si no hay descarga
        private set
    @Volatile var lastError: String = ""
        private set

    /**
     * Baja el paquete si no está. Por defecto solo en Wi-Fi (o red no medida); con [anyNetwork] en cualquier red.
     * [done] recibe null si quedó bien, o el motivo: "busy", "metered", "space", "HTTP 404", "sha", ...
     */
    @Synchronized
    fun fetch(context: Context, id: Id, anyNetwork: Boolean = false, done: (String?) -> Unit = {}) {
        val app = context.applicationContext
        if (installed(app, id)) return done(null)
        if (busy.isNotEmpty()) return done("busy")
        val cm = app.getSystemService(ConnectivityManager::class.java)
        if (!anyNetwork && (cm == null || cm.isActiveNetworkMetered)) return done("metered")
        if (!freeBytesOk(app, id)) return done("space")
        busy = id.name
        progress = 0
        Thread({
            val why = runCatching { download(app, id) }.exceptionOrNull()?.let { it.message ?: it.javaClass.simpleName }
            if (why == null) {
                Diag.add("I", "ears2: model pack ${id.name} ready")
            } else {
                Diag.add("W", "ears2: model pack ${id.name} not downloaded: $why")
            }
            lastError = why ?: ""
            busy = ""
            progress = -1
            Handler(Looper.getMainLooper()).post { done(why) }
        }, "capri-ears2-model").start()
    }

    private fun download(app: Context, id: Id) {
        val d = dir(app, id)
        d.mkdirs()
        File(d, ".ok").delete() // hasta verificar todo, el paquete no cuenta como instalado
        val total = items(id).sumOf { it.bytes }
        var done = 0L // bytes de los archivos ya listos
        try {
            for (item in items(id)) {
                val final = File(d, item.savedAs)
                val part = File(d, item.savedAs + ".part")
                if (final.isFile && final.length() == item.bytes && sha256Hex(final) == item.sha256) {
                    done += item.bytes // ya estaba bien de una descarga anterior
                    progress = (done * 100 / total).toInt().coerceIn(0, 99)
                    continue
                }
                part.delete()
                try {
                    fetchItem(item, part) { read -> progress = ((done + read) * 100 / total).toInt().coerceIn(0, 99) }
                    check(part.length() == item.bytes) { "size" }
                    check(sha256Hex(part) == item.sha256) { "sha" }
                    final.delete()
                    check(part.renameTo(final)) { "rename" }
                } finally {
                    part.delete() // nunca queda un archivo a medias o corrupto
                }
                done += item.bytes
            }
            File(d, ".ok").writeText(packHash(id) + "\n")
        } catch (e: Throwable) {
            items(id).forEach { File(d, it.savedAs + ".part").delete() }
            throw e
        }
    }

    private fun fetchItem(item: Item, part: File, onRead: (Long) -> Unit) {
        val conn = (URL(item.url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 30_000
            instanceFollowRedirects = true
        }
        try {
            check(conn.responseCode == 200) { "HTTP ${conn.responseCode}" }
            conn.inputStream.use { input ->
                part.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    var read = 0L
                    while (true) {
                        val count = input.read(buf)
                        if (count < 0) break
                        read += count
                        check(read <= item.bytes) { "size" }
                        out.write(buf, 0, count)
                        onRead(read)
                    }
                }
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun hexOf(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }
}

/** SHA-256 de un archivo en hexadecimal minúsculas, leído por bloques de 64 KB. */
internal fun sha256Hex(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            digest.update(buffer, 0, count)
        }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
}
