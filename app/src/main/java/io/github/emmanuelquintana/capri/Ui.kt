package io.github.emmanuelquintana.capri

import android.animation.ValueAnimator
import android.app.Activity
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.animation.DecelerateInterpolator
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

/**
 * The pieces of her HUD the app's screens are made of (MainActivity, OnboardingActivity): her
 * fonts, plates, buttons, fields, the icons of the pill bar, and the way things arrive on screen
 * (typed out letter by letter, glitched in).
 */
class Ui(private val a: Activity) {
    val head: Typeface = a.resources.getFont(R.font.chakrapetch_bold)
    val body: Typeface = a.resources.getFont(R.font.chakrapetch_semibold)
    val mono: Typeface = a.resources.getFont(R.font.jetbrains_mono)
    private val density = a.resources.displayMetrics.density
    private val main = Handler(Looper.getMainLooper())

    fun dp(v: Float) = v * density
    fun dpi(v: Int) = (v * density).toInt()

    fun text(t: CharSequence, size: Float, color: Int, face: Typeface = body) = TextView(a).apply {
        text = t
        textSize = size
        setTextColor(color)
        typeface = face
    }

    /** A line icon as a drawable, for a text view's compound drawable or an ImageSpan (the glyphs that were icons). */
    fun glyph(kind: String, color: Int, size: Float = 18f): Icon = Icon(kind, color).apply {
        px = dp(size).toInt()
        setBounds(0, 0, px, px)
    }

    /** An icon-only button: no text, the line icon as its drawable (her camera, clip, search, send...), in the middle of the box. */
    fun iconText(kind: String, color: Int, size: Float = 18f): TextView = IconBox(a).apply {
        textSize = 18f
        setTextColor(color)
        typeface = head
        setCompoundDrawables(glyph(kind, color, size), null, null, null)
    }

    /**
     * A TextView whose icon (its compound drawable, which keeps its size) is drawn in the middle of the box:
     * a compound drawable with no text sits at the left edge of a fixed-size box.
     */
    class IconBox(c: Activity) : TextView(c) {
        override fun onDraw(canvas: Canvas) {
            val icon = compoundDrawables[0] ?: return
            val w = icon.intrinsicWidth
            val h = icon.intrinsicHeight
            val l = paddingLeft + (width - paddingLeft - paddingRight - w) / 2
            val t = paddingTop + (height - paddingTop - paddingBottom - h) / 2
            icon.setBounds(l, t, l + w, t + h)
            icon.draw(canvas)
        }
    }

    /** "// SECTION" in cyan mono, the way her panels label things. */
    fun label(t: String, color: Int = Hud.GREEN) = text("// " + t.uppercase(), 12f, color, mono).apply { letterSpacing = 0.12f }

