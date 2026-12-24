package io.github.emmanuelquintana.capri

import java.security.SecureRandom
import java.text.Normalizer
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * (1.17) The lock on the API keys you choose to keep in your account. Pure crypto, no Android calls, so it can be tested on its own;
 * the PC (vault.rs) does exactly the same, and a blob made on one opens on the other (see docs/vault-format.md).
 *
 *   blob  = "cv1.<iterations>.<salt>.<nonce>.<ciphertext+tag>"   (base64url, no padding)
 *   key   = PBKDF2-HMAC-SHA256(secret, salt, iterations) -> 32 bytes
 *   seal  = AES-256-GCM, 12-byte nonce, AAD = "capri-vault/1/" + account uid
 *
 * The secret never leaves the device and is never stored in the cloud: whoever holds only the cloud copy has random-looking bytes.
 */
object VaultCrypto {
    const val ITERATIONS = 600_000
    private const val MIN_ITER = 100_000
    private const val MAX_ITER = 5_000_000
    private const val SALT = 16
    private const val NONCE = 12

    /** The secret doesn't open this blob: wrong secret, or the blob was changed. Deliberately not told apart. */
    class Wrong : Exception()
    /** A blob this version can't read (made by a newer Capri, or not a blob at all). */
    class Unknown : Exception()

    private val rng = SecureRandom()

    // base64url without padding, written out here: java.util.Base64 is an Android 8 class (this must run on 7.x),
    // and android.util.Base64 can't run in the plain JVM unit tests. Same bytes as java.util.Base64.getUrlEncoder().withoutPadding().
    private const val B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

    private fun b64e(bytes: ByteArray): String {
        val out = StringBuilder((bytes.size + 2) / 3 * 4)
        var i = 0
        while (i < bytes.size) {
            val b0 = bytes[i].toInt() and 0xff
            val b1 = if (i + 1 < bytes.size) bytes[i + 1].toInt() and 0xff else 0
            val b2 = if (i + 2 < bytes.size) bytes[i + 2].toInt() and 0xff else 0
            val n = (b0 shl 16) or (b1 shl 8) or b2
            out.append(B64URL[(n shr 18) and 63]).append(B64URL[(n shr 12) and 63])
            if (i + 1 < bytes.size) out.append(B64URL[(n shr 6) and 63])
            if (i + 2 < bytes.size) out.append(B64URL[n and 63])
            i += 3
        }
        return out.toString()
    }

    /** Decodes base64url (padding optional). Anything else throws IllegalArgumentException, as java.util.Base64 did. */
    private fun b64d(text: String): ByteArray {
        val body = text.trimEnd('=')
        if (text.length - body.length > 2 || body.length % 4 == 1) throw IllegalArgumentException("bad base64url length")
        val out = java.io.ByteArrayOutputStream(body.length * 3 / 4)
        var buf = 0
        var bits = 0
        for (ch in body) {
            val v = B64URL.indexOf(ch)
            if (v < 0) throw IllegalArgumentException("bad base64url character")
            buf = (buf shl 6) or v
            bits += 6
            if (bits >= 8) { bits -= 8; out.write((buf shr bits) and 0xff) }
        }
        return out.toByteArray()
    }

    /** What was typed, as it's used: Unicode-normalised and trimmed; a recovery code (26 letters/digits 2-7, with or without dashes, any case) is upper-cased and de-dashed. */
    fun canon(input: String): String {
        val s = Normalizer.normalize(input, Normalizer.Form.NFKC).trim()
        val c = s.replace(Regex("[\\s-]"), "").uppercase(java.util.Locale.ROOT)
        return if (Regex("[A-Z2-7]{26}").matches(c)) c else s
    }

    /** A new recovery code: 128 random bits as 26 base32 letters, shown in groups ("ABCD-EFGH-…"). */
    fun newCode(): String {
        val bytes = ByteArray(16).also { rng.nextBytes(it) }
        val alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        val out = StringBuilder()
        var buffer = 0
        var bits = 0
        for (b in bytes) {
            buffer = (buffer shl 8) or (b.toInt() and 0xff)
            bits += 8
            while (bits >= 5) { out.append(alphabet[(buffer shr (bits - 5)) and 31]); bits -= 5 }
            buffer = buffer and ((1 shl bits) - 1)
        }
        if (bits > 0) out.append(alphabet[(buffer shl (5 - bits)) and 31])
        return out.chunked(4).joinToString("-")
    }

    internal fun key(secret: String, salt: ByteArray, iterations: Int): SecretKeySpec {
        val spec = PBEKeySpec(canon(secret).toCharArray(), salt, iterations, 256)
        try {
            return SecretKeySpec(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded, "AES")
        } finally {
            spec.clearPassword()
        }
    }

