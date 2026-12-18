package io.github.emmanuelquintana.capri

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import kotlin.math.sin

/**
 * (1.13.0, Emma: "añade el modo Navidad que decore la app pero sea opcional") Christmas mode's look: snowflakes
 * falling over the app and a string of lights along the top. It never takes a tap, costs one light redraw about
 * 30 times a second only while it's on and on screen, and stands still (flakes where they are, lights lit) when
 * her animations are off (Ajustes › Ella), when the phone's animations are off, or when the phone's animations are off (battery saver only slows it).
 */
class XmasView(context: Context) : View(context) {
    private class Flake(var x: Float, var y: Float, val r: Float, val v: Float, val sway: Float, val phase: Float)

    private val flakes = ArrayList<Flake>()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val wire = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2f; color = Color.argb(150, 90, 100, 110) }
    private val path = Path()
    private val colors = intArrayOf(Hud.RED, Hud.GREEN, Hud.CYAN, Hud.YELLOW)
    private var last = 0L
    var inset = 0 // the status bar's height: the lights hang below it

    init {
        isClickable = false
        isFocusable = false
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
        visibility = GONE
    }

    /** On or off (Ajustes › Ella). Off takes the view away entirely, so nothing draws or wakes. */
    fun enable(on: Boolean) {
        visibility = if (on) VISIBLE else GONE
        if (on) { last = 0L; invalidate() }
    }

    /** Still: no animations asked by her setting, by the phone, or the battery saver. */
    private fun still(): Boolean {
        val motion = Store(context).configString("motion") ?: "auto"
        if (motion == "off" || motion == "reduced") return true
        val scale = runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) }.getOrDefault(1f)
        return scale == 0f
    }

    /** (1.15.10) Battery saver no longer freezes the snow and lights (it looked like a bug): it only slows them to about 12 frames a second. */
    private fun saver(): Boolean = runCatching { context.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true }.getOrDefault(false)

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        flakes.clear()
        val d = resources.displayMetrics.density
        repeat(34) {
            flakes += Flake((Math.random() * w).toFloat(), (Math.random() * h).toFloat(), (1.2f + Math.random().toFloat() * 2.2f) * d,
                (22f + Math.random().toFloat() * 34f) * d, (6f + Math.random().toFloat() * 14f) * d, Math.random().toFloat() * 6.28f)
        }
    }

    override fun onDraw(canvas: Canvas) {
        val now = System.nanoTime()
        val still = still()
        val dt = if (last == 0L || still) 0f else ((now - last) / 1e9f).coerceAtMost(0.12f)
        last = now
        val t = now / 1e9f
        paint.style = Paint.Style.FILL
        for (f in flakes) {
            f.y += f.v * dt
            if (f.y > height + f.r) { f.y = -f.r; f.x = (Math.random() * width).toFloat() }
            val x = f.x + sin(t * 0.8f + f.phase) * f.sway * (if (still) 0f else 1f)
            paint.color = Color.argb(if (f.r > 2.4f * resources.displayMetrics.density) 235 else 170, 255, 255, 255)
            canvas.drawCircle(x, f.y, f.r, paint)
        }
        // the lights: a string that sags between the screen's two sides, bulbs twinkling one after another
        val d = resources.displayMetrics.density
        val top = inset + 2 * d
        val n = 9
        val sag = 14 * d
        path.reset()
        path.moveTo(0f, top)
        path.quadTo(width / 2f, top + sag * 2, width.toFloat(), top)
        canvas.drawPath(path, wire)
        for (i in 0..n) {
            val u = i / n.toFloat()
            val x = u * width
            val y = top + sag * 4 * u * (1 - u) * 1f + 5 * d
            val lit = still || sin(t * 2.2f + i * 0.9f) > -0.35f
            paint.color = colors[i % colors.size]
            paint.alpha = if (lit) 255 else 70
            if (lit) paint.setShadowLayer(8 * d, 0f, 0f, paint.color) else paint.clearShadowLayer()
            canvas.drawCircle(x, y, 3.6f * d, paint)
        }
        paint.clearShadowLayer()
        if (!still) postInvalidateDelayed(if (saver()) 80 else 33)
    }
}
