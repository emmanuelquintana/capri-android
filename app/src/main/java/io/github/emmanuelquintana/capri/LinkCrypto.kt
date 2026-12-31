package io.github.emmanuelquintana.capri

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.security.SecureRandom
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * The phone ↔ PC link's crypto and file names (1.17.0), with no Android in it: the PC's link_proto.rs, byte for byte
 * (same test vectors: tools/tests/link-proto.test.mjs, and the Rust tests). AES-256-GCM with the route and device as AAD,
 * HMAC-SHA256 for the pairing key, frames of [u32 header length][JSON header][data].
 */
object LinkCrypto {
    private val random = SecureRandom()
    fun randomBytes(n: Int) = ByteArray(n).also { random.nextBytes(it) }


    fun hmac(key: ByteArray, msg: ByteArray): ByteArray =
        Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(key, "HmacSHA256")) }.doFinal(msg)

    fun pairKey(secret: ByteArray): ByteArray = hmac("capri-link/1 pair".toByteArray(), secret)

    fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
    fun unhex(s: String): ByteArray = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

    fun helloTag(key: ByteArray, n: String): String = hex(hmac(key, "hello|$n".toByteArray()).copyOf(16))

    fun seal(key: ByteArray, aad: String, plain: ByteArray, nonce: ByteArray = ByteArray(12).also { random.nextBytes(it) }): ByteArray {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, nonce))
        c.updateAAD(aad.toByteArray())
        return nonce + c.doFinal(plain)
    }

    fun open(key: ByteArray, aad: String, wire: ByteArray): ByteArray? {
        if (wire.size < 12 + 16) return null
        return try {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, SecretKeySpec(key, "AES"), GCMParameterSpec(128, wire.copyOfRange(0, 12)))
            c.updateAAD(aad.toByteArray())
            c.doFinal(wire, 12, wire.size - 12)
        } catch (_: Exception) {
            null
        }
    }

    fun frame(header: JSONObject, data: ByteArray): ByteArray {
        val h = header.toString().toByteArray()
        return ByteBuffer.allocate(4 + h.size + data.size).putInt(h.size).put(h).put(data).array()
    }

    fun unframe(bytes: ByteArray): Pair<JSONObject, ByteArray>? {
        if (bytes.size < 4) return null
        val n = ByteBuffer.wrap(bytes, 0, 4).int
        if (n <= 0 || n > 16 * 1024 || bytes.size < 4 + n) return null
        return try {
            JSONObject(String(bytes, 4, n)) to bytes.copyOfRange(4 + n, bytes.size)
        } catch (_: Exception) {
            null
        }
    }

    private const val ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

    /** The 24-letter code (the page already cleaned it) → its 15 bytes, or null. */
    fun secretFromCode(code: String): ByteArray? {
        val c = code.uppercase(Locale.ROOT).replace("-", "").replace(" ", "").replace('O', '0').replace('I', '1').replace('L', '1')
        if (c.length != 24) return null
        val out = ByteArrayOutputStream()
        var acc = 0
        var bits = 0
        for (ch in c) {
            val v = ALPHABET.indexOf(ch)
            if (v < 0) return null
            acc = (acc shl 5) or v
            bits += 5
            if (bits >= 8) {
                bits -= 8
                out.write((acc shr bits) and 255)
                acc = acc and ((1 shl bits) - 1)
            }
        }
        return out.toByteArray()
    }

    // ---------- the names of what arrives (the same as link_proto.rs safe_name) ----------

    private val RISKY = setOf(
        "exe", "msi", "msix", "appx", "bat", "cmd", "com", "scr", "pif", "ps1", "psm1", "psd1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "lnk", "url",
        "hta", "jar", "dll", "sys", "reg", "cpl", "msc", "gadget", "apk", "xapk", "aab", "appimage", "sh", "bash", "zsh", "command", "app", "dmg", "pkg",
        "deb", "rpm", "desktop", "run", "bin", "py", "pyw", "rb", "pl", "php", "crx", "workflow", "action", "terminal", "inf", "ws", "chm", "iso", "img",
    )
    private val RESERVED = setOf("CON", "PRN", "AUX", "NUL") + (1..9).map { "COM$it" } + (1..9).map { "LPT$it" }

    fun safeName(name: String): String {
        val base = name.substringAfterLast('/').substringAfterLast('\\')
        var s = base.filter { !it.isISOControl() && it !in "<>:\"|?*\u202e\u200e\u200f" }.trim().trim('.').trim()
        if (s.isEmpty()) s = "archivo"
        if (s.length > 100) {
            val dot = s.lastIndexOf('.')
            val ext = if (dot > 0 && s.length - dot <= 12) s.substring(dot) else ""
            s = s.substring(0, if (ext.isEmpty()) 100 else dot).take(100 - ext.length) + ext
        }
        if (s.substringBefore('.').uppercase(Locale.ROOT) in RESERVED) s = "_$s"
        if (s.split('.').drop(1).any { it.lowercase(Locale.ROOT) in RISKY }) s += ".bloqueado"
        return s
    }
}
