package io.github.emmanuelquintana.capri

/**
 * (1.18) Where Capri goes on a photo («Foto con Capri»): plain numbers, no Android classes, so it's tested on
 * the JVM. [pos] is 0 left, 1 center, 2 right; [size] is 0..4, small to big.
 */
object PhotoLayout {
    class Place(val left: Int, val top: Int, val width: Int, val height: Int)

    const val SIZES = 5
    private val HEIGHT = floatArrayOf(0.40f, 0.50f, 0.60f, 0.72f, 0.85f)

    fun place(photoW: Int, photoH: Int, bodyW: Int, bodyH: Int, pos: Int, size: Int): Place {
        require(photoW > 0 && photoH > 0 && bodyW > 0 && bodyH > 0)
        val s = size.coerceIn(0, SIZES - 1)
        var h = photoH * HEIGHT[s]
        var w = h * bodyW / bodyH
        // a wide sprite on a narrow (portrait) photo: never wider than 90 % of it
        if (w > photoW * 0.9f) { w = photoW * 0.9f; h = w * bodyH / bodyW }
        val margin = photoW * 0.04f
        val x = when (pos.coerceIn(0, 2)) {
            0 -> margin
            1 -> (photoW - w) / 2f
            else -> photoW - w - margin
        }.coerceIn(0f, maxOf(0f, photoW - w))
        val y = (photoH - h - photoH * 0.02f).coerceAtLeast(0f)
        return Place(x.toInt(), y.toInt(), w.toInt().coerceAtLeast(1), h.toInt().coerceAtLeast(1))
    }

    /** The long side a picked or taken photo is read at (a 48 MP photo would not fit in memory). */
    fun sampleSize(w: Int, h: Int, longSide: Int = 2048): Int {
        var s = 1
        var m = maxOf(w, h)
        while (m / 2 >= longSide) { m /= 2; s *= 2 }
        return s
    }
}
