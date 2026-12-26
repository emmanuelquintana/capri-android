package io.github.emmanuelquintana.capri

/**
 * (1.18) The rules of a WhatsApp sticker pack, as plain data (no Android classes, tested on the JVM).
 * WhatsApp wants: 3 to 30 stickers, each a 512 × 512 WebP of at most 100 KB (a still one), a 96 × 96 tray
 * icon of at most 50 KB, a pack identifier of at most 128 characters, 1 to 3 emojis per sticker.
 */
object StickerSpec {
    const val SIDE = 512
    const val TRAY = 96
    const val MAX_STICKER_BYTES = 100 * 1024
    const val MAX_TRAY_BYTES = 50 * 1024
    const val MIN_STICKERS = 3
    const val MAX_STICKERS = 30
    const val PACK_ID = "capri-pack-1"
    val ID_OK = Regex("^[a-zA-Z0-9_\\-.]{1,128}$")

    /** One sticker: its file, its text (a string id suffix: sticker_t<n>), emojis, tilt in degrees and whether she's mirrored. */
    class Item(val file: String, val text: Int, val emojis: List<String>, val tilt: Float, val flip: Boolean)

    val ITEMS = listOf(
        Item("capri_1.webp", 1, listOf("👋", "😊"), -6f, false),
        Item("capri_2.webp", 2, listOf("🙏", "💛"), 4f, true),
        Item("capri_3.webp", 3, listOf("😂", "🤣"), -4f, false),
        Item("capri_4.webp", 4, listOf("😍", "❤️"), 6f, true),
        Item("capri_5.webp", 5, listOf("👍", "🆗"), -3f, false),
        Item("capri_6.webp", 6, listOf("😴", "🌙"), 5f, true),
        Item("capri_7.webp", 7, listOf("🏃", "⏰"), -7f, false),
        Item("capri_8.webp", 8, listOf("💪", "✨"), 3f, true),
    )

    fun valid(items: List<Item> = ITEMS): Boolean =
        items.size in MIN_STICKERS..MAX_STICKERS &&
            ID_OK.matches(PACK_ID) &&
            items.map { it.file }.toSet().size == items.size &&
            items.all { it.file.endsWith(".webp") && ID_OK.matches(it.file) && it.emojis.size in 1..3 }

    /** The WebP qualities to try, best first, until one fits the 100 KB limit. */
    val QUALITIES = intArrayOf(90, 80, 70, 60, 50, 40, 30)
}
