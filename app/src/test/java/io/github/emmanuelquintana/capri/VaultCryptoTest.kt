package io.github.emmanuelquintana.capri

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.Base64

/** (1.17) The key vault's lock: the same blobs the PC makes (vectors made with an independent library) open here, and anything changed is refused. */
class VaultCryptoTest {
    private class Vec(val name: String, val input: String, val canon: String, val uid: String, val plain: String, val salt: String, val nonce: String, val blob: String)

    private val vectors = listOf(
        Vec("recovery code, lower case and dashes in input", "abcd-efgh-ijkl-mnop-qrst-uvwx-yz", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "uid-0001", "eyJrZXlzIjp7ImFpOm9wZW5haSI6InNrLXRlc3QtMTIzIn19", "AAECAwQFBgcICQoLDA0ODw", "ZGVmZ2hpamtsbW5v", "cv1.600000.AAECAwQFBgcICQoLDA0ODw.ZGVmZ2hpamtsbW5v.XajIgQqA0IEPtdXFwdb-Uu_O-xYHOeI3pP0sgdK09yk1oCh8yk4MWd9XwjpIuYJuDg8U_A"),
        Vec("passphrase with accents (NFKC)", "Contraseña larga ñandú 123", "Contraseña larga ñandú 123", "uid-0002", "eyJrZXlzIjp7ImZpc2giOiJjbGF2ZS3DsS3ml6XmnKwifX0", "EBESExQVFhcYGRobHB0eHw", "MjM0NTY3ODk6Ozw9", "cv1.600000.EBESExQVFhcYGRobHB0eHw.MjM0NTY3ODk6Ozw9.Rd7fZ6nsC0-plRTiXiK3SGmteqVAiKfpMJsnn29i6ZV3ZvRBzfxCY8THThG6IezsUqnp"),
        Vec("fullwidth passphrase normalises", "ｐａｓｓｗｏｒｄ－１２３４５６", "password-123456", "uid-0003", "eyJrZXlzIjp7fX0", "BwcHBwcHBwcHBwcHBwcHBw", "CQkJCQkJCQkJCQkJ", "cv1.600000.BwcHBwcHBwcHBwcHBwcHBw.CQkJCQkJCQkJCQkJ.5tHKfQM9vufeh2Nf5jTD1yxZkBQq_A0jMAIJ"),
    )
    private fun d(s: String) = Base64.getUrlDecoder().decode(s)

    @Test fun `a blob made elsewhere opens here and ours is byte for byte the same`() {
        for (v in vectors) {
            assertEquals(v.name, v.canon, VaultCrypto.canon(v.input))
            assertArrayEquals(v.name, d(v.plain), VaultCrypto.open(v.input, v.uid, v.blob))
            assertEquals(v.name, v.blob, VaultCrypto.seal(v.input, v.uid, d(v.plain), salt = d(v.salt), nonce = d(v.nonce)))
        }
    }

    @Test fun `a wrong secret, another account or any changed byte is refused`() {
        val v = vectors[0]
        fun refused(secret: String = v.input, uid: String = v.uid, blob: String = v.blob) {
            try { VaultCrypto.open(secret, uid, blob); fail("opened") } catch (_: VaultCrypto.Wrong) { } catch (_: VaultCrypto.Unknown) { }
        }
        refused(secret = "ABCDEFGHIJKLMNOPQRSTUVWXYA")
        refused(uid = "uid-0002")
        val parts = v.blob.split('.')
        for (i in 2..4) {
            val raw = d(parts[i])
            for (pos in raw.indices step 5) {
                val bad = raw.copyOf().also { it[pos] = (it[pos].toInt() xor 1).toByte() }
                val p = parts.toMutableList(); p[i] = Base64.getUrlEncoder().withoutPadding().encodeToString(bad)
                refused(blob = p.joinToString("."))
            }
        }
        refused(blob = v.blob.replace("cv1.600000", "cv1.600001"))
        refused(blob = v.blob.dropLast(3))
    }

    @Test fun `blobs of another version, junk or absurd cost are Unknown`() {
        val v = vectors[0]
        for (b in listOf("", "x", "cv2." + v.blob.substringAfter('.'), "cv1.10.a.b.c", "cv1.99999999999.a.b.c", v.blob + ".x")) {
            try { VaultCrypto.open(v.input, v.uid, b); fail("opened $b") } catch (_: VaultCrypto.Unknown) { }
        }
    }

    @Test fun `a new code is 26 letters in groups, random, and canon keeps it as it is`() {
        val a = VaultCrypto.newCode(); val b = VaultCrypto.newCode()
        assertTrue(Regex("([A-Z2-7]{4}-){6}[A-Z2-7]{2}").matches(a))
        assertTrue(a != b)
        assertEquals(26, VaultCrypto.canon(a).length)
        assertEquals(VaultCrypto.canon(a), VaultCrypto.canon(a.lowercase().replace("-", " ")))
    }

    @Test fun `two seals of the same text differ (random salt and nonce)`() {
        val x = VaultCrypto.seal("a long enough secret", "u", "hi".toByteArray(), iterations = 100_000)
        val y = VaultCrypto.seal("a long enough secret", "u", "hi".toByteArray(), iterations = 100_000)
        assertTrue(x != y)
        assertArrayEquals("hi".toByteArray(), VaultCrypto.open("a long enough secret", "u", x))
    }
}
