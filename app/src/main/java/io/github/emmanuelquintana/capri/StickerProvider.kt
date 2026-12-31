package io.github.emmanuelquintana.capri

import android.content.ContentProvider
import android.content.ContentValues
import android.content.UriMatcher
import android.content.res.AssetFileDescriptor
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import java.io.FileNotFoundException

/**
 * (1.18) What WhatsApp reads to add Capri's sticker pack (its sticker-pack contract: a read-only content
 * provider, queried by WhatsApp itself under its own «com.whatsapp.sticker.READ» permission). It only ever
 * serves the pack's own files from the app's private folder (StickerPack.kt), nothing else.
 */
class StickerProvider : ContentProvider() {
    private lateinit var auth: String
    private lateinit var matcher: UriMatcher

    override fun onCreate(): Boolean {
        auth = context!!.packageName + ".stickers"
        matcher = UriMatcher(UriMatcher.NO_MATCH).apply {
            addURI(auth, "metadata", METADATA)
            addURI(auth, "metadata/*", METADATA_ONE)
            addURI(auth, "stickers/*", STICKERS)
            addURI(auth, "stickers_asset/*/*", ASSET)
        }
        return true
    }

    override fun getType(uri: Uri): String? = when (matcher.match(uri)) {
        METADATA -> "vnd.android.cursor.dir/vnd.$auth.metadata"
        METADATA_ONE -> "vnd.android.cursor.item/vnd.$auth.metadata"
        STICKERS -> "vnd.android.cursor.dir/vnd.$auth.stickers"
        ASSET -> if (uri.lastPathSegment == StickerPack.TRAY_FILE) "image/png" else "image/webp"
        else -> null
    }

    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, args: Array<out String>?, sort: String?): Cursor? {
        val c = context ?: return null
        if (!StickerPack.ready(c)) StickerPack.build(c)
        return when (matcher.match(uri)) {
            METADATA, METADATA_ONE -> {
                if (matcher.match(uri) == METADATA_ONE && uri.lastPathSegment != StickerSpec.PACK_ID) return MatrixCursor(META_COLS)
                MatrixCursor(META_COLS).apply {
                    addRow(arrayOf<Any>(
                        StickerSpec.PACK_ID, c.getString(R.string.sticker_pack_name), "Capri", StickerPack.TRAY_FILE,
                        "", "", "", WEB, WEB + "privacidad", "", StickerPack.version(c), 0, 0,
                    ))
                }
            }
            STICKERS -> {
                if (uri.lastPathSegment != StickerSpec.PACK_ID) return MatrixCursor(STICKER_COLS)
                MatrixCursor(STICKER_COLS).apply {
                    for (item in StickerSpec.ITEMS) addRow(arrayOf<Any>(item.file, item.emojis.joinToString(","), c.getString(R.string.sticker_alt, phraseOf(item))))
                }
            }
            else -> null
        }
    }

    private fun phraseOf(item: StickerSpec.Item): String = context!!.getString(when (item.text) {
        1 -> R.string.sticker_t1; 2 -> R.string.sticker_t2; 3 -> R.string.sticker_t3; 4 -> R.string.sticker_t4
        5 -> R.string.sticker_t5; 6 -> R.string.sticker_t6; 7 -> R.string.sticker_t7; else -> R.string.sticker_t8
    })

    override fun openAssetFile(uri: Uri, mode: String): AssetFileDescriptor? {
        if (matcher.match(uri) != ASSET || mode != "r") throw FileNotFoundException(uri.toString())
        val seg = uri.pathSegments
        if (seg.size != 3 || seg[1] != StickerSpec.PACK_ID) throw FileNotFoundException(uri.toString())
        val name = seg[2]
        val ok = name == StickerPack.TRAY_FILE || StickerSpec.ITEMS.any { it.file == name }
        val c = context!!
        if (!ok) throw FileNotFoundException(uri.toString())
        if (!StickerPack.ready(c)) StickerPack.build(c)
        val f = StickerPack.file(c, name)
        if (!f.isFile) throw FileNotFoundException(uri.toString())
        return AssetFileDescriptor(ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY), 0, AssetFileDescriptor.UNKNOWN_LENGTH)
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun delete(uri: Uri, selection: String?, args: Array<out String>?) = 0
    override fun update(uri: Uri, values: ContentValues?, selection: String?, args: Array<out String>?) = 0

    companion object {
        private const val METADATA = 1
        private const val METADATA_ONE = 2
        private const val STICKERS = 3
        private const val ASSET = 4
        private const val WEB = "https://capri-web-sdkn.vercel.app/"
        private val META_COLS = arrayOf(
            "sticker_pack_identifier", "sticker_pack_name", "sticker_pack_publisher", "sticker_pack_icon",
            "android_play_store_link", "ios_app_download_link", "sticker_pack_publisher_email", "sticker_pack_publisher_website",
            "sticker_pack_privacy_policy_website", "sticker_pack_license_agreement_website", "image_data_version",
            "whatsapp_will_not_cache_stickers", "animated_sticker_pack",
        )
        private val STICKER_COLS = arrayOf("sticker_file_name", "sticker_emoji", "sticker_accessibility_text")

        /** The authority WhatsApp is told to read from. */
        fun authority(c: android.content.Context) = c.packageName + ".stickers"
    }
}
