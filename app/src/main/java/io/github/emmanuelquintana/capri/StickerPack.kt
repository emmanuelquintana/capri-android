package io.github.emmanuelquintana.capri

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Typeface
import android.os.Build
import android.text.TextPaint
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * (1.18) Capri's stickers for WhatsApp: eight 512 × 512 WebP stickers of her in the outfit she wears, each
 * with a short phrase in the app's language, a white sticker outline and a small tilt. They're drawn here
 * (nothing downloaded), kept in the app's private folder and handed to WhatsApp by [StickerProvider].
 * A community skin is never used (someone else drew it): her default look stands in.
 */
object StickerPack {
    private fun dir(c: Context) = File(c.filesDir, "stickers").apply { mkdirs() }
    fun file(c: Context, name: String) = File(dir(c), name)
    const val TRAY_FILE = "tray.png"

    /** The pack's version: changes when her outfit or the language does, so WhatsApp reloads the pack. */
    fun version(c: Context): String {
        val look = Store(c).configObject("look")?.optString("outfit").orEmpty().ifBlank { "default" }
        return (look + "|" + c.resources.configuration.locales[0].language).hashCode().toUInt().toString(16)
    }

    private fun phrase(c: Context, n: Int): String = c.getString(when (n) {
        1 -> R.string.sticker_t1; 2 -> R.string.sticker_t2; 3 -> R.string.sticker_t3; 4 -> R.string.sticker_t4
        5 -> R.string.sticker_t5; 6 -> R.string.sticker_t6; 7 -> R.string.sticker_t7; else -> R.string.sticker_t8
    })

    /** One sticker as a bitmap (512 × 512, transparent around her and her outline). */
    fun render(c: Context, body: Bitmap, item: StickerSpec.Item): Bitmap {
        val s = StickerSpec.SIDE
        val out = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        val cv = Canvas(out)
        val textH = 120f
        // her, fitted under the phrase, tilted a little, mirrored on some
        val room = s - textH - 24f
        val scale = room / body.height
        val bw = body.width * scale
        val m = Matrix().apply {
            postScale(if (item.flip) -1f else 1f, 1f, body.width / 2f, 0f)
            postScale(scale, scale)
            postTranslate((s - bw) / 2f, textH)
            postRotate(item.tilt, s / 2f, s - 12f)
        }
        // the white outline: her silhouette in white, drawn shifted all around, then her on top
        val sil = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG).apply {
            colorFilter = android.graphics.PorterDuffColorFilter(Color.WHITE, android.graphics.PorterDuff.Mode.SRC_ATOP)
        }
        val r = 7f
        for (i in 0 until 16) {
            val a = Math.PI * 2 * i / 16
            val mm = Matrix(m).apply { postTranslate((Math.cos(a) * r).toFloat(), (Math.sin(a) * r).toFloat()) }
            cv.drawBitmap(body, mm, sil)
        }
        cv.drawBitmap(body, m, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))

        // the phrase on top: yellow with a dark outline, as big as fits
        val text = phrase(c, item.text) + " " + item.emojis.first()
        val fill = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Hud.YELLOW; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); textAlign = Paint.Align.CENTER; textSize = 76f
        }
        while (fill.measureText(text) > s - 40f && fill.textSize > 24f) fill.textSize -= 2f
        val line = TextPaint(fill).apply { style = Paint.Style.STROKE; strokeWidth = 12f; strokeJoin = Paint.Join.ROUND; color = Hud.INK }
        val y = textH - 28f
        cv.drawText(text, s / 2f, y, line)
        cv.drawText(text, s / 2f, y, fill)
        return out
    }

    private fun webp(b: Bitmap, q: Int): ByteArray {
        val o = ByteArrayOutputStream()
        @Suppress("DEPRECATION")
        val fmt = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
        b.compress(fmt, q, o)
        return o.toByteArray()
    }

    /** The sticker's WebP under WhatsApp's 100 KB, or null if even the lowest quality is too big. */
    fun encode(b: Bitmap): ByteArray? {
        for (q in StickerSpec.QUALITIES) {
            val bytes = webp(b, q)
            if (bytes.size <= StickerSpec.MAX_STICKER_BYTES) return bytes
        }
        return null
    }

    /** Draws the pack into the app's folder; true when every sticker and the tray icon were written. */
    fun build(c: Context): Boolean = runCatching {
        if (!StickerSpec.valid()) return false
        val body = CapriArt.body(c).bitmap
        for (item in StickerSpec.ITEMS) {
            val bmp = render(c, body, item)
            val bytes = encode(bmp)
            bmp.recycle()
            file(c, item.file).writeBytes(bytes ?: return false)
        }
        val tray = Bitmap.createBitmap(StickerSpec.TRAY, StickerSpec.TRAY, Bitmap.Config.ARGB_8888)
        val cv = Canvas(tray)
        val face = Bitmap.createBitmap(body, 0, 0, body.width, body.height * 3 / 10)
        val k = minOf(StickerSpec.TRAY.toFloat() / face.width, StickerSpec.TRAY.toFloat() / face.height)
        cv.drawBitmap(face, Matrix().apply { postScale(k, k); postTranslate((StickerSpec.TRAY - face.width * k) / 2f, 0f) }, Paint(Paint.FILTER_BITMAP_FLAG))
        val png = ByteArrayOutputStream().also { tray.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        if (png.size > StickerSpec.MAX_TRAY_BYTES) return false
        file(c, TRAY_FILE).writeBytes(png)
        true
    }.getOrDefault(false)

    fun ready(c: Context) = StickerSpec.ITEMS.all { file(c, it.file).isFile } && file(c, TRAY_FILE).isFile
}
