package io.github.emmanuelquintana.capri

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.Callable
import java.util.concurrent.Executors

/**
 * (1.17.0) «Capri, manda esto a mi compu»: your photos, links, texts and files go to your PC (and back) over your own Wi-Fi,
 * with no server in between. The protocol is the PC's link_proto.rs / link.rs, byte for byte:
 *  - the PC listens (47631–47635) only while a phone is paired or its pairing code (24 letters, 3 minutes, one use) is open;
 *  - you pair by typing that code in her chat; the PC then gives this phone a 32-byte key that only the two share;
 *  - every request is AES-256-GCM under that key, tied to its route and device, with a time and a one-use id;
 *  - nothing is accepted from a device you did not pair, and what arrives is never opened by itself: files go to
 *    Downloads/Capri (what could run keeps «.bloqueado»), a link opens only when you tap its notification.
 * The phone only asks (it never listens), so there is nothing here for another device on the Wi-Fi to knock on.
 */
object Link {
    private const val PREFS = "capri_link"
    private const val CHANNEL = "link"
    private val PORTS = intArrayOf(47631, 47632, 47633, 47634, 47635)
    private const val MAX_ITEM = 25 * 1024 * 1024
    private const val MAX_TEXT = 200_000
    
    class Failure(val code: String) : Exception(code)

    // ---------- what is kept ----------

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun paired(c: Context) = prefs(c).getString("key", null) != null

    private fun key(c: Context): ByteArray {
        val sealed = prefs(c).getString("key", null) ?: throw Failure("not-paired")
        val plain = Store(c).open(sealed)
        if (plain.length != 64) throw Failure("not-paired")
        return LinkCrypto.unhex(plain)
    }

    fun state(c: Context): JSONObject {
        val p = prefs(c)
        val on = paired(c)
        return JSONObject().put("on", on).put("devices", JSONArray().apply {
            if (on) put(JSONObject().put("id", p.getString("pcId", "")).put("name", p.getString("pcName", "")).put("at", p.getLong("at", 0L)))
        })
    }

    /** Pairing only makes the share-sheet entry «Enviar a mi compu» appear; unpairing hides it again. */
    private fun showShareEntry(c: Context, on: Boolean) {
        runCatching {
            c.packageManager.setComponentEnabledSetting(
                ComponentName(c, LinkShareActivity::class.java),
                if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP,
            )
        }
    }

    fun refreshShareEntry(c: Context) = showShareEntry(c, paired(c))

    // ---------- the wire (plain sockets: Android's cleartext rule never applies, and nothing here is plain anyway) ----------

    private fun http(host: String, port: Int, method: String, target: String, body: ByteArray = ByteArray(0), connectMs: Int = 1500, readMs: Int = 20000): Pair<Int, ByteArray> {
        Socket().use { s ->
            s.connect(InetSocketAddress(host, port), connectMs)
            s.soTimeout = readMs
            val head = "$method $target HTTP/1.1\r\nHost: $host\r\nContent-Type: application/octet-stream\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n"
            val out = s.getOutputStream()
            out.write(head.toByteArray())
            out.write(body)
            out.flush()
            val all = s.getInputStream().readBytes()
            val end = String(all, Charsets.ISO_8859_1).indexOf("\r\n\r\n")
            if (end < 0) throw Failure("bad-answer")
            val code = String(all, 0, end, Charsets.ISO_8859_1).lineSequence().first().split(' ').getOrNull(1)?.toIntOrNull() ?: throw Failure("bad-answer")
            return code to all.copyOfRange(end + 4, all.size)
        }
    }

    private fun hello(host: String, port: Int, id: String?, n: String): JSONObject? = try {
        val q = "n=$n" + if (id != null) "&id=$id" else ""
        val (code, body) = http(host, port, "GET", "/hello?$q", connectMs = 400, readMs = 1500)
        if (code == 200) JSONObject(String(body)).takeIf { it.optString("app") == "capri-link" } else null
    } catch (_: Exception) {
        null
    }

