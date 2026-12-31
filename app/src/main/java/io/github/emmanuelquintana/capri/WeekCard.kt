package io.github.emmanuelquintana.capri

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.text.TextPaint
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * (1.17) «Tu semana» as a picture to share (1080 × 1920): what you and Capri did together in the last 7 days
 * (counts only), her mood now and the skin she wears. Nothing private goes on it: no chat text, no names, no
 * contacts. It's drawn here with Canvas, from numbers this phone already keeps (Recap's per-day counters,
 * Weekly's sums, Store's feelings and look).
 */
object WeekCard {
    class Data(
        val messages: Int, val voice: Int, val games: Int, val music: Int, val pets: Int,
        val focusMin: Int, val activeDays: Int, val streak: Int,
        val mood: String, val skin: String,
    )

    /** The numbers of the card, as they are on this phone now. */
    fun data(c: Context): Data {
        val w = Weekly.compute(c)
        val st = Store(c)
        fun feel(k: String, def: Int) = st.configObject("feelingsState")?.optDouble(k, def.toDouble()) ?: def.toDouble()
        val moods = listOf("joy" to feel("joy", 60), "anger" to feel("anger", 0), "sad" to feel("sad", 0), "bored" to feel("bored", 20))
        val mood = moods.maxByOrNull { it.second }?.first ?: "joy"
        // chat: the messages' count from the log (its times only), the larger of that and the day counters
        val log = ChatLog.all(c)
        val since = System.currentTimeMillis() - 7L * 86_400_000L
        var inLog = 0
        for (i in 0 until log.length()) if ((log.optJSONObject(i)?.optLong("at", 0L) ?: 0L) >= since) inLog++
        val msgs = maxOf(inLog.toLong(), Recap.weekCount(c, "chat")).toInt()
        return Data(
            messages = msgs,
            voice = Recap.weekCount(c, "voice").toInt(),
            games = Recap.weekCount(c, "games").toInt(),
            music = Recap.weekCount(c, "music").toInt(),
            pets = Recap.weekCount(c, "pets").toInt(),
            focusMin = w.minutes,
            activeDays = w.activeDays,
            streak = w.streakAct,
            mood = mood,
            skin = skinName(c, st),
        )
    }

