package io.github.emmanuelquintana.capri

import android.animation.ValueAnimator
import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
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
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.view.animation.OvershootInterpolator
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * The pieces of her HUD the app's screens are made of (MainActivity, OnboardingActivity): her
 * fonts, plates, buttons, fields, the icons of the pill bar, and the way things arrive on screen
 * (typed out letter by letter, glitched in).
 */
class Ui(private val a: Activity) {
    val head: Typeface = Compat.font(a, R.font.chakrapetch_bold, Typeface.DEFAULT_BOLD)
    val body: Typeface = Compat.font(a, R.font.chakrapetch_semibold, Typeface.DEFAULT)
    val mono: Typeface = Compat.font(a, R.font.jetbrains_mono, Typeface.MONOSPACE)
    private val density = a.resources.displayMetrics.density
    /** (1.18) «Modo fácil»: every text is bigger and the buttons taller while it is on (Easy.kt). Read once per screen: turning it on restarts the screen. */
    val easy: Boolean = Easy.on(a)
    private val main = Handler(Looper.getMainLooper())

    fun dp(v: Float) = v * density
    fun dpi(v: Int) = (v * density).toInt()

    fun text(t: CharSequence, size: Float, color: Int, face: Typeface = body) = TextView(a).apply {
        text = t
        textSize = Easy.scaled(size, easy)
        setTextColor(color)
        typeface = face
        // (1.17, accesibilidad) a row's «›» / «▸» / «▾» is decoration (the row itself is the button): a screen reader would say
        // «right-pointing angle quotation mark» after every setting
        if (t.length == 1 && t[0] in "›▸▾‹") importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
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
        // (1.17, accesibilidad) an icon with no text is read as a button (its name is the contentDescription each one sets)
        override fun onInitializeAccessibilityNodeInfo(info: android.view.accessibility.AccessibilityNodeInfo) {
            super.onInitializeAccessibilityNodeInfo(info)
            if (isClickable) info.className = android.widget.Button::class.java.name
        }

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
        minimumHeight = dpi(Easy.taller(if (kind == Kind.MAIN) 52 else 44, easy)) // (1.17) a thumb-sized target, even the small outlined ones
        // (1.17, accesibilidad) a screen reader says "button" (it is a text view that draws like one)
        accessibilityDelegate = object : View.AccessibilityDelegate() {
            override fun onInitializeAccessibilityNodeInfo(host: View, info: android.view.accessibility.AccessibilityNodeInfo) {
                super.onInitializeAccessibilityNodeInfo(host, info)
                info.className = android.widget.Button::class.java.name
            }
        }
        setOnClickListener { onTap() }
        press(this) // (1.16) every HUD button sinks a little under the finger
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
                // (1.18.1, Play vitals: the top crash) a field with a length limit keeps less than was pasted
                field.setSelection(clampCursor(text.length, field.text?.length ?: 0))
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

    private val enters = java.util.WeakHashMap<View, ValueAnimator>()
    private val kidAnims = java.util.WeakHashMap<View, ValueAnimator>()

    /**
     * (1.16, Emma: «no me gustaron, deben ser más juice y fluidas… y revisar los modos ultra ligero, ligero») how much the app
     * moves: 2 = everything (springs, the bolt, the blocks one after another), 1 = modo ligero or «reducido» (short glides, no
     * bolt, no stagger), 0 = ultra ligero, her animations off or the phone's animations off (everything is just there).
     * MainActivity sets it from the settings (motionFrom) when it starts, comes back, or a setting changes.
     */
    @Volatile var motionLevel = 2

    fun motionFrom(ctx: android.content.Context): Int {
        if (!Compat.animatorsEnabled(ctx)) return 0
        val mode = Perf.mode(ctx)
        val motion = Store(ctx).configString("motion") ?: "auto"
        if (mode == "ultra" || motion == "off") return 0
        if (motion == "reduced" || Perf.lite(ctx, mode)) return 1
        return 2
    }

    /**
     * (1.16) a tab or a screen comes in from the side it travels from on a spring: it glides 28 dp, settles with a tiny
     * overshoot, fades in during the first part, and its first blocks follow it one after another. Only translation, scale
     * and alpha; a GPU layer only for our own (native) pages, never a WebView's (its first frame in a layer is what stutters).
     */
    fun tabEnter(v: View, fromRight: Boolean) {
        enters.remove(v)?.cancel()
        val level = motionLevel
        if (level == 0) { rest(v); return }
        val native = v is ScrollView
        val span = dp(if (level == 2) 18f else 10f) * (if (fromRight) 1f else -1f) // (1.17) less travel: a page that comes in a little reads smoother than one that flies
        val curve: android.animation.TimeInterpolator = if (level == 2) SPRING_PAGE else DecelerateInterpolator(2f)
        v.alpha = 0f
        v.translationX = span
        if (level == 2) { v.scaleX = 0.99f; v.scaleY = 0.99f }
        if (native) v.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        val anim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = if (level == 2) 320 else 160 // (1.17) under a third of a second: the page is there when the eye arrives
            interpolator = LinearInterpolator()
            addUpdateListener { a ->
                val t = a.animatedFraction
                val k = curve.getInterpolation(t)
                v.translationX = span * (1f - k)
                v.alpha = minOf(1f, t / 0.4f) // in during the first 40%: the glide shows the page, not a ghost of it
                if (level == 2) { val s = 0.99f + 0.01f * minOf(1f, k); v.scaleX = s; v.scaleY = s }
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: android.animation.Animator) = leaveEnter(v)
                override fun onAnimationCancel(animation: android.animation.Animator) = leaveEnter(v)
            })
        }
        enters[v] = anim
        anim.start()
        if (level == 2) stagger(v)
    }

    private fun rest(v: View) {
        v.alpha = 1f
        v.translationX = 0f
        v.scaleX = 1f
        v.scaleY = 1f
    }

    /** The end of a page's entrance: fully in, its layer given back. */
    private fun leaveEnter(v: View) {
        rest(v)
        if (v.layerType != View.LAYER_TYPE_NONE) v.setLayerType(View.LAYER_TYPE_NONE, null)
        enters.remove(v)
    }

    /** (1.16) the first six visible blocks of a native page rise 16 dp one after another (28 ms apart), on a soft spring. */
    private fun stagger(page: View) {
        val col = (page as? ScrollView)?.getChildAt(0) as? LinearLayout ?: return
        val dy = dp(16f)
        var n = 0
        for (k in 0 until col.childCount) {
            if (n >= 6) break
            val c = col.getChildAt(k)
            if (c.visibility != View.VISIBLE) continue
            kidAnims.remove(c)?.cancel()
            c.alpha = 0f
            c.translationY = dy
            val anim = ValueAnimator.ofFloat(0f, 1f).apply {
                startDelay = 40L + 28L * n
                duration = 380
                interpolator = LinearInterpolator()
                addUpdateListener { a ->
                    val t = a.animatedFraction
                    c.alpha = minOf(1f, t / 0.45f)
                    c.translationY = dy * (1f - SPRING_SOFT.getInterpolation(t))
                }
                addListener(object : android.animation.AnimatorListenerAdapter() {
                    override fun onAnimationEnd(animation: android.animation.Animator) = restKid(c)
                    override fun onAnimationCancel(animation: android.animation.Animator) = restKid(c)
                })
            }
            kidAnims[c] = anim
            anim.start()
            n++
        }
    }

    /** A block that came in (or was cut short) rests at full alpha, no offset. */
    private fun restKid(c: View) {
        c.alpha = 1f
        c.translationY = 0f
        kidAnims.remove(c)
    }

    /**
     * (1.16) a press: the view sinks to 95% at once, and when the finger lifts it springs back with a little bounce, plus a soft
     * tap (the phone's own haptics setting decides). Returns false, so the click still happens. Ultra ligero: only the tap.
     */
    fun press(v: View) {
        v.setOnTouchListener { view, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    if (motionLevel > 0) view.animate().scaleX(0.95f).scaleY(0.95f).setDuration(90)
                        .setInterpolator(DecelerateInterpolator(2f)).start()
                    view.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP)
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (motionLevel > 0) view.animate().scaleX(1f).scaleY(1f)
                    .setDuration(if (motionLevel == 2) 420 else 160)
                    .setInterpolator(if (motionLevel == 2) SPRING_BOUNCY else DecelerateInterpolator(2f)).start()
            }
            false
        }
    }

    /**
     * (1.17) a list row's press: a quiet 98% under the finger (no bounce, no tap), back with an ease-out when it lifts.
     * Rows are touched a lot and in a row, so they answer fast and calm; the HUD buttons keep their springy press().
     */
    fun pressRow(v: View) {
        v.setOnTouchListener { view, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> if (motionLevel > 0) view.animate().scaleX(0.98f).scaleY(0.98f).setDuration(80)
                    .setInterpolator(DecelerateInterpolator(2f)).start()
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> if (motionLevel > 0) view.animate().scaleX(1f).scaleY(1f)
                    .setDuration(160).setInterpolator(DecelerateInterpolator(2f)).start()
            }
            false
        }
    }

    /**
     * (1.16) a real spring as an interpolator (a damped oscillation that ends at 1): the fluid, alive feel of the app. damping
     * under 1 overshoots a little (0.5 bouncy, 0.8 soft); omega is how fast it rings over the animation's length.
     */
    class Spring(private val damping: Float, private val omega: Float) : android.animation.TimeInterpolator {
        private val wd = omega * kotlin.math.sqrt(1f - damping * damping)
        override fun getInterpolation(t: Float): Float {
            if (t >= 1f) return 1f
            val e = kotlin.math.exp(-damping * omega * t)
            return 1f - e * (kotlin.math.cos(wd * t) + (damping * omega / wd) * kotlin.math.sin(wd * t))
        }
    }

    companion object {
        val SPRING_PAGE = Spring(0.92f, 14f)   // a page coming in: lands almost without overshoot
        val SPRING_SOFT = Spring(0.78f, 12f)   // pages and blocks: settles with a hint of overshoot
        val SPRING_BOUNCY = Spring(0.5f, 13f)  // a button let go, a tab lifted: a little bounce
        val SPRING_PILL = Spring(0.62f, 12f)   // the bar's yellow capsule travelling between tabs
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
            "pin", "edit", "trash", "folder", "heart", "sparkle", "bell", "more", "call", "hangup")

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
                "more" -> {
                    p.style = Paint.Style.FILL
                    c.drawCircle(5f, 12f, 1.7f, p); c.drawCircle(12f, 12f, 1.7f, p); c.drawCircle(19f, 12f, 1.7f, p)
                    p.style = Paint.Style.STROKE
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
                "call", "hangup" -> { // (1.17) her call button: a handset; the same one laid down (hung up) while in the call
                    if (kind == "hangup") { c.save(); c.rotate(135f, 12f, 12f) }
                    path.reset()
                    path.moveTo(5f, 4f); path.lineTo(8.5f, 4f); path.lineTo(10.1f, 8f); path.lineTo(7.9f, 9.4f)
                    path.cubicTo(9.3f, 12.3f, 11.7f, 14.7f, 14.6f, 16.1f)
                    path.lineTo(16f, 13.9f); path.lineTo(20f, 15.5f); path.lineTo(20f, 19f)
                    path.cubicTo(20f, 20.1f, 19.1f, 21f, 18f, 21f)
                    path.cubicTo(9.7f, 21f, 3f, 14.3f, 3f, 6f)
                    path.cubicTo(3f, 4.9f, 3.9f, 4f, 5f, 4f)
                    path.close()
                    c.drawPath(path, p)
                    if (kind == "hangup") c.restore()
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

    /**
     * (1.16, Emma: «al poner el dedo sobre el menú se alce… dentro del mismo elemento») the pill bar's background: the same
     * capsule as Pill, the yellow indicator on the chosen tab (MainActivity slides it there), a red glow under the item the
     * finger has lifted (inside the bar), and a border that flashes red when the choice changes (flash 0..1).
     */
    class PillBar(private val stroke: Float, private val glowStroke: Float) : Drawable() {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG)
        private val frame = RectF()
        private val ind = RectF()

        /** The indicator's bounds, in the bar's own coordinates (MainActivity moves them while it slides). */
        var indLeft = 0f
            set(v) { field = v; invalidateSelf() }
        var indTop = 0f
            set(v) { field = v; invalidateSelf() }
        var indRight = 0f
            set(v) { field = v; invalidateSelf() }
        var indBottom = 0f
            set(v) { field = v; invalidateSelf() }

        /** The red glow under the lifted item: where it spans, and how strong (0 is none). */
        var glowLeft = 0f
            set(v) { field = v; invalidateSelf() }
        var glowRight = 0f
            set(v) { field = v; invalidateSelf() }
        var glowAlpha = 0f
            set(v) { field = v; invalidateSelf() }

        /** The border's flash, 0..1: the frame goes toward red and a little thicker. */
        var flash = 0f
            set(v) { field = v; invalidateSelf() }

        override fun draw(c: Canvas) {
            frame.set(bounds)
            frame.inset(stroke / 2, stroke / 2)
            val rad = frame.height() / 2
            p.style = Paint.Style.FILL
            p.color = Hud.INK
            c.drawRoundRect(frame, rad, rad, p)
            if (indRight > indLeft) {
                ind.set(indLeft, indTop, indRight, indBottom)
                val ir = minOf(rad, ind.height() / 2)
                p.color = Hud.YELLOW
                c.drawRoundRect(ind, ir, ir, p)
            }
            if (glowAlpha > 0f && glowRight > glowLeft) {
                val y = bounds.bottom - glowStroke * 4f // inside the bar, a little above its bottom edge
                p.style = Paint.Style.STROKE
                p.strokeWidth = glowStroke
                p.strokeCap = Paint.Cap.ROUND
                p.color = Hud.RED
                p.alpha = (255 * glowAlpha).toInt().coerceIn(0, 255)
                c.drawLine(glowLeft, y, glowRight, y, p)
                p.alpha = 255
            }
            // the border: her frame, brightened toward red by the flash
            p.style = Paint.Style.STROKE
            p.strokeWidth = stroke * (1f + 0.6f * flash)
            p.color = mixColor(Hud.MANE, Hud.RED, flash)
            c.drawRoundRect(frame, rad, rad, p)
        }

        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.TRANSLUCENT
    }
}

