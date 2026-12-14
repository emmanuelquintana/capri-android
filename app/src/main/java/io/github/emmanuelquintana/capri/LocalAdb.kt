package io.github.emmanuelquintana.capri

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.util.Base64
import io.github.muntashirakon.adb.AbsAdbConnectionManager
import io.github.muntashirakon.adb.android.AdbMdns
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.math.BigInteger
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.PrivateKey
import java.security.Signature
import java.security.cert.Certificate
import java.security.cert.CertificateFactory
import java.security.spec.PKCS8EncodedKeySpec
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * (1.16) Gives Capri the one permission BankGuard needs (WRITE_SECURE_SETTINGS) with no computer and no other app:
 * she talks to the phone's own "Wireless debugging" herself, the way `adb` does from a computer.
 * You turn on Wireless debugging, tap "Pair device with pairing code", type the 6 numbers in Capri's notification,
 * and she pairs, connects and runs `pm grant` once. Needs Android 11+ and Wi-Fi. Nothing stays running after.
 */
object LocalAdb {
    private const val CHANNEL = "bank_pair"
    private const val NOTE = 7716
    const val KEY_CODE = "code"
    const val ACTION = "io.github.emmanuelquintana.capri.BANK_PAIR"
    private const val PREF = "bankAdb"
    @Volatile private var busy = false

    fun supported() = Build.VERSION.SDK_INT >= 30

    /** What the tap on «Conceder» does. Returns what to tell her: "old", "dev" or "pair". */
    fun start(a: android.app.Activity): String {
        if (!supported()) return "old"
        val devOn = Settings.Global.getInt(a.contentResolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1
        if (!devOn) {
            Vendor.open(a, Intent(Settings.ACTION_DEVICE_INFO_SETTINGS), Intent(Settings.ACTION_SETTINGS))
            return "dev"
        }
        ask(a, a.getString(R.string.bank_pair_hint), true)
        Vendor.open(a, Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS), Intent(Settings.ACTION_SETTINGS))
        return "pair"
    }

    // ---------- the notification with the box to type the code ----------