    fun col(pad: Int = 0) = LinearLayout(a).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dpi(pad), dpi(pad), dpi(pad), dpi(pad))
    }

    fun row() = LinearLayout(a).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }

    fun block(top: Int = 0) = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dpi(top) }

    /** A plate: ink inside, a thin frame, the top right corner cut. */
    fun plate(frame: Int = Hud.LINE_STRONG, fill: Int = Hud.INK_2, echo: Int = 0) =
        Hud.Plate(fill, frame, echo, cut = dp(10f), stroke = dp(1f), offset = dp(4f))

    fun card(frame: Int = Hud.LINE_STRONG, echo: Int = 0) = col().apply {
        background = plate(frame, echo = echo)
        setPadding(dpi(14), dpi(12), dpi(14 + if (echo != 0) 4 else 0), dpi(14 + if (echo != 0) 4 else 0))
    }

    /** Her buttons: yellow (the main one, her red behind it), her green, or outlined. */
    fun button(t: String, kind: Kind = Kind.MAIN, onTap: () -> Unit) = text(t.uppercase(), if (kind == Kind.MAIN) 17f else 13f, Hud.INK, if (kind == Kind.MAIN) head else mono).apply {
        gravity = Gravity.CENTER
        letterSpacing = 0.08f
        isClickable = true
        when (kind) {
            Kind.MAIN -> {
                background = Hud.Plate(Hud.YELLOW, Hud.MANE, Hud.MANE, cut = dp(14f), stroke = 0f, offset = dp(5f))
                setPadding(0, dpi(14), dpi(5), dpi(19))
            }
            Kind.GREEN -> {
                background = Hud.Plate(Hud.GREEN, Hud.YELLOW, cut = dp(8f), stroke = 0f, offset = 0f)
                setPadding(dpi(12), dpi(10), dpi(12), dpi(10))
            }
            Kind.LINE -> {
                setTextColor(Hud.YELLOW)
                background = Hud.Plate(Hud.INK, Hud.YELLOW, cut = dp(8f), stroke = dp(1f), offset = 0f)
                setPadding(dpi(12), dpi(10), dpi(12), dpi(10))
            }
        }
        setOnClickListener { onTap() }
    }

    enum class Kind { MAIN, GREEN, LINE }

    /** The status and navigation bars' heights (and the keyboard's), as they change: Android 15 draws apps under them. */
    fun underSystemBars(root: View, apply: (top: Int, bottom: Int) -> Unit) {
        root.setOnApplyWindowInsetsListener { v, insets ->
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                val bars = insets.getInsets(android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.displayCutout())
                val ime = insets.getInsets(android.view.WindowInsets.Type.ime())
                apply(bars.top, maxOf(bars.bottom, ime.bottom)) // the keyboard too, when it's up
            } else {
                @Suppress("DEPRECATION")
                apply(insets.systemWindowInsetTop, insets.systemWindowInsetBottom)
            }
            insets
        }
        root.requestApplyInsets()
    }

    /** A line to type into, in her style: a yellow underline, mono, a tag. */
    fun field(hint: String, secret: Boolean = false) = EditText(a).apply {
        this.hint = hint
        setHintTextColor(Hud.PAPER_3)
        setTextColor(Hud.PAPER)
        typeface = body
        textSize = 17f
        isSingleLine = true
        inputType = if (secret) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
        background = Underline()
        setPadding(dpi(4), dpi(10), dpi(4), dpi(12))
    }

    /**
     * (1.12.3, Emma: "que en todos los lados donde ingrese keys o id de modelos tenga el botón de pegar")
     * the line and a «Pegar» beside it: what you copied goes straight in (some keyboards make a long
     * key hard to paste). Spaces and line breaks a copy drags along are dropped: keys and ids have none.
     */
    fun withPaste(field: EditText): View = row().apply {
        addView(field, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        addView(button(a.getString(R.string.paste), Kind.LINE) {
            val text = clipboard().replace(Regex("\\s+"), "")
            if (text.isEmpty()) android.widget.Toast.makeText(a, R.string.ai_paste_none, android.widget.Toast.LENGTH_SHORT).show()
            else {
                field.setText(text)
                field.setSelection(text.length)
            }
        }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = dpi(8) })
    }

    private fun clipboard(): String = runCatching {
        val clip = a.getSystemService(android.content.ClipboardManager::class.java)?.primaryClip
        clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(a)?.toString()
    }.getOrNull().orEmpty()

    private inner class Underline : Drawable() {
        private val p = Paint().apply { color = Hud.YELLOW }
        override fun draw(c: Canvas) {
            c.drawRect(bounds.left.toFloat(), bounds.bottom - dp(2f), bounds.right.toFloat(), bounds.bottom.toFloat(), p)
        }
        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.TRANSLUCENT
    }

    fun face(name: String): Bitmap? = runCatching {
        val file = if (name == "grin") "capri-face.png" else "face-$name.png"
        a.assets.open("capri/assets/capri/$file").use { BitmapFactory.decodeStream(it) }
    }.getOrNull()

    // ---------- arriving on screen ----------

    /** Her line typed out a letter at a time, as on her panel. */
    fun type(view: TextView, line: CharSequence, step: Long = 22, done: () -> Unit = {}) {
        view.tag = line
        var i = 0
        view.text = ""
        val tick = object : Runnable {
            override fun run() {
                if (view.tag !== line) return // another line took its place
                i = minOf(line.length, i + 1)
                view.text = line.subSequence(0, i)
                if (i < line.length) main.postDelayed(this, step) else done()
            }
        }
        main.postDelayed(tick, step)
    }

    /** In with a glitch: a jolt sideways, flickering, then still. */
    fun glitchIn(v: View, delay: Long = 0) {
        v.alpha = 0f
        v.translationX = dp(18f)
        v.animate().setStartDelay(delay).setDuration(320).alpha(1f).translationX(0f)
            .setInterpolator(GlitchInterpolator()).start()
    }

    /** A page in: a short glide, drawn once into a GPU layer for its length (switching tabs). */
    fun slideIn(v: View) {
        v.animate().cancel()
        v.alpha = 0f
        v.translationX = dp(12f)
        v.animate().setStartDelay(0).setDuration(180).alpha(1f).translationX(0f)
            .setInterpolator(DecelerateInterpolator(1.8f)).withLayer().start()
    }

    /** Steps instead of a glide (her panels' steps(3)), with a kick back near the end. */
    private class GlitchInterpolator : android.animation.TimeInterpolator {
        private val d = DecelerateInterpolator(1.6f)
        override fun getInterpolation(t: Float): Float {
            val s = (kotlin.math.floor(t * 6) / 6).toFloat()
            val k = d.getInterpolation(s)
            return if (t in 0.62f..0.74f) k * 1.08f else k
        }
    }

    /** A bar that fills, for her boot. */
    fun fill(bar: Bar, ms: Long, done: () -> Unit) {
        ValueAnimator.ofFloat(0f, 1f).apply {
            duration = ms
            addUpdateListener { bar.k = it.animatedValue as Float }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: android.animation.Animator) = done()
            })
            start()
        }
    }

    class Bar(private val color: Int, private val back: Int) : Drawable() {
        private val p = Paint()
        var k = 0f
            set(v) { field = v; invalidateSelf() }

        override fun draw(c: Canvas) {
            val b = bounds
            p.color = back
            c.drawRect(b, p)
            p.color = color
            // in segments, like her ticker
            val seg = b.height() * 1.4f
            var x = b.left.toFloat()
            val end = b.left + b.width() * k
            while (x < end) {
                c.drawRect(x, b.top.toFloat(), minOf(x + seg * 0.8f, end), b.bottom.toFloat(), p)
                x += seg
            }
        }

        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.TRANSLUCENT
    }

    // ---------- the pill bar's icons ----------

    /** Drawn, not from a font: a spark (what's new), a shield (permissions), sliders (settings), two people (community). */
    class Icon(private val kind: String, var color: Int) : Drawable() {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        private val path = Path()

        /** Its size in pixels when it's a compound drawable (the bar's icons take their view's size instead). */
        var px = -1
        override fun getIntrinsicWidth() = px
        override fun getIntrinsicHeight() = px

        /** The line icons of icons-spec.md: drawn on a 24-unit grid, a thin round stroke, no fill (the help dot aside). */
        private val grid = setOf(
            "camera", "clip", "search", "clapper", "help", "send", "mic", "plus", "close", "check",
            "pin", "edit", "trash", "folder", "heart", "sparkle", "bell")

        override fun draw(c: Canvas) {
            val b = RectF(bounds)
            if (kind in grid) { drawGrid(c, b); return }
            val s = minOf(b.width(), b.height())
            val cx = b.centerX()
            val cy = b.centerY()
            p.color = color
            path.reset()
            when (kind) {
                "spark" -> {
                    p.style = Paint.Style.FILL
                    val r = s * 0.46f
                    val w = s * 0.13f
                    path.moveTo(cx, cy - r); path.lineTo(cx + w, cy - w); path.lineTo(cx + r, cy)
                    path.lineTo(cx + w, cy + w); path.lineTo(cx, cy + r); path.lineTo(cx - w, cy + w)
                    path.lineTo(cx - r, cy); path.lineTo(cx - w, cy - w); path.close()
                    c.drawPath(path, p)
                    c.drawCircle(cx + r * 0.78f, cy - r * 0.78f, s * 0.07f, p)
                }
                "shield" -> {
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.1f
                    p.strokeJoin = Paint.Join.MITER
                    val w = s * 0.36f
                    path.moveTo(cx, cy - s * 0.44f)
                    path.lineTo(cx + w, cy - s * 0.3f); path.lineTo(cx + w, cy + s * 0.02f)
                    path.lineTo(cx, cy + s * 0.44f); path.lineTo(cx - w, cy + s * 0.02f)
                    path.lineTo(cx - w, cy - s * 0.3f); path.close()
                    c.drawPath(path, p)
                    path.reset()
                    path.moveTo(cx - s * 0.15f, cy); path.lineTo(cx - s * 0.03f, cy + s * 0.12f); path.lineTo(cx + s * 0.17f, cy - s * 0.1f)
                    c.drawPath(path, p)
                }
                "people" -> { // two heads and shoulders: the community
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.09f
                    p.strokeCap = Paint.Cap.ROUND
                    c.drawCircle(cx - s * 0.13f, cy - s * 0.17f, s * 0.15f, p)
                    c.drawArc(cx - s * 0.42f, cy + s * 0.06f, cx + s * 0.16f, cy + s * 0.64f, 200f, 140f, false, p)
                    c.drawCircle(cx + s * 0.2f, cy - s * 0.22f, s * 0.12f, p)
                    c.drawArc(cx + s * 0.02f, cy - s * 0.02f, cx + s * 0.46f, cy + s * 0.42f, 215f, 125f, false, p)
                }
                "person" -> { // one head and shoulders: you
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.1f
                    p.strokeCap = Paint.Cap.ROUND
                    c.drawCircle(cx, cy - s * 0.16f, s * 0.18f, p)
                    c.drawArc(cx - s * 0.36f, cy + s * 0.1f, cx + s * 0.36f, cy + s * 0.74f, 200f, 140f, false, p)
                }
                "chat" -> { // (1.11.0) her chat: a speech bubble with a cut corner and three dots
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.09f
                    p.strokeJoin = Paint.Join.MITER
                    val l = cx - s * 0.42f; val r = cx + s * 0.42f; val t = cy - s * 0.34f; val bt = cy + s * 0.2f
                    path.moveTo(l, t); path.lineTo(r - s * 0.12f, t); path.lineTo(r, t + s * 0.12f); path.lineTo(r, bt)
                    path.lineTo(cx - s * 0.06f, bt); path.lineTo(cx - s * 0.26f, cy + s * 0.42f); path.lineTo(cx - s * 0.24f, bt)
                    path.lineTo(l, bt); path.close()
                    c.drawPath(path, p)
                    p.style = Paint.Style.FILL
                    for (k in -1..1) c.drawCircle(cx + k * s * 0.17f, cy - s * 0.07f, s * 0.055f, p)
                }
                "pad" -> { // (1.11.0) the games: a gamepad
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.09f
                    c.drawRoundRect(cx - s * 0.46f, cy - s * 0.24f, cx + s * 0.46f, cy + s * 0.26f, s * 0.2f, s * 0.2f, p)
                    c.drawLine(cx - s * 0.3f, cy, cx - s * 0.1f, cy, p)
                    c.drawLine(cx - s * 0.2f, cy - s * 0.1f, cx - s * 0.2f, cy + s * 0.1f, p)
                    p.style = Paint.Style.FILL
                    c.drawCircle(cx + s * 0.16f, cy + s * 0.04f, s * 0.055f, p)
                    c.drawCircle(cx + s * 0.29f, cy - s * 0.07f, s * 0.055f, p)
                }
                "hanger" -> { // her wardrobe: a hook and a hanger
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.09f
                    p.strokeCap = Paint.Cap.ROUND
                    p.strokeJoin = Paint.Join.ROUND
                    c.drawArc(cx - s * 0.1f, cy - s * 0.44f, cx + s * 0.1f, cy - s * 0.24f, 180f, 270f, false, p)
                    c.drawLine(cx, cy - s * 0.24f, cx, cy - s * 0.14f, p)
                    path.moveTo(cx, cy - s * 0.14f)
                    path.lineTo(cx + s * 0.44f, cy + s * 0.2f); path.lineTo(cx - s * 0.44f, cy + s * 0.2f); path.close()
                    c.drawPath(path, p)
                }
                "terminal" -> { // (1.12.0) her commands: a screen with a prompt ">_"
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.09f
                    p.strokeCap = Paint.Cap.SQUARE
                    p.strokeJoin = Paint.Join.MITER
                    c.drawRect(cx - s * 0.44f, cy - s * 0.34f, cx + s * 0.44f, cy + s * 0.34f, p)
                    path.moveTo(cx - s * 0.26f, cy - s * 0.14f); path.lineTo(cx - s * 0.08f, cy); path.lineTo(cx - s * 0.26f, cy + s * 0.14f)
                    c.drawPath(path, p)
                    c.drawLine(cx + s * 0.02f, cy + s * 0.16f, cx + s * 0.26f, cy + s * 0.16f, p)
                }
                "moon" -> { // (1.12.0) her functions (sleep, your classes, her care): a crescent and a star
                    p.style = Paint.Style.FILL
                    path.addCircle(cx - s * 0.04f, cy + s * 0.02f, s * 0.38f, Path.Direction.CW)
                    val cut = Path().apply { addCircle(cx + s * 0.14f, cy - s * 0.12f, s * 0.32f, Path.Direction.CW) }
                    path.op(cut, Path.Op.DIFFERENCE)
                    c.drawPath(path, p)
                    c.drawCircle(cx + s * 0.3f, cy + s * 0.2f, s * 0.06f, p)
                }
                "globe" -> { // (1.11.0) language and her AI: a globe
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.08f
                    val r = s * 0.42f
                    c.drawCircle(cx, cy, r, p)
                    c.drawOval(cx - r * 0.45f, cy - r, cx + r * 0.45f, cy + r, p)
                    c.drawLine(cx - r, cy, cx + r, cy, p)
                }
                "eye" -> { // (1.11.0) what she sees and her modes: an eye
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.08f
                    p.strokeJoin = Paint.Join.MITER
                    val w = s * 0.46f
                    path.moveTo(cx - w, cy); path.quadTo(cx, cy - s * 0.52f, cx + w, cy); path.quadTo(cx, cy + s * 0.52f, cx - w, cy); path.close()
                    c.drawPath(path, p)
                    p.style = Paint.Style.FILL
                    c.drawCircle(cx, cy, s * 0.12f, p)
                }
                "music" -> {
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.08f
                    path.moveTo(cx - s * 0.18f, cy + s * 0.28f)
                    path.lineTo(cx - s * 0.18f, cy - s * 0.30f)
                    path.lineTo(cx + s * 0.32f, cy - s * 0.41f)
                    path.lineTo(cx + s * 0.32f, cy + s * 0.16f)
                    c.drawPath(path, p)
                    p.style = Paint.Style.FILL
                    c.drawOval(cx - s * 0.38f, cy + s * 0.20f, cx - s * 0.14f, cy + s * 0.39f, p)
                    c.drawOval(cx + s * 0.13f, cy + s * 0.08f, cx + s * 0.36f, cy + s * 0.27f, p)
                }
                "phone" -> { // (1.11.0) performance and your phone: a phone
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.08f
                    c.drawRoundRect(cx - s * 0.24f, cy - s * 0.44f, cx + s * 0.24f, cy + s * 0.44f, s * 0.08f, s * 0.08f, p)
                    p.style = Paint.Style.FILL
                    c.drawCircle(cx, cy + s * 0.3f, s * 0.05f, p)
                }
                "home" -> { // (1.14.0) her house: a roof over four walls and a door
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.08f
                    p.strokeJoin = Paint.Join.MITER
                    path.moveTo(cx - s * 0.46f, cy - s * 0.04f); path.lineTo(cx, cy - s * 0.44f); path.lineTo(cx + s * 0.46f, cy - s * 0.04f)
                    c.drawPath(path, p)
                    c.drawRect(cx - s * 0.34f, cy - s * 0.04f, cx + s * 0.34f, cy + s * 0.42f, p)
                    c.drawRect(cx - s * 0.09f, cy + s * 0.14f, cx + s * 0.09f, cy + s * 0.42f, p)
                }
                "warn" -> { // (1.11.0) report a problem: a warning triangle
                    p.style = Paint.Style.STROKE
                    p.strokeWidth = s * 0.08f
                    p.strokeJoin = Paint.Join.MITER
                    path.moveTo(cx, cy - s * 0.42f); path.lineTo(cx + s * 0.46f, cy + s * 0.38f); path.lineTo(cx - s * 0.46f, cy + s * 0.38f); path.close()
                    c.drawPath(path, p)
                    c.drawLine(cx, cy - s * 0.12f, cx, cy + s * 0.12f, p)
                    p.style = Paint.Style.FILL
                    c.drawCircle(cx, cy + s * 0.25f, s * 0.05f, p)
                }
                else -> { // sliders
                    p.style = Paint.Style.FILL
                    val h = s * 0.08f
                    for ((i, k) in listOf(0.3f, 0.7f, 0.45f).withIndex()) {
                        val y = cy + (i - 1) * s * 0.3f
                        c.drawRect(cx - s * 0.42f, y - h / 2, cx + s * 0.42f, y + h / 2, p)
                        c.drawRect(cx - s * 0.42f + s * 0.84f * k - s * 0.08f, y - s * 0.12f, cx - s * 0.42f + s * 0.84f * k + s * 0.08f, y + s * 0.12f, p)
                    }
                }
            }
        }

        /** A polyline (or closed shape) through the given x, y pairs, in grid units. */
        private fun poly(c: Canvas, close: Boolean, vararg xy: Float) {
            path.reset()
            path.moveTo(xy[0], xy[1])
            for (i in 2 until xy.size step 2) path.lineTo(xy[i], xy[i + 1])
            if (close) path.close()
            c.drawPath(path, p)
        }

        /** The icons-spec drawings: the 24-unit grid scaled to the icon, a round stroke of 0.09 × the side, no fill. */
        private fun drawGrid(c: Canvas, b: RectF) {
            val s = minOf(b.width(), b.height())
            c.save()
            c.translate(b.centerX() - s / 2, b.centerY() - s / 2)
            c.scale(s / 24f, s / 24f)
            p.color = color
            p.style = Paint.Style.STROKE
            p.strokeWidth = 24f * 0.09f
            p.strokeCap = Paint.Cap.ROUND
            p.strokeJoin = Paint.Join.ROUND
            when (kind) {
                "camera" -> {
                    poly(c, true, 4f, 8f, 7f, 8f, 8.5f, 5.5f, 15.5f, 5.5f, 17f, 8f, 20f, 8f, 20f, 19f, 4f, 19f)
                    c.drawCircle(12f, 13f, 3.2f, p)
                }
                "clip" -> {
                    path.reset()
                    path.moveTo(20f, 11.5f)
                    path.lineTo(12.2f, 19.3f)
                    path.arcTo(RectF(4.475f, 11.575f, 13.525f, 20.625f), 45f, 180f, false)
                    path.lineTo(13.8f, 4.9f)
                    path.arcTo(RectF(12.91f, 4.01f, 18.99f, 10.09f), 225f, 180f, false)
                    path.lineTo(10.1f, 17.2f)
                    path.arcTo(RectF(7.7f, 14.5f, 10.7f, 17.5f), 53f, 164f, false)
                    path.lineTo(15.1f, 8f)
                    c.drawPath(path, p)
                }
                "search" -> {
                    c.drawCircle(10.5f, 10.5f, 5.5f, p)
                    poly(c, false, 14.6f, 14.6f, 20f, 20f)
                }
                "clapper" -> {
                    poly(c, true, 4f, 10f, 20f, 10f, 20f, 19f, 4f, 19f)
                    poly(c, false, 4f, 10f, 5.5f, 5.5f, 20f, 8f, 19.6f, 10f)
                    poly(c, false, 8.7f, 6.3f, 10.7f, 9.8f)
                    poly(c, false, 13.4f, 7.1f, 15.4f, 10.4f)
                }
                "help" -> {
                    c.drawCircle(12f, 12f, 8.5f, p)
                    path.reset()
                    path.moveTo(9.6f, 9.7f)
                    path.arcTo(RectF(9.6f, 7.16f, 14.6f, 12.16f), 179f, 245f, false)
                    path.cubicTo(12.4f, 12.4f, 12f, 12.9f, 12f, 13.9f)
                    c.drawPath(path, p)
                    p.style = Paint.Style.FILL // the dot is the one filled piece
                    c.drawCircle(12f, 17f, 0.7f, p)
                }
                "send" -> {
                    poly(c, true, 4f, 12f, 20f, 4f, 15.5f, 20f, 11.5f, 13.5f)
                    poly(c, false, 11.5f, 13.5f, 20f, 4f)
                }
                "mic" -> {
                    c.drawRoundRect(9f, 3.5f, 15f, 13.5f, 3f, 3f, p)
                    path.reset()
                    path.moveTo(5.5f, 11.5f)
                    path.arcTo(RectF(5.5f, 5f, 18.5f, 18f), 180f, -180f, false)
                    c.drawPath(path, p)
                    poly(c, false, 12f, 18f, 12f, 21f)
                    poly(c, false, 9f, 21f, 15f, 21f)
                }
                "plus" -> {
                    poly(c, false, 12f, 5f, 12f, 19f)
                    poly(c, false, 5f, 12f, 19f, 12f)
                }
                "close" -> {
                    poly(c, false, 6f, 6f, 18f, 18f)
                    poly(c, false, 18f, 6f, 6f, 18f)
                }
                "check" -> poly(c, false, 5f, 12.5f, 9.5f, 17f, 19f, 7.5f)
                "pin" -> {
                    poly(c, true, 9f, 4f, 15f, 4f, 14f, 10f, 17f, 13f, 7f, 13f, 10f, 10f)
                    poly(c, false, 12f, 13f, 12f, 20f)
                }
                "edit" -> poly(c, true, 4f, 20f, 5f, 16f, 16f, 5f, 19f, 8f, 8f, 19f)
                "trash" -> {
                    poly(c, false, 5f, 7f, 19f, 7f)
                    poly(c, false, 9f, 7f, 9f, 4.5f, 15f, 4.5f, 15f, 7f)
                    poly(c, false, 7f, 7f, 8f, 20f, 16f, 20f, 17f, 7f)
                }
                "folder" -> poly(c, true, 3.5f, 6.5f, 9.5f, 6.5f, 11.5f, 9f, 20.5f, 9f, 20.5f, 19f, 3.5f, 19f)
                "heart" -> {
                    path.reset()
                    path.moveTo(12f, 20f)
                    path.cubicTo(12f, 20f, 4f, 14.8f, 4f, 9.5f)
                    path.arcTo(RectF(4f, 5.19f, 12.4f, 13.59f), 178.5f, 156.3f, false)
                    path.arcTo(RectF(11.6f, 5.19f, 20f, 13.59f), 205.2f, 156.3f, false)
                    path.cubicTo(20f, 14.8f, 12f, 20f, 12f, 20f)
                    path.close()
                    c.drawPath(path, p)
                }
                "sparkle" -> poly(c, true, 12f, 3.5f, 13.8f, 10.2f, 20.5f, 12f, 13.8f, 13.8f, 12f, 20.5f, 10.2f, 13.8f, 3.5f, 12f, 10.2f, 10.2f)
                "bell" -> { // outline: the campanita of what's new, and the notifications
                    path.reset()
                    path.moveTo(6f, 16f)
                    path.lineTo(6f, 11f)
                    path.arcTo(RectF(6f, 5f, 18f, 17f), 180f, 180f, false)
                    path.lineTo(18f, 16f)
                    path.lineTo(20f, 18f)
                    path.lineTo(4f, 18f)
                    path.close()
                    c.drawPath(path, p)
                    path.reset()
                    path.moveTo(10f, 20f)
                    path.arcTo(RectF(10f, 18f, 14f, 22f), 180f, -180f, false)
                    c.drawPath(path, p)
                }
            }
            c.restore()
        }

        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.TRANSLUCENT
    }

    /** A capsule (the pill bar and its selected tab). */
    class Pill(private val fill: Int, private val frame: Int, private val stroke: Float) : Drawable() {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        override fun draw(c: Canvas) {
            val r = RectF(bounds)
            r.inset(stroke / 2, stroke / 2)
            val rad = r.height() / 2
            p.style = Paint.Style.FILL
            p.color = fill
            c.drawRoundRect(r, rad, rad, p)
            if (stroke > 0) {
                p.style = Paint.Style.STROKE
                p.strokeWidth = stroke
                p.color = frame
                c.drawRoundRect(r, rad, rad, p)
            }
        }
        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.TRANSLUCENT
    }
}
