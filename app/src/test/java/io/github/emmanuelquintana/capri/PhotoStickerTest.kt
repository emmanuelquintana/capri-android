package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhotoStickerTest {
    @Test fun capriStaysInsideThePhoto() {
        for (pos in 0..2) for (size in 0 until PhotoLayout.SIZES) for ((w, h) in listOf(1080 to 1920, 1920 to 1080, 800 to 800, 300 to 2000)) {
            val p = PhotoLayout.place(w, h, 240, 420, pos, size)
            assertTrue("x $pos/$size/$w", p.left >= 0 && p.left + p.width <= w)
            assertTrue("y $pos/$size/$h", p.top >= 0 && p.top + p.height <= h)
        }
    }

    @Test fun positionsGoLeftCenterRight() {
        val l = PhotoLayout.place(1000, 1000, 240, 420, 0, 2).left
        val c = PhotoLayout.place(1000, 1000, 240, 420, 1, 2).left
        val r = PhotoLayout.place(1000, 1000, 240, 420, 2, 2).left
        assertTrue(l < c && c < r)
    }

    @Test fun biggerIsBigger() {
        val a = PhotoLayout.place(1000, 1000, 240, 420, 1, 0).height
        val b = PhotoLayout.place(1000, 1000, 240, 420, 1, 4).height
        assertTrue(a < b)
    }

    @Test fun outOfRangeChoicesAreClamped() {
        val p = PhotoLayout.place(1000, 1000, 240, 420, 9, -3)
        assertTrue(p.width > 0 && p.height > 0)
    }

    @Test fun bigPhotosAreReadSmaller() {
        assertEquals(1, PhotoLayout.sampleSize(1500, 1000))
        assertEquals(2, PhotoLayout.sampleSize(5000, 3000))
        assertTrue(PhotoLayout.sampleSize(8000, 6000) >= 2)
    }

    @Test fun thePackFollowsWhatsAppsRules() {
        assertTrue(StickerSpec.valid())
        assertFalse(StickerSpec.valid(StickerSpec.ITEMS.take(2)))
        assertFalse(StickerSpec.valid(StickerSpec.ITEMS + StickerSpec.ITEMS.first()))
        assertFalse(StickerSpec.valid(listOf(StickerSpec.Item("a.png", 1, listOf("😊"), 0f, false)) + StickerSpec.ITEMS))
    }
}
