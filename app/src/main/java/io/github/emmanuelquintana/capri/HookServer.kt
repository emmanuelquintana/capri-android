package io.github.emmanuelquintana.capri

import android.content.Context
import android.os.SystemClock
import java.security.MessageDigest
import java.util.UUID
import android.util.Log
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors

/**
 * bridge.js, on Android: Claude Code's hooks POST their event to /event on 127.0.0.1:47823, and it
 * goes to her renderer. Only loopback clients with the paired Termux token can send events.
 * A one-time code from Capri's interface opens the installer and provisions that token.
 */
class HookServer(
    context: Context,
    private val onEvent: (String) -> Unit,
) {
    private val context = context.applicationContext
    private val assets = context.assets
    private val token = eventToken(context)

    private var server: ServerSocket? = null
    private val pool = Executors.newCachedThreadPool(Threads.factory)

    fun start() {
        if (server != null) return
        pool.execute {
            try {
                val s = ServerSocket()
                s.reuseAddress = true
                s.bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), PORT))
                server = s
                Log.i(TAG, "listening on 127.0.0.1:$PORT")
                while (!s.isClosed) {
                    val client = try { s.accept() } catch (_: Exception) { break }
                    pool.execute { handle(client) }
                }
            } catch (e: Exception) {
                Log.e(TAG, "port $PORT unavailable, Claude events will not reach her: ${e.message}")
            }
        }
    }

    fun stop() {
        try { server?.close() } catch (_: Exception) {}
        server = null
        pool.shutdownNow()
    }

    private fun handle(socket: Socket) {
        socket.use { sock ->
            sock.soTimeout = 5000
            val input = BufferedInputStream(sock.getInputStream())
            val out = sock.getOutputStream()
            try {
                val requestLine = readLine(input) ?: return
                val parts = requestLine.split(" ")
                if (parts.size < 2) return
                val method = parts[0]
                val path = parts[1].substringBefore('?')
                val headers = HashMap<String, String>()
                var headerCount = 0
                while (true) {
                    val line = readLine(input) ?: return
                    if (line.isEmpty()) break
                    if (++headerCount > 32) return json(out, 400, """{"ok":false}""")
                    val i = line.indexOf(':')
                    if (i > 0) headers[line.substring(0, i).trim().lowercase()] = line.substring(i + 1).trim()
                }
                // browsers always send an Origin on cross-site requests; hooks never do
                if (headers.containsKey("origin")) return json(out, 403, """{"ok":false}""")

                when {
                    method == "GET" && path == "/health" -> json(out, 200, """{"ok":true}""")
                    method == "POST" && path == "/event" -> {
                        if (!matches(headers["authorization"], token)) return json(out, 403, """{"ok":false}""")
                        val length = headers["content-length"]?.toIntOrNull()
                        if (length == null || length !in 1..MAX_BODY) return json(out, 400, """{"ok":false,"error":"invalid payload length"}""")
                        val body = readBytes(input, length)
                        if (body.size != length) return json(out, 400, """{"ok":false}""")
                        val evt = try { JSONObject(String(body, Charsets.UTF_8)) } catch (_: Exception) {
                            return json(out, 400, """{"ok":false,"error":"invalid json"}""")
                        }
                        if (evt.opt("hook_event_name") !is String) return json(out, 400, """{"ok":false,"error":"missing hook_event_name"}""")
                        onEvent(evt.toString())
                        json(out, 200, """{"ok":true}""")
                    }
                    method == "GET" && path == "/install.sh" -> {
                        if (!consumePairing(headers["authorization"])) return json(out, 403, """{"ok":false}""")
                        send(out, 200, "text/x-shellscript", installer(context, token).toByteArray())
                    }
                    method == "GET" && path.removePrefix("/") in FILES -> {
                        val bytes = try { assets.open("capri$path").use { it.readBytes() } } catch (_: Exception) { null }
                        if (bytes == null) json(out, 404, """{"ok":false}""") else send(out, 200, "text/javascript", bytes)
                    }
                    else -> json(out, 404, """{"ok":false}""")
                }
            } catch (e: Exception) {
                Log.w(TAG, "request failed: ${e.message}")
            }
        }
    }

    private fun json(out: OutputStream, status: Int, body: String) = send(out, status, "application/json", body.toByteArray())

    private fun send(out: OutputStream, status: Int, type: String, body: ByteArray) {
        val reason = when (status) { 200 -> "OK"; 400 -> "Bad Request"; 403 -> "Forbidden"; else -> "Not Found" }
        out.write("HTTP/1.1 $status $reason\r\ncontent-type: $type\r\ncontent-length: ${body.size}\r\nconnection: close\r\n\r\n".toByteArray())
        out.write(body)
        out.flush()
    }

    private fun readLine(input: InputStream): String? {
        val buf = ByteArrayOutputStream()
        while (true) {
            val b = input.read()
            if (b < 0) return if (buf.size() == 0) null else buf.toString("UTF-8")
            if (b == '\n'.code) return buf.toString("UTF-8").trimEnd('\r')
            buf.write(b)
            if (buf.size() > 16 * 1024) return null
        }
    }

    private fun readBytes(input: InputStream, n: Int): ByteArray {
        val out = ByteArray(n)
        var at = 0
        while (at < n) {
            val r = input.read(out, at, n - at)
            if (r < 0) break
            at += r
        }
        return out.copyOf(at)
    }

    companion object {
        const val PORT = 47823
        private const val TAG = "capri"
        private const val MAX_BODY = 512 * 1024
        private val FILES = listOf(
            "hooks/capri-hook.js", "hooks/capri-codex-hook.js", "hooks/capri-agy-hook.js",
            "scripts/install-hooks.js", "scripts/install-codex-hooks.js", "scripts/install-hooks-agy.js",
        )

        private var pairing: Pair<String, Long>? = null

        private fun randomToken() = UUID.randomUUID().toString()

        @Synchronized
        private fun eventToken(context: Context): String {
            val prefs = context.getSharedPreferences("hooks", Context.MODE_PRIVATE)
            return prefs.getString("token", null) ?: randomToken().also {
                check(prefs.edit().putString("token", it).commit()) { "could not save hook token" }
            }
        }

        private fun matches(header: String?, token: String): Boolean =
            header != null && MessageDigest.isEqual("Bearer $token".toByteArray(), header.toByteArray())

        @Synchronized
        private fun consumePairing(header: String?): Boolean {
            val (code, expires) = pairing ?: return false
            if (SystemClock.elapsedRealtime() >= expires || !matches(header, code)) return false
            pairing = null
            return true
        }

        private fun hash(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256")
            .digest(bytes).joinToString("") { "%02x".format(it) }

        private fun installer(context: Context, token: String): String {
            val checks = FILES.joinToString("\n") { file ->
                val digest = context.assets.open("capri/$file").use { hash(it.readBytes()) }
                "$digest  $file"
            }
            return INSTALL_SH.replace("@TOKEN@", token).replace("@CHECKS@", checks)
        }

        @Synchronized
        fun installCommand(context: Context, assistant: String, uninstall: Boolean): String {
            val code = randomToken()
            pairing = code to (SystemClock.elapsedRealtime() + 5 * 60_000)
            val kind = when (assistant) { "codex" -> " codex"; "agy" -> " agy"; else -> "" }
            val args = kind + if (uninstall) " --uninstall" else ""
            val digest = hash(installer(context, eventToken(context)).toByteArray())
            return """(umask 077; f=${'$'}(mktemp) && trap 'rm -f "${'$'}f"' EXIT && curl -fsS --noproxy '*' -H 'Authorization: Bearer $code' http://127.0.0.1:$PORT/install.sh -o "${'$'}f" && printf '%s  %s\n' '$digest' "${'$'}f" | sha256sum -c --status && sh "${'$'}f"$args)"""
        }

        private val INSTALL_SH = """
            |#!/bin/sh
            |# Capri for Android: plugs her hooks into Claude Code (or Codex, or Antigravity) in Termux.
            |set -e
            |if ! command -v node >/dev/null 2>&1; then
            |  echo "Capri: installing Node.js (her hooks need it)..."
            |  pkg install -y nodejs
            |fi
            |D="${'$'}HOME/.capri"
            |umask 077
            |mkdir -p "${'$'}D/hooks" "${'$'}D/scripts"
            |T=${'$'}(mktemp -d "${'$'}D/.pair.XXXXXX")
            |trap 'rm -rf "${'$'}T"' EXIT
            |mkdir -p "${'$'}T/hooks" "${'$'}T/scripts"
            |cat > "${'$'}T/checks" <<'CAPRI_SHA256'
            |@CHECKS@
            |CAPRI_SHA256
            |while read -r digest f; do
            |  curl -fsS --noproxy "*" "http://127.0.0.1:$PORT/${'$'}f" -o "${'$'}T/${'$'}f"
            |done < "${'$'}T/checks"
            |(cd "${'$'}T" && sha256sum -c --status checks)
            |mv -f "${'$'}T/hooks/"*.js "${'$'}D/hooks/"
            |mv -f "${'$'}T/scripts/"*.js "${'$'}D/scripts/"
            |printf '%s\n' '@TOKEN@' > "${'$'}T/token"
            |mv -f "${'$'}T/token" "${'$'}D/.hook-token"
            |S=install-hooks.js
            |case "${'$'}1" in
            |  codex) S=install-codex-hooks.js; shift ;;
            |  agy) S=install-hooks-agy.js; shift ;;
            |esac
            |node "${'$'}D/scripts/${'$'}S" "${'$'}@"
            |echo "Capri: done. Close Claude Code completely and open it again."
            |""".trimMargin()
    }
}
