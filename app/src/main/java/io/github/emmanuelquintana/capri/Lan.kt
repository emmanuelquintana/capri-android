package io.github.emmanuelquintana.capri

import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket

/**
 * (1.18) Amigos en vivo por Wi-Fi: ONE small socket between two phones on the same network, only while the person asks for it.
 * It is not the phone-to-PC link: it can carry nothing but short text lines (at most 256 characters) that the page checks against a
 * short list of game messages (lan-core.js). No files, no commands. It only accepts a friend from a private address of the same
 * network, one at a time, and closes after 15 minutes. Needs no permission beyond the internet one the app already has.
 */
object Lan {
    const val PORT = 47640
    private const val MAX_LINE = 256
    private const val LIFE_MS = 15 * 60 * 1000L

    @Volatile private var server: ServerSocket? = null
    @Volatile private var sock: Socket? = null
    @Volatile private var out: OutputStreamWriter? = null
    @Volatile private var gen = 0
    @Volatile private var lineTo: (String) -> Unit = {}
    @Volatile private var eventTo: (String) -> Unit = {}

    /** A page that opens later (the games page) takes over the messages of the session already open. */
    fun attach(onLine: (String) -> Unit, onEvent: (String) -> Unit) { lineTo = onLine; eventTo = onEvent }
    val isOpen: Boolean get() = sock?.isConnected == true && sock?.isClosed == false

    /** The phone's address on the Wi-Fi (the friend types it), or "" when there is no private IPv4 one. */
    fun ip(): String = runCatching {
        NetworkInterface.getNetworkInterfaces().toList().filter { it.isUp && !it.isLoopback }
            .flatMap { it.inetAddresses.toList() }.filterIsInstance<Inet4Address>().firstOrNull { it.isSiteLocalAddress }?.hostAddress.orEmpty()
    }.getOrDefault("")

    /** Starts waiting for ONE friend. onLine gets every incoming line; onEvent gets "open" and "closed". */
    @Synchronized fun host(onLine: (String) -> Unit, onEvent: (String) -> Unit): Boolean {
        close()
        lineTo = onLine; eventTo = onEvent
        val me = ++gen
        val s = runCatching { ServerSocket(PORT) }.getOrNull() ?: return false
        server = s
        Thread {
            try {
                s.soTimeout = LIFE_MS.toInt()
                val c = s.accept()
                s.close()
                if (me != gen || !c.inetAddress.isSiteLocalAddress) { c.close(); eventTo("closed"); return@Thread }
                run(c, me)
            } catch (_: Exception) { if (me == gen) eventTo("closed") }
        }.start()
        return true
    }

    /** Joins a friend who is hosting; ip must be a private address. */
    @Synchronized fun join(ip: String, onLine: (String) -> Unit, onEvent: (String) -> Unit): Boolean {
        close()
        lineTo = onLine; eventTo = onEvent
        val me = ++gen
        val addr = runCatching { java.net.InetAddress.getByName(ip) }.getOrNull() ?: return false
        if (!addr.isSiteLocalAddress || ip.length > 15) return false
        Thread {
            try {
                val c = Socket()
                c.connect(InetSocketAddress(addr, PORT), 5000)
                run(c, me)
            } catch (_: Exception) { if (me == gen) eventTo("closed") }
        }.start()
        return true
    }

    private fun run(c: Socket, me: Int) {
        sock = c
        c.soTimeout = LIFE_MS.toInt()
        out = OutputStreamWriter(c.getOutputStream(), Charsets.UTF_8)
        eventTo("open")
        try {
            val r = BufferedReader(InputStreamReader(c.getInputStream(), Charsets.UTF_8))
            while (me == gen) {
                val sb = StringBuilder()
                while (true) { // a line longer than the limit closes the session
                    val ch = r.read()
                    if (ch < 0) return
                    if (ch == '\n'.code) break
                    if (sb.length >= MAX_LINE) return
                    sb.append(ch.toChar())
                }
                lineTo(sb.toString())
            }
        } catch (_: Exception) {
        } finally {
            runCatching { c.close() }
            if (me == gen) eventTo("closed")
        }
    }

    @Synchronized fun send(line: String): Boolean = runCatching {
        if (line.length > MAX_LINE || line.contains('\n')) return false
        val w = out ?: return false
        w.write(line + "\n"); w.flush(); true
    }.getOrDefault(false)

    @Synchronized fun close() {
        gen++
        runCatching { server?.close() }; runCatching { sock?.close() }
        server = null; sock = null; out = null
    }
}
