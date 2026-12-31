package io.github.emmanuelquintana.capri

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.media.ExifInterface
import android.net.Uri
import java.io.ByteArrayOutputStream

/**
 * (1.18) «Foto con Capri» and the stickers: her body in the outfit she wears, and a photo with her in it.
 * The camera is the phone's own camera app (an intent), so Capri asks for no camera permission; a photo
 * can also be picked from the gallery. Nothing leaves the phone until you share or save it.
 */
object CapriArt {
    class Body(val bitmap: Bitmap, val community: Boolean)

    private val ID = Regex("^[a-z0-9][a-z0-9-]{0,40}$")

    /**
     * Her body as one of her own outfits. A community skin was drawn by someone else, so it is not put into
     * pictures that leave the phone (photos, stickers): her default look stands in, and [Body.community] tells.
     */
    fun body(c: Context): Body {
        val id = Store(c).configObject("look")?.optString("outfit").orEmpty().ifBlank { "default" }
        val community = id.startsWith("c-")
        val path = if (community || id == "default" || !ID.matches(id)) "capri/assets/capri/capri-full.png"
        else "capri/assets/capri/wardrobe/outfit-$id.png"
        val bmp = runCatching { c.assets.open(path).use { BitmapFactory.decodeStream(it) } }.getOrNull()
            ?: c.assets.open("capri/assets/capri/capri-full.png").use { BitmapFactory.decodeStream(it) }
        return Body(bmp, community)
    }
}

object PhotoCapri {
    /** A photo from a content Uri, turned upright and read no bigger than ~2048 px on its long side. */
    fun load(c: Context, uri: Uri): Bitmap? = runCatching {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        c.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        val opts = BitmapFactory.Options().apply { inSampleSize = PhotoLayout.sampleSize(bounds.outWidth, bounds.outHeight) }
        val raw = c.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) } ?: return null
        val turn = c.contentResolver.openInputStream(uri)?.use { s ->
            when (ExifInterface(s).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        } ?: 0f
        if (turn == 0f) raw else Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postRotate(turn) }, true).also { if (it !== raw) raw.recycle() }
    }.getOrNull()

    /** The photo with her in it; [pos] 0..2 (left, center, right), [size] 0..4, [flip] mirrors her. */
    fun compose(c: Context, photo: Bitmap, pos: Int, size: Int, flip: Boolean): Bitmap {
        val out = photo.copy(Bitmap.Config.ARGB_8888, true)
        val body = CapriArt.body(c).bitmap
        val p = PhotoLayout.place(out.width, out.height, body.width, body.height, pos, size)
        val cv = Canvas(out)
        // a soft shadow under her feet, so she stands on the picture instead of floating over it
        val shadow = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(70, 0, 0, 0) }
        cv.drawOval(RectF(p.left + p.width * 0.12f, p.top + p.height * 0.94f, p.left + p.width * 0.88f, p.top + p.height * 1.02f), shadow)
        val m = Matrix().apply {
            postScale(if (flip) -1f else 1f, 1f, body.width / 2f, 0f)
            postScale(p.width / body.width.toFloat(), p.height / body.height.toFloat())
            postTranslate(p.left.toFloat(), p.top.toFloat())
        }
        cv.drawBitmap(body, m, Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
        return out
    }

    fun jpeg(b: Bitmap): ByteArray = ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, 92, it) }.toByteArray()
}
