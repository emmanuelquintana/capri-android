package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class ModelPacksTest {

    @get:Rule val tmp = TemporaryFolder()

    @Test fun packSizesAndNames() {
        assertEquals(1, ModelPacks.items(ModelPacks.Id.SILERO).size)
        assertEquals(4, ModelPacks.items(ModelPacks.Id.KWS_ES).size)
        assertEquals(4, ModelPacks.items(ModelPacks.Id.PARAKEET).size)
    }

    @Test fun itemsAreWellFormed() {
        val hex = Regex("[0-9a-f]{64}")
        for (id in ModelPacks.Id.values()) {
            val items = ModelPacks.items(id)
            assertTrue(items.isNotEmpty())
            for (item in items) {
                assertTrue(item.url, item.url.startsWith("https://"))
                assertTrue(item.url, item.url.isNotBlank())
                assertTrue(item.sha256, hex.matches(item.sha256))
                assertTrue(item.savedAs, item.savedAs.isNotBlank() && !item.savedAs.contains('/'))
                assertTrue(item.bytes > 0)
            }
            // nombres de archivo únicos dentro de cada paquete
            assertEquals(items.size, items.map { it.savedAs }.toSet().size)
        }
    }

    @Test fun sha256HexOfKnownContent() {
        val f: File = tmp.newFile("abc.txt")
        f.writeText("abc")
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", sha256Hex(f))
    }

    @Test fun sha256HexOfEmptyFile() {
        val f: File = tmp.newFile("empty.bin")
        assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", sha256Hex(f))
    }

    @Test fun sha256HexOfFileLargerThanBuffer() {
        val f: File = tmp.newFile("big.bin")
        // 200 KB > 64 KB del buffer: el resultado debe coincidir con el de una sola lectura
        f.writeBytes(ByteArray(200 * 1024) { (it % 251).toByte() })
        val expected = java.security.MessageDigest.getInstance("SHA-256")
            .digest(f.readBytes()).joinToString("") { "%02x".format(it) }
        assertEquals(expected, sha256Hex(f))
    }
}
