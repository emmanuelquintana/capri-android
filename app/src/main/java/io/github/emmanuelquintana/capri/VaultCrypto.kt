package io.github.emmanuelquintana.capri

import java.security.SecureRandom
import java.text.Normalizer
import java.util.Base64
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
    private val b64e = Base64.getUrlEncoder().withoutPadding()
    private val b64d = Base64.getUrlDecoder()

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

    private fun key(secret: String, salt: ByteArray, iterations: Int): SecretKeySpec {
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
        return "cv1.$iterations.${b64e.encodeToString(salt)}.${b64e.encodeToString(nonce)}.${b64e.encodeToString(ct)}"
    }

    fun open(secret: String, uid: String, blob: String): ByteArray {
        val p = blob.trim().split('.')
        if (p.size != 5 || p[0] != "cv1") throw Unknown()
        val iterations = p[1].toIntOrNull()?.takeIf { it in MIN_ITER..MAX_ITER } ?: throw Unknown()
        val salt: ByteArray
        val nonce: ByteArray
        val ct: ByteArray
        try { salt = b64d.decode(p[2]); nonce = b64d.decode(p[3]); ct = b64d.decode(p[4]) } catch (_: IllegalArgumentException) { throw Unknown() }
        if (salt.size != SALT || nonce.size != NONCE || ct.size < 16) throw Unknown()
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, key(secret, salt, iterations), GCMParameterSpec(128, nonce))
        c.updateAAD(aad(uid))
        try { return c.doFinal(ct) } catch (_: AEADBadTagException) { throw Wrong() } catch (_: javax.crypto.BadPaddingException) { throw Wrong() }
    }
}