    /** The addresses worth trying on this Wi-Fi: its own /24 (the usual home network), nearest first. */
    private fun neighbours(c: Context): List<String> {
        val cm = c.getSystemService(ConnectivityManager::class.java) ?: return emptyList()
        val net = cm.activeNetwork ?: return emptyList()
        val caps = cm.getNetworkCapabilities(net) ?: return emptyList()
        if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && !caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) return emptyList()
        val mine = cm.getLinkProperties(net)?.linkAddresses?.map { it.address }?.filterIsInstance<Inet4Address>()?.firstOrNull() ?: return emptyList()
        val b = mine.address
        val own = b[3].toInt() and 255
        return (1..254).filter { it != own }.sortedBy { Math.abs(it - own) }.map { "${b[0].toInt() and 255}.${b[1].toInt() and 255}.${b[2].toInt() and 255}.$it" }
    }

    /** Looks for a Capri PC on this Wi-Fi that answers [accept]; (host, port) or null. */
    private fun scan(c: Context, accept: (String, Int, JSONObject) -> Boolean): Pair<String, Int>? {
        val pool = Executors.newFixedThreadPool(48)
        try {
            val tasks = neighbours(c).flatMap { host -> PORTS.map { port -> Callable<Pair<String, Int>?> {
                val n = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                val h = hello(host, port, null, n)
                if (h != null && accept(host, port, h)) host to port else null
            } } }
            for (f in pool.invokeAll(tasks)) f.get()?.let { return it }
            return null
        } finally {
            pool.shutdownNow()
        }
    }

    /** The paired PC: where it was last time if it still answers as ours, else a look around the Wi-Fi. */
    private fun locate(c: Context, scanToo: Boolean = true): Pair<String, Int> {
        val p = prefs(c)
        val k = key(c)
        val id = p.getString("id", "") ?: ""
        val mine = { host: String, port: Int ->
            val n = LinkCrypto.hex(LinkCrypto.randomBytes(8))
            hello(host, port, id, n)?.optString("tag") == LinkCrypto.helloTag(k, n)
        }
        val lastHost = p.getString("ip", null)
        if (lastHost != null) {
            val lastPort = p.getInt("port", PORTS[0])
            if (mine(lastHost, lastPort)) return lastHost to lastPort
        }
        if (!scanToo) throw Failure("not-found")
        val found = scan(c) { host, port, _ -> mine(host, port) } ?: throw Failure("not-found")
        p.edit().putString("ip", found.first).putInt("port", found.second).apply()
        return found
    }

    // ---------- pairing ----------

    /** [code]: the 24 letters the PC shows. Returns the PC's name. */
    fun pair(c: Context, code: String): String {
        val secret = LinkCrypto.secretFromCode(code) ?: throw Failure("bad-code")
        val pk = LinkCrypto.pairKey(secret)
        val me = LinkCrypto.hex(LinkCrypto.randomBytes(8))
        val found = scan(c) { _, _, h -> h.optBoolean("pair") } ?: throw Failure("not-found")
        val req = JSONObject().put("id", me).put("name", (Build.MODEL ?: "Celular").take(60))
        val (status, body) = try {
            http(found.first, found.second, "POST", "/pair", LinkCrypto.seal(pk, "pair-req", req.toString().toByteArray()))
        } catch (_: Exception) { throw Failure("not-found") }
        if (status == 401 || status == 403) throw Failure("bad-code")
        if (status == 409) throw Failure("full")
        if (status != 200) throw Failure("bad-answer")
        val res = LinkCrypto.open(pk, "pair-res", body)?.let { JSONObject(String(it)) } ?: throw Failure("bad-code")
        val linkKey = res.getString("key")
        if (linkKey.length != 64) throw Failure("bad-answer")
        prefs(c).edit().clear()
            .putString("key", Store(c).seal(linkKey)).putString("id", me)
            .putString("pcId", res.optString("pcId")).putString("pcName", res.optString("pcName", "PC").take(60))
            .putString("ip", found.first).putInt("port", found.second).putLong("at", System.currentTimeMillis()).apply()
        showShareEntry(c, true)
        return res.optString("pcName", "PC")
    }

    /** Tells the PC (when it can be reached) and forgets the key here: nothing of this pairing survives. */
    fun unpair(c: Context) {
        if (paired(c)) {
            runCatching {
                val id = prefs(c).getString("id", "") ?: ""
                val (host, port) = locate(c, scanToo = false)
                val m = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                http(host, port, "POST", "/bye?id=$id", LinkCrypto.seal(key(c), "bye|$id", JSONObject().put("t", System.currentTimeMillis()).put("m", m).toString().toByteArray()))
            }
        }
        prefs(c).edit().clear().apply()
        showShareEntry(c, false)
    }

    fun ping(c: Context): Boolean = paired(c) && runCatching { locate(c) }.isSuccess

    // ---------- phone → PC ----------

    /** Sends one thing and returns the PC's name. [kind]: "text", "link", "file" or "call" (1.17: an incoming call, the name in [name], blank when hidden; data is the name or "-"). */
    fun send(c: Context, kind: String, name: String, data: ByteArray): String {
        if (!paired(c)) throw Failure("not-paired")
        if (data.isEmpty()) throw Failure("empty")
        if (data.size > (if (kind == "file") MAX_ITEM else MAX_TEXT)) throw Failure(if (kind == "file") "too-big" else "too-long")
        val p = prefs(c)
        val k = key(c)
        val id = p.getString("id", "") ?: ""
        val m = LinkCrypto.hex(LinkCrypto.randomBytes(8))
        val header = JSONObject().put("m", m).put("t", System.currentTimeMillis()).put("k", kind).put("name", name).put("n", data.size)
        val wire = LinkCrypto.seal(k, "send|$id", LinkCrypto.frame(header, data))
        var lastError: Exception? = null
        // twice: the first try may be with an address that changed (locate looks around the Wi-Fi the second time)
        for (attempt in 0..1) {
            try {
                val (host, port) = locate(c, scanToo = attempt == 1)
                val (status, body) = http(host, port, "POST", "/send?id=$id", wire)
                if (status == 401) {
                    // the PC no longer knows this phone (it was removed there): nothing of the pairing is kept here either
                    prefs(c).edit().clear().apply(); showShareEntry(c, false)
                    throw Failure("not-paired")
                }
                if (status != 200) throw Failure("bad-answer")
                val res = LinkCrypto.open(k, "sent|$id|$m", body)?.let { JSONObject(String(it)) } ?: throw Failure("bad-answer")
                if (!res.optBoolean("ok")) throw Failure(when (res.optString("e")) { "big" -> "too-big"; "disk" -> "disk"; else -> "refused" })
                return p.getString("pcName", "PC") ?: "PC"
            } catch (e: Failure) {
                if (e.code != "not-found") throw e
                lastError = e
            } catch (e: Exception) {
                lastError = Failure("not-found")
            }
        }
        throw (lastError as? Failure) ?: Failure("not-found")
    }

    // ---------- PC → phone ----------

    private var backoff = 0
    private var nextAt = 0L

    /** Asks the PC if it has something for this phone (one at a time, until nothing is left). Returns how many arrived. */
    fun pull(c: Context, force: Boolean = false): Int {
        if (!paired(c)) return 0
        val now = System.currentTimeMillis()
        if (!force && now < nextAt) return 0
        val p = prefs(c)
        val k = key(c)
        val id = p.getString("id", "") ?: ""
        var got = 0
        val acks = JSONArray()
        try {
            val (host, port) = locate(c, scanToo = force)
            for (round in 0 until 20) {
                val m = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                val req = JSONObject().put("t", System.currentTimeMillis()).put("m", m).put("ack", acks)
                val (status, body) = http(host, port, "POST", "/pull?id=$id", LinkCrypto.seal(k, "pull|$id", req.toString().toByteArray()), readMs = 60000)
                if (status == 401) { prefs(c).edit().clear().apply(); showShareEntry(c, false); throw Failure("not-paired") }
                if (status != 200) throw Failure("bad-answer")
                val (h, data) = LinkCrypto.unframe(LinkCrypto.open(k, "item|$id|$m", body) ?: throw Failure("bad-answer")) ?: throw Failure("bad-answer")
                if (h.isNull("i")) break
                val item = h.getString("i")
                acks.put(item)
                val seen = p.getStringSet("seen", emptySet()).orEmpty()
                if (item !in seen) {
                    receive(c, h.optString("k", "text"), h.optString("name"), data)
                    p.edit().putStringSet("seen", (seen + item).toList().takeLast(200).toSet()).apply()
                    got++
                }
                if (!h.optBoolean("more")) {
                    // the last one still needs its acknowledgement, or the PC would send it again next time
                    val m2 = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                    val req2 = JSONObject().put("t", System.currentTimeMillis()).put("m", m2).put("ack", acks)
                    runCatching { http(host, port, "POST", "/pull?id=$id", LinkCrypto.seal(k, "pull|$id", req2.toString().toByteArray())) }
                    break
                }
            }
            backoff = 0
            nextAt = 0
        } catch (e: Exception) {
            backoff = (backoff * 2).coerceIn(45_000, 600_000).let { if (backoff == 0) 45_000 else it }
            nextAt = System.currentTimeMillis() + backoff
            if (e is Failure && e.code != "not-found") throw e
            if (force) throw Failure("not-found")
        }
        return got
    }

    /** Every 45 s or so while her service is up (CapriService): cheap when the PC is off (it backs off to 10 min). */
    fun poll(c: Context) {
        if (!paired(c) || !onWifi(c)) return
        Threads.make {
            runCatching { pull(c) }
        }.start()
    }

    private fun onWifi(c: Context): Boolean {
        val cm = c.getSystemService(ConnectivityManager::class.java) ?: return false
        val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
        return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
    }

    // ---------- what arrives ----------

    private fun receive(c: Context, kind: String, name: String, data: ByteArray) {
        // (1.17) "call" is the phone's call alert going to the PC (CapriNotifications.sendCallToPc): never from the PC, nothing to show here
        if (kind == "call") return
        val from = prefs(c).getString("pcName", "PC") ?: "PC"
        // (1.17) the lists book from your PC (lists.js): the page applies it quietly, so nothing is announced here
        if (kind != "file") {
            val full = String(data.copyOf(minOf(data.size, MAX_TEXT)))
            if (full.startsWith("capri-lists/1\n")) {
                CapriService.current?.overlay?.emit("link:received", JSONObject().put("from", from).put("k", "lists").put("text", full).toString())
                return
            }
        }
        val event = JSONObject().put("from", from)
        val nm = c.getSystemService(NotificationManager::class.java)
        nm?.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.link_channel), NotificationManager.IMPORTANCE_DEFAULT))
        val id = (System.currentTimeMillis() % 100000).toInt() + 5000
        val b = Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_notify).setColor(Hud.YELLOW).setAutoCancel(true)
        if (kind == "file") {
            if (data.size > MAX_ITEM) return
            val saved = saveFile(c, LinkCrypto.safeName(name), data)
            event.put("k", "file").put("name", saved)
            b.setContentTitle(c.getString(R.string.link_got_file, from)).setContentText(saved)
                .setContentIntent(PendingIntent.getActivity(c, id, Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        } else {
            val text = String(data.copyOf(minOf(data.size, MAX_TEXT)))
            val isLink = (text.startsWith("http://") || text.startsWith("https://")) && text.none { it.isWhitespace() } && text.length <= 4000
            event.put("k", if (isLink) "link" else "text").put("text", text.take(300))
            b.setContentTitle(c.getString(if (isLink) R.string.link_got_link else R.string.link_got_text, from)).setContentText(text.take(120))
                .setStyle(Notification.BigTextStyle().bigText(text.take(1000)))
            if (isLink) {
                // opens only when you tap it, and only as a web page
                b.setContentIntent(PendingIntent.getActivity(c, id, Intent(Intent.ACTION_VIEW, Uri.parse(text)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            } else {
                b.setContentIntent(PendingIntent.getBroadcast(c, id, Intent(c, LinkCopyReceiver::class.java).putExtra("text", text), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            }
        }
        runCatching { nm?.notify(id, b.build()) }
        CapriService.current?.overlay?.emit("link:received", event.toString())
    }

    /** Into Downloads/Capri (shared storage, no permission needed to add); the name it got, never run or opened. */
    private fun saveFile(c: Context, name: String, data: ByteArray): String {
        if (Build.VERSION.SDK_INT >= 29) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream")
                put(MediaStore.Downloads.RELATIVE_PATH, "Download/Capri")
            }
            val uri = c.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: throw Failure("disk")
            c.contentResolver.openOutputStream(uri)?.use { it.write(data) } ?: throw Failure("disk")
            return name
        }
        val dir = File(c.getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS) ?: c.filesDir, "Capri").apply { mkdirs() }
        var target = File(dir, name)
        var n = 2
        while (target.exists() && n < 1000) {
            target = File(dir, name.substringBeforeLast('.', name) + " ($n)" + (if (name.contains('.')) "." + name.substringAfterLast('.') else ""))
            n++
        }
        target.writeBytes(data)
        return target.name
    }

    fun toast(c: Context, text: String) = android.os.Handler(android.os.Looper.getMainLooper()).post { Toast.makeText(c, text, Toast.LENGTH_LONG).show() }
}

/** A tap on a received text copies it (the clipboard is written, never read). */
class LinkCopyReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val text = intent.getStringExtra("text") ?: return
        val cm = context.getSystemService(android.content.ClipboardManager::class.java) ?: return
        cm.setPrimaryClip(android.content.ClipData.newPlainText("Capri", text))
        Toast.makeText(context, R.string.link_copied, Toast.LENGTH_SHORT).show()
    }
}
