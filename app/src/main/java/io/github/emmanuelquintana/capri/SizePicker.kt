package io.github.emmanuelquintana.capri

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.LinearLayout
import android.widget.ScrollView

/**
 * (1.17) The numbers of Capri's size, with no Android types in them (the JVM tests run them): the five sizes
 * (the same values as the Ajustes row) and how big she is on a screen.
 */
object SizeMath {
    val VALUES = listOf(0.35, 0.45, 0.6, 0.8, 1.0)

    /** The option closest to [scale]. On a tie the smaller one: the list is read in ascending order and only a strictly closer one replaces it. */
    fun nearest(scale: Double): Double {
        var best = VALUES[0]
        for (v in VALUES) if (Math.abs(v - scale) < Math.abs(best - scale)) best = v
        return best
    }

    /** Her height on the screen: 420 css px at [scale], as a share of a screen [screenHeightDp] tall, from 5% to 100%. */
    fun heightFraction(scale: Double, screenHeightDp: Double): Double = (420.0 * scale / screenHeightDp).coerceIn(0.05, 1.0)

    fun sameSize(a: Double, b: Double): Boolean = Math.abs(a - b) < 0.02
}

/**
 * (1.17) Her size, picked once: in the first-run welcome (a page) and in the startup popup of whoever updates.
 * A preview of the phone's screen with her at the size chosen, and the five sizes to tap. Nothing is saved here:
 * the caller saves the value it is handed.
 */
object SizePicker {
    /** The five labels (the strings size_xs..size_xl) with their sizes, from the smallest. */
    val OPTIONS: List<Pair<Int, Double>> = listOf(R.string.size_xs, R.string.size_s, R.string.size_m, R.string.size_l, R.string.size_xl)
        .zip(SizeMath.VALUES)

    fun nearest(scale: Double): Double = SizeMath.nearest(scale)
    fun heightFraction(scale: Double, screenHeightDp: Double): Double = SizeMath.heightFraction(scale, screenHeightDp)
    fun sameSize(a: Double, b: Double): Boolean = SizeMath.sameSize(a, b)

    private const val PREFS = "app"
    private const val ASKED = "sizeAsked"

    fun asked(ctx: Context): Boolean = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(ASKED, false)

    fun markAsked(ctx: Context) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(ASKED, true).apply()
    }

    fun due(ctx: Context): Boolean = !asked(ctx)

    /**
     * The picker: the screen preview, a caption, the five sizes in a row (the one nearest to [initial] marked), and,
     * with [showNow], the line «Right now» with the size that is saved. A tap marks it, moves the preview and calls [onPick].
     */
    fun build(ctx: Context, ui: Ui, initial: Double, showNow: Boolean = false, onPick: (Double) -> Unit): LinearLayout {
        val col = ui.col()
        val start = nearest(initial)
        var selected = start
        val dm = ctx.resources.displayMetrics
        // the frame is a phone screen: 200 dp tall, as wide as this screen's proportions
        val frameH = ui.dpi(200)
        val frameW = (frameH.toDouble() * dm.widthPixels / dm.heightPixels).toInt()
        val preview = PreviewView(ctx).apply { scale = start }
        col.addView(preview, LinearLayout.LayoutParams(frameW, frameH).apply { gravity = Gravity.CENTER_HORIZONTAL })
        col.addView(ui.text(ctx.getString(R.string.size_pick_hint), 12f, Hud.PAPER_3, ui.body), ui.block(8))

        // the same buttons as the Ajustes choices (choiceText), drawn here on their own
        val row = ui.row()
        val buttons = OPTIONS.map { (label, value) ->
            ui.text(ctx.getString(label).uppercase(), 11f, Hud.PAPER, ui.mono).apply {
                gravity = Gravity.CENTER
                letterSpacing = 0.02f
                // one line, equally tall: a long word shrinks instead of breaking in two, so it fits a 320 dp phone
                maxLines = 1
                ellipsize = null
                // (auto-size text is Android 8+; Android 7 keeps the smallest size, so a long word still fits one line)
                if (android.os.Build.VERSION.SDK_INT >= 26) setAutoSizeTextTypeUniformWithConfiguration(8, 11, 1, android.util.TypedValue.COMPLEX_UNIT_SP) else textSize = 9f
                minHeight = ui.dpi(40)
                isClickable = true
                setPadding(ui.dpi(4), ui.dpi(10), ui.dpi(4), ui.dpi(10))
            } to value
        }
        for ((b, _) in buttons) row.addView(b, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(4) })
        val redraw = {
            for ((b, v) in buttons) {
                val on = sameSize(selected, v)
                b.setTextColor(if (on) Hud.INK else Hud.PAPER_2)
                b.background = if (on) Hud.Plate(Hud.GREEN, 0, cut = ui.dp(6f), stroke = 0f, offset = 0f)
                else Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            }
        }
        for ((b, v) in buttons) {
            b.setOnClickListener {
                selected = v
                preview.scale = v
                redraw()
                onPick(v)
            }
        }
        redraw()
        col.addView(row, ui.block(8))

        if (showNow) {
            val nowLabel = OPTIONS.first { sameSize(it.second, start) }.first
            col.addView(ui.text(ctx.getString(R.string.size_pick_now, ctx.getString(nowLabel)), 12f, Hud.YELLOW, ui.mono), ui.block(8))
        }
        return col
    }
}

