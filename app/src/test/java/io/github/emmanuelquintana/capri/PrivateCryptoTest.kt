package io.github.emmanuelquintana.capri

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Base64

/** (1.17) The private account's lock: bytes made with an independent library (Python cryptography) open here, ours are the same byte for byte, anything changed is refused. */
class PrivateCryptoTest {
    private class Vec(val input: String, val uid: String, val plain: String, val salt: String, val nonce: String, val bytes: String)

    private val vectors = listOf(
        Vec("abcd-efgh-ijkl-mnop-qrst-uvwx-yz", "uid-0001", "eyJ2IjoxLCJhdCI6MSwiY29uZmlnIjp7ImxhbmciOiJlcyJ9LCJjaGF0bG9nIjpbeyJxIjoiaG9sYSIsImEiOiJob2xhIn1dfQ", "AAECAwQFBgcICQoLDA0ODw", "ZGVmZ2hpamtsbW5v",
            "Q1AxAAknwAABAgMEBQYHCAkKCwwNDg9kZWZnaGlqa2xtbm9dqNXGScLemRXjlpbKlaxU7sH0XVo5qyer5Sicwbv8OWPxd3w8eBHzECyQBRuowRbcZYsO2H5KYiN26_jmVIroHlB5e_sbDtpyOdog-PndhjYBwB5OPPlKZg"),
        Vec("Contraseña larga ñandú 123", "uid-0002", "eyJ2IjoxLCJwdiI6MX0", "EBESExQVFhcYGRobHB0eHw", "MjM0NTY3ODk6Ozw9",
            "Q1AxAAknwBAREhMUFRYXGBkaGxwdHh8yMzQ1Njc4OTo7PD1F3sIg6q4FV6LBULEcN1aJeM43YTGo_J874YthtZo"),
    )
    private fun d(s: String) = Base64.getUrlDecoder().decode(s)

    @Test fun `bytes made elsewhere open here and ours are the same`() {
        for (v in vectors) {
            assertArrayEquals(d(v.plain), PrivateCrypto.open(v.input, v.uid, d(v.bytes)))
            assertArrayEquals(d(v.bytes), PrivateCrypto.seal(v.input, v.uid, d(v.plain), salt = d(v.salt), nonce = d(v.nonce)))
        }
    }

    @Test fun `a wrong secret, another account or any changed byte is refused`() {
        val v = vectors[0]
        fun refused(secret: String = v.input, uid: String = v.uid, bytes: ByteArray = d(v.bytes)) {
            try { PrivateCrypto.open(secret, uid, bytes); fail("opened") } catch (_: VaultCrypto.Wrong) { } catch (_: VaultCrypto.Unknown) { }
        }
        refused(secret = "ABCDEFGHIJKLMNOPQRSTUVWXYA")
        refused(uid = "uid-0002")
        val raw = d(v.bytes)
        for (pos in 7 until raw.size step 7) refused(bytes = raw.copyOf().also { it[pos] = (it[pos].toInt() xor 1).toByte() })
        refused(bytes = raw.copyOf(raw.size - 1))
    }

    @Test fun `other versions and junk are Unknown, never a wrong-secret message`() {
        val raw = d(vectors[0].bytes)
        for (bad in listOf(ByteArray(0), "hola".toByteArray(), raw.copyOf().also { it[2] = '2'.code.toByte() }, raw.copyOf().also { it[3] = 0x7f })) {
            try { PrivateCrypto.open(vectors[0].input, "uid-0001", bad); fail("opened") } catch (_: VaultCrypto.Unknown) { }
        }
        assertTrue(PrivateCrypto.looks(raw))
        assertEquals(false, PrivateCrypto.looks("x".toByteArray()))
    }

    @Test fun `a round trip with fresh randomness differs each time and opens`() {
        val plain = "{\"v\":1}".toByteArray()
        val a = PrivateCrypto.seal("a secret long enough", "u", plain, iterations = 100_000)
        val b = PrivateCrypto.seal("a secret long enough", "u", plain, iterations = 100_000)
        assertTrue(!a.contentEquals(b))
        assertArrayEquals(plain, PrivateCrypto.open("a secret long enough", "u", a))
    }
}