/** A colour part way from [a] to [b] (t from 0 to 1), with no allocation for the bar's frame on every frame. */
private fun mixColor(a: Int, b: Int, t: Float): Int {
    val r = ((a shr 16) and 0xFF) + ((((b shr 16) and 0xFF) - ((a shr 16) and 0xFF)) * t).toInt()
    val g = ((a shr 8) and 0xFF) + ((((b shr 8) and 0xFF) - ((a shr 8) and 0xFF)) * t).toInt()
    val bl = (a and 0xFF) + ((((b and 0xFF) - (a and 0xFF)) * t).toInt())
    return Color.rgb(r, g, bl)
}

/**
 * (1.16, Emma: «transiciones… rayo rojo») the red bolt that sweeps across the screen when a tab or a screen opens: a
 * zigzag with a yellow echo behind it, a soft glow, and a thin red scan band that crosses once. It never takes a touch
 * and draws nothing when idle; it plays once in 260 ms, from the side it travels from.
 */
class BoltWipe(c: Context) : View(c) {
    private val d = resources.displayMetrics.density
    private val bolt = Path() // the zigzag, built once per size (onSizeChanged), not per frame
    private val red = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND
        strokeWidth = d * 3f; color = Hud.RED
    }
    private val yellow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND
        strokeWidth = d * 2f; color = Hud.YELLOW
    }
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND
        strokeWidth = d * 9f; color = Hud.RED
    }
    private val band = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = Hud.RED }
    private var boltW = 0f
    private var progress = -1f // 0..1 while it plays, -1 when idle
    private var goRight = true
    private var anim: ValueAnimator? = null

    init {
        setWillNotDraw(false) // a view with nothing to paint skips onDraw otherwise
        isClickable = false
        isFocusable = false
    }

    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
        super.onSizeChanged(w, h, ow, oh)
        // five points zigzagging from the top to the bottom, a quarter of the width wide (at least 90 dp)
        boltW = maxOf(d * 90f, w * 0.25f)
        val hh = h.toFloat()
        bolt.reset()
        bolt.moveTo(boltW * 0.2f, 0f)
        bolt.lineTo(boltW * 0.62f, hh * 0.26f)
        bolt.lineTo(boltW * 0.38f, hh * 0.44f)
        bolt.lineTo(boltW * 0.86f, hh * 0.72f)
        bolt.lineTo(boltW * 0.52f, hh)
    }

    override fun onDraw(c: Canvas) {
        val p = progress
        if (p < 0f) return // idle: nothing to draw
        // (1.16, smoother) whole for most of the way, then it fades out over the last 40%
        val a = if (p < 0.6f) 1f else ((1f - p) / 0.4f).coerceIn(0f, 1f)
        // the scan band: thin, crossing from the top to the bottom once
        val bandH = d * 2f
        band.alpha = (255 * 0.3f * a).toInt()
        val by = -bandH + (height + bandH) * p
        c.drawRect(0f, by, width.toFloat(), by + bandH, band)
        // the bolt: from the side it comes from, to the far side, with a motion trail of two fainter copies behind it
        val x0 = if (goRight) -boltW else width.toFloat()
        val x1 = if (goRight) width.toFloat() else -boltW
        val x = x0 + (x1 - x0) * p
        val back = if (goRight) -1f else 1f
        for (k in 2 downTo 1) {
            c.save()
            c.translate(x + back * d * 18f * k, 0f)
            red.alpha = (255 * a * (0.32f / k)).toInt()
            c.drawPath(bolt, red)
            c.restore()
        }
        c.save()
        c.translate(x, 0f)
        glow.alpha = (255 * 0.2f * a).toInt()
        c.drawPath(bolt, glow)
        yellow.alpha = (255 * 0.55f * a).toInt() // the echo, behind it
        c.save()
        c.translate(d * 3f, d * 3f)
        c.drawPath(bolt, yellow)
        c.restore()
        red.alpha = (255 * a).toInt()
        c.drawPath(bolt, red)
        c.restore()
    }

    /** Plays the bolt once: left to right (toRight), or right to left, eased in and out. A bolt still running is cut short. */
    fun play(toRight: Boolean) {
        anim?.cancel()
        goRight = toRight
        if (!Compat.animatorsEnabled(context)) { // system animations off: nothing to show
            progress = -1f
            invalidate()
            return
        }
        progress = 0f
        anim = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 340
            interpolator = android.view.animation.PathInterpolator(0.4f, 0f, 0.2f, 1f)
            addUpdateListener { a -> progress = a.animatedValue as Float; invalidate() }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: android.animation.Animator) {
                    progress = -1f
                    invalidate()
                }
            })
            start()
        }
    }

    override fun onDetachedFromWindow() {
        anim?.cancel()
        super.onDetachedFromWindow()
    }
}

/** (1.18.1) The cursor position valid for a field now [fieldLength] long (never past its end). */
internal fun clampCursor(wanted: Int, fieldLength: Int): Int = wanted.coerceIn(0, maxOf(0, fieldLength))