    private fun skinName(c: Context, st: Store): String {
        val id = st.configObject("look")?.optString("outfit").orEmpty().ifBlank { "default" }
        if (id.startsWith("c-")) return c.getString(R.string.weekcard_skin_community)
        return runCatching {
            val text = c.assets.open("capri/assets/capri/wardrobe/catalog.json").bufferedReader().use { it.readText() }
            val arr = JSONObject(text).getJSONArray("outfits")
            val lang = c.resources.configuration.locales[0].language
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                if (o.optString("id") != id) continue
                val n = o.optJSONObject("n") ?: return@runCatching id
                return@runCatching n.optString(lang).ifBlank { n.optString("en").ifBlank { id } }
            }
            id
        }.getOrDefault(id)
    }

    private fun moodLabel(c: Context, m: String) = c.getString(when (m) {
        "anger" -> R.string.mood_anger
        "sad" -> R.string.mood_sad
        "bored" -> R.string.mood_bored
        else -> R.string.mood_joy
    })

    private fun moodEmoji(m: String) = when (m) { "anger" -> "😤"; "sad" -> "🥺"; "bored" -> "😴"; else -> "💛" }

    /** The card as a bitmap. */
    fun render(c: Context, d: Data): Bitmap {
        val W = 1080
        val H = 1920
        val bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val bg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = android.graphics.LinearGradient(0f, 0f, 0f, H.toFloat(), Hud.INK, Color.rgb(48, 8, 24), android.graphics.Shader.TileMode.CLAMP)
        }
        cv.drawRect(0f, 0f, W.toFloat(), H.toFloat(), bg)

        fun tp(size: Float, color: Int, bold: Boolean = true, mono: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color
            textSize = size
            typeface = if (mono) Typeface.MONOSPACE else Typeface.create(Typeface.DEFAULT, if (bold) Typeface.BOLD else Typeface.NORMAL)
        }
        fun center(t: String, y: Float, p: TextPaint) { p.textAlign = Paint.Align.CENTER; cv.drawText(t, W / 2f, y, p) }
        fun fit(t: String, p: TextPaint, maxW: Float) { while (p.measureText(t) > maxW && p.textSize > 20f) p.textSize -= 2f }

        // a red bar and a yellow one, as the app's own lines
        val line = Paint(Paint.ANTI_ALIAS_FLAG)
        line.color = Hud.MANE; cv.drawRect(60f, 80f, 60f + 220f, 92f, line)
        line.color = Hud.YELLOW; cv.drawRect(W - 60f - 120f, 80f, W - 60f, 92f, line)

        val title = c.getString(R.string.weekcard_head).uppercase()
        val tpTitle = tp(76f, Hud.YELLOW); fit(title, tpTitle, W - 120f); center(title, 210f, tpTitle)
        center(c.getString(R.string.weekcard_sub), 270f, tp(36f, Hud.PAPER_2, false))

        // her, from the app's own picture
        runCatching {
            val face = BitmapFactory.decodeResource(c.resources, R.drawable.capri_sit)
            val h = 560f
            val w = face.width * h / face.height
            cv.drawBitmap(face, null, RectF((W - w) / 2f, 320f, (W + w) / 2f, 320f + h), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
            face.recycle()
        }

        // mood + skin
        val chip = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(60, 255, 255, 255) }
        cv.drawRoundRect(RectF(90f, 910f, W - 90f, 1040f), 24f, 24f, chip)
        val moodText = c.getString(R.string.weekcard_mood, moodLabel(c, d.mood)) + " " + moodEmoji(d.mood)
        val pm = tp(44f, Hud.PAPER); fit(moodText, pm, W - 220f); center(moodText, 990f, pm)
        cv.drawRoundRect(RectF(90f, 1060f, W - 90f, 1190f), 24f, 24f, chip)
        val skinText = c.getString(R.string.weekcard_skin, d.skin)
        val ps = tp(44f, Hud.PAPER); fit(skinText, ps, W - 220f); center(skinText, 1140f, ps)

        // the numbers: a 2-column grid of what you did together
        val cells = listOf(
            d.messages to R.string.weekcard_messages, d.voice to R.string.weekcard_voice,
            d.games to R.string.weekcard_games, d.music to R.string.weekcard_music,
            d.focusMin to R.string.weekcard_focus, d.activeDays to R.string.weekcard_days,
        ).filter { it.first > 0 || it.second == R.string.weekcard_messages }.take(6)
        val colW = (W - 180f - 30f) / 2f
        val cellH = 170f
        cells.forEachIndexed { i, (n, label) ->
            val x = 90f + (i % 2) * (colW + 30f)
            val y = 1230f + (i / 2) * (cellH + 24f)
            val box = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(40, 255, 255, 255) }
            cv.drawRoundRect(RectF(x, y, x + colW, y + cellH), 20f, 20f, box)
            val pn = tp(78f, if (i % 2 == 0) Hud.CYAN else Hud.GREEN); pn.textAlign = Paint.Align.CENTER
            cv.drawText(n.toString(), x + colW / 2f, y + 94f, pn)
            val pl = tp(32f, Hud.PAPER_2, false); fit(c.getString(label), pl, colW - 24f); pl.textAlign = Paint.Align.CENTER
            cv.drawText(c.getString(label), x + colW / 2f, y + 142f, pl)
        }

        if (d.streak > 1) center("🔥 " + c.resources.getQuantityString(R.plurals.weekcard_streak, d.streak, d.streak), 1845f, tp(40f, Hud.YELLOW))
        center("Capri", 1895f, tp(34f, Hud.PAPER_3, true, true))
        return bmp
    }

    fun png(c: Context, d: Data = data(c)): ByteArray {
        val b = render(c, d)
        val out = ByteArrayOutputStream()
        b.compress(Bitmap.CompressFormat.PNG, 100, out)
        b.recycle()
        return out.toByteArray()
    }

    /** The card to the system's share sheet (the text is the message). */
    fun share(c: Context): Boolean = Recap.share(c, "more", png(c), c.getString(R.string.weekcard_text))

    fun save(c: Context): Boolean = Recap.saveImage(c, png(c), "capri-mi-semana.png")
}