    private fun nm(c: Context): NotificationManager {
        val m = c.getSystemService(NotificationManager::class.java)
        m.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.bank_pair_channel), NotificationManager.IMPORTANCE_HIGH))
        return m
    }

    private fun ask(c: Context, text: String, box: Boolean) {
        val b = Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(c.getString(R.string.bank_pair_title))
            .setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text))
            .setOnlyAlertOnce(true)
            .setOngoing(box)
            .setAutoCancel(!box)
        if (box) {
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            val pi = PendingIntent.getBroadcast(c, 0, Intent(c, BankPairReceiver::class.java).setAction(ACTION), flags)
            val ri = RemoteInput.Builder(KEY_CODE).setLabel(c.getString(R.string.bank_pair_label)).build()
            b.addAction(Notification.Action.Builder(null, c.getString(R.string.bank_pair_label), pi).addRemoteInput(ri).build())
        }
        nm(c).notify(NOTE, b.build())
    }

    // ---------- pair, connect, grant ----------

    fun pairAndGrant(c: Context, code: String) {
        if (busy) return
        if (code.length != 6) { ask(c, c.getString(R.string.bank_pair_code), true); return }
        busy = true
        ask(c, c.getString(R.string.bank_pair_working), false)
        Thread {
            val ok = try { run(c, code) } catch (t: Throwable) {
                Diag.add("W", "bank guard pairing: ${t.javaClass.simpleName} ${t.message}")
                false
            }
            busy = false
            if (ok) ask(c, c.getString(R.string.bank_pair_done), false)
            else ask(c, c.getString(R.string.bank_pair_fail), true)
        }.start()
    }

    private fun find(c: Context, type: String, ms: Long): Pair<String, Int>? {
        val latch = CountDownLatch(1)
        var found: Pair<String, Int>? = null
        val m = AdbMdns(c, type) { host, port ->
            if (host != null && port > 0 && found == null) { found = (host.hostAddress ?: "127.0.0.1") to port; latch.countDown() }
        }
        m.start()
        try { latch.await(ms, TimeUnit.MILLISECONDS) } finally { m.stop() }
        return found
    }

    private fun run(c: Context, code: String): Boolean {
        // the platform's own TLS needs its internal export call, which Android keeps behind a door; this opens it
        runCatching { org.lsposed.hiddenapibypass.HiddenApiBypass.addHiddenApiExemptions("L") }
        val (host, port) = find(c, AdbMdns.SERVICE_TYPE_TLS_PAIRING, 10_000) ?: run { Diag.add("W", "bank guard: no pairing screen found"); return false }
        val mgr = Manager(c)
        mgr.setApi(Build.VERSION.SDK_INT)
        mgr.setTimeout(15, TimeUnit.SECONDS)
        mgr.pair(host, port, code)
        var connected = false
        for (i in 0 until 4) {
            connected = runCatching { mgr.connectTls(c, 10_000) }.getOrDefault(false)
            if (connected) break
            Thread.sleep(1500)
        }
        if (!connected) { Diag.add("W", "bank guard: paired but could not connect"); return false }
        try {
            val s = mgr.openStream("shell:pm grant ${c.packageName} android.permission.WRITE_SECURE_SETTINGS")
            val out = s.openInputStream().readBytes().toString(Charsets.UTF_8)
            runCatching { s.close() }
            if (out.isNotBlank()) Diag.add("I", "bank guard grant: ${out.trim()}")
        } finally {
            runCatching { mgr.disconnect() }
        }
        return BankGuard.canToggle(c)
    }

    // ---------- her own ADB key (made once, kept in her private storage) ----------

    private class Manager(val c: Context) : AbsAdbConnectionManager() {
        private val key: PrivateKey
        private val cert: Certificate

        init {
            val p = c.getSharedPreferences(PREF, 0)
            val k = p.getString("key", null)
            val ce = p.getString("cert", null)
            var kk: PrivateKey? = null
            var cc: Certificate? = null
            if (k != null && ce != null) runCatching {
                kk = KeyFactory.getInstance("RSA").generatePrivate(PKCS8EncodedKeySpec(Base64.decode(k, Base64.NO_WRAP)))
                cc = CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(Base64.decode(ce, Base64.NO_WRAP)))
            }
            if (kk == null || cc == null) {
                val g = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }.generateKeyPair()
                kk = g.private
                cc = CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(selfSigned(g)))
                p.edit().putString("key", Base64.encodeToString(kk!!.encoded, Base64.NO_WRAP))
                    .putString("cert", Base64.encodeToString(cc!!.encoded, Base64.NO_WRAP)).apply()
            }
            key = kk!!
            cert = cc!!
        }

        override fun getPrivateKey(): PrivateKey = key
        override fun getCertificate(): Certificate = cert
        override fun getDeviceName(): String = "Capri"
    }

    // A minimal self-signed X.509 certificate (DER), the only thing the phone's TLS asks of her key.
    private fun der(tag: Int, body: ByteArray): ByteArray {
        val o = ByteArrayOutputStream()
        o.write(tag)
        val n = body.size
        when {
            n < 128 -> o.write(n)
            n < 256 -> { o.write(0x81); o.write(n) }
            else -> { o.write(0x82); o.write(n shr 8); o.write(n and 0xFF) }
        }
        o.write(body)
        return o.toByteArray()
    }
    private fun cat(vararg p: ByteArray): ByteArray = ByteArrayOutputStream().also { o -> p.forEach { o.write(it) } }.toByteArray()

    private fun selfSigned(kp: java.security.KeyPair): ByteArray {
        val alg = der(0x30, cat(der(0x06, byteArrayOf(0x2A, 0x86.toByte(), 0x48, 0x86.toByte(), 0xF7.toByte(), 0x0D, 0x01, 0x01, 0x0B)), byteArrayOf(0x05, 0x00)))
        val name = der(0x30, der(0x31, der(0x30, cat(der(0x06, byteArrayOf(0x55, 0x04, 0x03)), der(0x0C, "Capri".toByteArray())))))
        val validity = der(0x30, cat(der(0x17, "200101000000Z".toByteArray()), der(0x17, "491231235959Z".toByteArray())))
        val serial = der(0x02, BigInteger(64, java.security.SecureRandom()).add(BigInteger.ONE).toByteArray())
        val tbs = der(0x30, cat(byteArrayOf(0xA0.toByte(), 0x03, 0x02, 0x01, 0x02), serial, alg, name, validity, name, kp.public.encoded))
        val sig = Signature.getInstance("SHA256withRSA").run { initSign(kp.private); update(tbs); sign() }
        return der(0x30, cat(tbs, alg, der(0x03, cat(byteArrayOf(0), sig))))
    }
}

/** The code typed into Capri's notification. */
class BankPairReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val code = RemoteInput.getResultsFromIntent(i)?.getCharSequence(LocalAdb.KEY_CODE)?.toString().orEmpty().filter { it.isDigit() }
        LocalAdb.pairAndGrant(c.applicationContext, code)
    }
}
