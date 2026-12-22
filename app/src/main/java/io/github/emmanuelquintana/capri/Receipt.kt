package io.github.emmanuelquintana.capri

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.MlKitException
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * (1.17.0) «Foto del ticket» (receipt.js): the words on a receipt photo, read ON THE PHONE by ML Kit's text reader through Google Play
 * services (the unbundled one: its model is NOT inside the app, Play services keeps it, and it reads offline once it has it). The
 * photo comes from her page as base64 and is read from memory; it is never written anywhere and nothing is sent by the app.
 * Answer: { ok: true, boxes: [{ text, left, top, right, bottom }] } (her page groups them into printed rows),
 * or { ok: false, code: "unavailable" } when this phone has no reader (no Play services, or its model can't be fetched yet:
 * receipt.js then offers her AI, with the photo leaving only if the person says yes each time) / "error".
 * The Latin-alphabet reader: Spanish, English, French, Portuguese, German, Italian and Vietnamese receipts; other scripts come back
 * with little text, and she says so.
 */
object Receipt {
    private const val MAX_SIDE = 2600
    private const val TRIES = 4

    fun read(b64: String): JSONObject {
        val bytes = runCatching { Base64.decode(b64, Base64.DEFAULT) }.getOrNull()
        if (bytes == null || bytes.isEmpty()) return fail("error")
        val bmp = decode(bytes) ?: return fail("error")
        val recognizer = runCatching { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }.getOrNull() ?: return fail("unavailable")
        try {
            var last: Throwable? = null
            for (attempt in 0 until TRIES) {
                try {
                    val text = Tasks.await(recognizer.process(InputImage.fromBitmap(bmp, 0)), 40, TimeUnit.SECONDS)
                    val boxes = JSONArray()
                    for (block in text.textBlocks) for (line in block.lines) {
                        val r = line.boundingBox ?: continue
                        if (line.text.isBlank()) continue
                        boxes.put(JSONObject().put("text", line.text).put("left", r.left).put("top", r.top).put("right", r.right).put("bottom", r.bottom))
                    }
                    return JSONObject().put("ok", true).put("boxes", boxes)
                } catch (e: Exception) {
                    last = e
                    // the model is fetched by Play services the first time: a few seconds, then it reads; any other failure is final
                    val code = ((e.cause as? MlKitException) ?: (e as? MlKitException))?.errorCode
                    if (code != MlKitException.UNAVAILABLE || attempt == TRIES - 1) break
                    Thread.sleep(3000)
                }
            }
            Diag.add("W", "receipt: ${last?.javaClass?.simpleName} ${last?.message?.take(120)}")
            return fail("unavailable")
        } finally {
            runCatching { recognizer.close() }
            bmp.recycle()
        }
    }

    private fun fail(code: String) = JSONObject().put("ok", false).put("code", code)

    /** The photo as a bitmap no bigger than MAX_SIDE (a receipt photo from a phone camera is 12 MP: its text reads as well at 2600 px). */
    private fun decode(bytes: ByteArray): Bitmap? = runCatching {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > MAX_SIDE) sample *= 2
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
    }.getOrNull()
}