/**
 * The phone's screen (a rounded frame, 200 dp tall) with her inside, bottom-center, at [scale]'s height.
 * Her picture is decoded once, as Ui.face() does; the frame clips her when she is wider than it.
 */
private class PreviewView(ctx: Context) : View(ctx) {
    private val density = ctx.resources.displayMetrics.density
    private val screenHeightDp: Double = ctx.resources.displayMetrics.heightPixels / density.toDouble()
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Hud.INK_2; style = Paint.Style.FILL }
    private val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Hud.LINE_STRONG; style = Paint.Style.STROKE; strokeWidth = density * 2f }
    private val picPaint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val box = RectF()
    private val figure = RectF()
    private val face: Bitmap? = runCatching {
        ctx.assets.open("capri/assets/capri/capri-full.png").use { BitmapFactory.decodeStream(it) }
    }.getOrNull()

    /** Her size (one of the five); setting it draws her again. */
    var scale: Double = 0.6
        set(value) {
            field = value
            invalidate()
        }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        val radius = density * 14f
        box.set(1f, 1f, w - 1f, h - 1f)
        canvas.drawRoundRect(box, radius, radius, fill)
        val bmp = face
        if (bmp != null && bmp.height > 0) {
            val ph = h * SizePicker.heightFraction(scale, screenHeightDp).toFloat()
            val pw = ph * bmp.width / bmp.height
            figure.set((w - pw) / 2f, h - ph, (w + pw) / 2f, h)
            canvas.save()
            canvas.clipRect(box)
            canvas.drawBitmap(bmp, null, figure, picPaint)
            canvas.restore()
        }
        canvas.drawRoundRect(box, radius, radius, edge)
    }
}

/**
 * (1.17) A ScrollView that is never taller than [maxH] (the startup popup on a small screen): it scrolls instead of
 * running off the bottom. An exact height is kept as it is.
 */
internal class MaxHeightScroll(ctx: Context, private val maxH: Int) : ScrollView(ctx) {
    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val mode = View.MeasureSpec.getMode(heightMeasureSpec)
        val size = View.MeasureSpec.getSize(heightMeasureSpec)
        val spec = if (mode == View.MeasureSpec.EXACTLY) heightMeasureSpec
        else View.MeasureSpec.makeMeasureSpec(if (mode == View.MeasureSpec.UNSPECIFIED) maxH else minOf(size, maxH), View.MeasureSpec.AT_MOST)
        super.onMeasure(widthMeasureSpec, spec)
    }
}