    private fun aad(uid: String) = "capri-vault/1/$uid".toByteArray(Charsets.UTF_8)

    /** [salt] and [nonce] are only for the tests: leave them out and they're random. */
    fun seal(secret: String, uid: String, plain: ByteArray, iterations: Int = ITERATIONS,
             salt: ByteArray = ByteArray(SALT).also { rng.nextBytes(it) }, nonce: ByteArray = ByteArray(NONCE).also { rng.nextBytes(it) }): String {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, key(secret, salt, iterations), GCMParameterSpec(128, nonce))
        c.updateAAD(aad(uid))
        val ct = c.doFinal(plain)
        return "cv1.$iterations.${b64e(salt)}.${b64e(nonce)}.${b64e(ct)}"
    }

    fun open(secret: String, uid: String, blob: String): ByteArray {
        val p = blob.trim().split('.')
        if (p.size != 5 || p[0] != "cv1") throw Unknown()
        val iterations = p[1].toIntOrNull()?.takeIf { it in MIN_ITER..MAX_ITER } ?: throw Unknown()
        val salt: ByteArray
        val nonce: ByteArray
        val ct: ByteArray
        try { salt = b64d(p[2]); nonce = b64d(p[3]); ct = b64d(p[4]) } catch (_: IllegalArgumentException) { throw Unknown() }
        if (salt.size != SALT || nonce.size != NONCE || ct.size < 16) throw Unknown()
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, key(secret, salt, iterations), GCMParameterSpec(128, nonce))
        c.updateAAD(aad(uid))
        try { return c.doFinal(ct) } catch (_: AEADBadTagException) { throw Wrong() } catch (_: javax.crypto.BadPaddingException) { throw Wrong() }
    }
}

/**
 * (1.17) The private account: the whole cloud copy (chat, memory, settings) locked with the same secret as the saved keys.
 * Same key derivation as the vault (VaultCrypto), another purpose string, and raw bytes instead of text (the copy is big):
 *
 *   bytes = "CP1" | iterations (4 bytes, big endian) | salt (16) | nonce (12) | AES-256-GCM ciphertext + tag (16)
 *   AAD   = "capri-private/1/" + account uid
 *
 * The PC (private.rs) does exactly the same; see docs/private-account.md.
 */
object PrivateCrypto {
    private val MAGIC = byteArrayOf('C'.code.toByte(), 'P'.code.toByte(), '1'.code.toByte())
    private const val HEAD = 3 + 4 + 16 + 12
    private val rng = SecureRandom()

    private fun aad(uid: String) = "capri-private/1/$uid".toByteArray(Charsets.UTF_8)

    /** True when [bytes] look like something this version made (the magic and a plausible size). */
    fun looks(bytes: ByteArray) = bytes.size >= HEAD + 16 && bytes[0] == MAGIC[0] && bytes[1] == MAGIC[1] && bytes[2] == MAGIC[2]

    fun seal(secret: String, uid: String, plain: ByteArray, iterations: Int = VaultCrypto.ITERATIONS,
             salt: ByteArray = ByteArray(16).also { rng.nextBytes(it) }, nonce: ByteArray = ByteArray(12).also { rng.nextBytes(it) }): ByteArray {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, VaultCrypto.key(secret, salt, iterations), GCMParameterSpec(128, nonce))
        c.updateAAD(aad(uid))
        val ct = c.doFinal(plain)
        val head = java.nio.ByteBuffer.allocate(HEAD).put(MAGIC).putInt(iterations).put(salt).put(nonce).array()
        return head + ct
    }

    /** Opens [bytes]; [VaultCrypto.Wrong] for a wrong secret or a changed copy, [VaultCrypto.Unknown] for something this version can't read. */
    fun open(secret: String, uid: String, bytes: ByteArray): ByteArray {
        if (!looks(bytes)) throw VaultCrypto.Unknown()
        val b = java.nio.ByteBuffer.wrap(bytes)
        b.position(3)
        val iterations = b.getInt().takeIf { it in 100_000..5_000_000 } ?: throw VaultCrypto.Unknown()
        val salt = ByteArray(16).also { b.get(it) }
        val nonce = ByteArray(12).also { b.get(it) }
        val ct = ByteArray(b.remaining()).also { b.get(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, VaultCrypto.key(secret, salt, iterations), GCMParameterSpec(128, nonce))
        c.updateAAD(aad(uid))
        try { return c.doFinal(ct) } catch (_: AEADBadTagException) { throw VaultCrypto.Wrong() } catch (_: javax.crypto.BadPaddingException) { throw VaultCrypto.Wrong() }
    }
}
