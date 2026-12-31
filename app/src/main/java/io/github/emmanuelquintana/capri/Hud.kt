package io.github.emmanuelquintana.capri

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.drawable.Drawable

/**
 * Her Night City HUD (capri.css), for the app's own screen: the warm near-black, the neon yellow,
 * cyan data, red for danger, plates outlined in yellow with one corner cut off and a cyan copy
 * knocked out of register behind them. Flat, hard-edged: no gradients, no soft shadows.
 */
object Hud {
    /**
     * (1.18) Christmas mode on a full-screen page: snow and a string of lights in a canvas BEHIND the page's content
     * (z-index -1, the page's plain background colours made clear so it shows), so nothing falls over a text or a button.
     * Never takes a tap; stands still when her animations are off.
     */
    const val XMAS_JS = """(function(){if(window.__capriXmas)return;window.__capriXmas=1;var d=document,r=d.documentElement,s=d.createElement('style');
s.textContent='html,body{background-color:transparent!important}#capri-xmas{position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none}';d.head.appendChild(s);
var c=d.createElement('canvas');c.id='capri-xmas';c.setAttribute('aria-hidden','true');d.body.insertBefore(c,d.body.firstChild);var x=c.getContext('2d'),W,H,dp=window.devicePixelRatio||1,F=[];
function size(){W=innerWidth;H=innerHeight;c.width=W*dp;c.height=H*dp;x.setTransform(dp,0,0,dp,0,0);F=[];for(var i=0;i<34;i++)F.push({x:Math.random()*W,y:Math.random()*H,r:1.2+Math.random()*2.2,v:22+Math.random()*34,w:6+Math.random()*14,p:Math.random()*6.28});}
size();addEventListener('resize',size);var L=['#ff2b4f','#2bd96b','#27d3e8','#f5ee1e'],last=0;
function still(){return r.getAttribute('data-motion')==='off'||r.getAttribute('data-motion')==='reduced'}
function f(t){var dt=last&&!still()?Math.min((t-last)/1000,.12):0;last=t;x.clearRect(0,0,W,H);var T=t/1000;
for(var i=0;i<F.length;i++){var q=F[i];q.y+=q.v*dt;if(q.y>H+q.r){q.y=-q.r;q.x=Math.random()*W}x.fillStyle='rgba(255,255,255,'+(q.r>2.4?.92:.66)+')';x.beginPath();x.arc(q.x+(still()?0:Math.sin(T*.8+q.p)*q.w),q.y,q.r,0,6.283);x.fill()}
x.strokeStyle='rgba(90,100,110,.6)';x.lineWidth=2;x.beginPath();x.moveTo(0,4);x.quadraticCurveTo(W/2,32,W,4);x.stroke();
for(var j=0;j<=9;j++){var u=j/9,bx=u*W,by=4+56*u*(1-u)+5,lit=still()||Math.sin(T*2.2+j*.9)>-.35;x.globalAlpha=lit?1:.28;x.fillStyle=L[j%4];x.shadowColor=L[j%4];x.shadowBlur=lit?8:0;x.beginPath();x.arc(bx,by,3.6,0,6.283);x.fill()}
x.globalAlpha=1;x.shadowBlur=0;if(!d.hidden)requestAnimationFrame(f)}
requestAnimationFrame(f);d.addEventListener('visibilitychange',function(){if(!d.hidden){last=0;requestAnimationFrame(f)}})})();"""

    /** Runs [XMAS_JS] once a page finished loading, when Christmas mode is on. */
    fun xmasInto(activity: android.app.Activity, web: android.webkit.WebView) {
        if (Store(activity).configFlag("xmas", false)) web.evaluateJavascript(XMAS_JS, null)
    }

    /**
     * (1.12.0, Emma's screenshots: "// CAPRI · LIVE" over the clock in the Vestuario, Conecta 4's portrait over
     * the status bar) A full-screen page kept clear of the status and navigation bars: Android 15 and later draw
     * every app under them. The page sits in a frame padded by their height (and the keyboard's, when it's up).
     */
    fun clearOfBars(activity: android.app.Activity, page: android.view.View): android.view.View {
        val frame = android.widget.FrameLayout(activity).apply {
            setBackgroundColor(INK)
            addView(page, android.widget.FrameLayout.LayoutParams(-1, -1))
            // (1.13.0, Emma: "la decoración en todas las pantallas") Christmas mode's snow and lights on every full-screen page:
            // (1.18, Emma: the snow covered the texts) now drawn by the page itself, BEHIND its texts and buttons (see XMAS_JS)
        }
        frame.setOnApplyWindowInsetsListener { v, insets ->
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                val bars = insets.getInsets(android.view.WindowInsets.Type.systemBars() or android.view.WindowInsets.Type.displayCutout())
                val ime = insets.getInsets(android.view.WindowInsets.Type.ime())
                v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            } else {
                @Suppress("DEPRECATION")
                v.setPadding(0, insets.systemWindowInsetTop, 0, insets.systemWindowInsetBottom)
            }
            insets
        }
        frame.requestApplyInsets()
        return frame
    }

    // capri.css :root, oklch converted to sRGB
    val INK = Color.rgb(19, 18, 13)        // --ink
    val INK_2 = Color.rgb(31, 30, 23)      // --ink-2
    val PAPER = Color.rgb(242, 241, 232)   // --paper
    val PAPER_2 = Color.rgb(207, 206, 197) // --paper-2
    val PAPER_3 = Color.rgb(146, 145, 136) // --paper-3
    val YELLOW = Color.rgb(246, 236, 0)    // --yellow
    val CYAN = Color.rgb(0, 223, 234)      // --cyan
    val RED = Color.rgb(255, 32, 82)       // --red
    // her own colours (fx.js MANE, the --green of her mask): the app wears them next to the yellow
    val MANE = Color.rgb(250, 4, 72)       // her mane
    val GREEN = Color.rgb(54, 255, 122)    // her mask and eyes
    val LINE = Color.argb(26, 242, 241, 232) // --line
    val LINE_STRONG = Color.argb(64, 242, 241, 232)

    /**
     * A plate: `fill` inside, a `frame` outline, the top right corner cut by `cut` px, and an
     * `echo` copy offset down-right behind it (none when 0). Pressed, it fills with the frame colour.
     */
    class Plate(
        private val fill: Int,
        private val frame: Int,
        private val echo: Int = 0,
        private val cut: Float,
        private val stroke: Float,
        private val offset: Float,
    ) : Drawable() {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val path = Path()
        private var pressed = false

        override fun isStateful() = true

        override fun onStateChange(state: IntArray): Boolean {
            val now = state.contains(android.R.attr.state_pressed)
            if (now == pressed) return false
            pressed = now
            invalidateSelf()
            return true
        }

        private fun shape(l: Float, t: Float, r: Float, b: Float) {
            path.reset()
            path.moveTo(l, t)
            path.lineTo(r - cut, t)
            path.lineTo(r, t + cut)
            path.lineTo(r, b)
            path.lineTo(l, b)
            path.close()
        }

        override fun draw(canvas: Canvas) {
            val b = bounds
            val o = if (echo != 0) offset else 0f
            val l = b.left.toFloat()
            val t = b.top.toFloat()
            val r = b.right - o
            val bt = b.bottom - o
            if (echo != 0) {
                shape(l + o, t + o, r + o, bt + o)
                paint.style = Paint.Style.FILL
                paint.color = echo
                canvas.drawPath(path, paint)
            }
            shape(l, t, r, bt)
            paint.style = Paint.Style.FILL
            paint.color = if (pressed) frame else fill
            canvas.drawPath(path, paint)
            if (stroke > 0) {
                val h = stroke / 2
                shape(l + h, t + h, r - h, bt - h)
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = stroke
                paint.color = frame
                canvas.drawPath(path, paint)
            }
        }

        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.TRANSLUCENT
    }

    /** Her screen's backdrop: the ink, with the faint scanlines of a HUD. */
    class Backdrop(private val step: Float) : Drawable() {
        // one tile (a line, then ink) repeated by the GPU: not hundreds of lines drawn every frame (1.9.0)
        private val paint = Paint().apply {
            val h = step.toInt().coerceAtLeast(2)
            val tile = android.graphics.Bitmap.createBitmap(1, h, android.graphics.Bitmap.Config.ARGB_8888)
            tile.eraseColor(INK)
            tile.setPixel(0, 0, blend(INK, Color.argb(10, 242, 241, 232)))
            shader = android.graphics.BitmapShader(tile, android.graphics.Shader.TileMode.REPEAT, android.graphics.Shader.TileMode.REPEAT)
        }

        private fun blend(under: Int, over: Int): Int {
            val a = Color.alpha(over) / 255f
            fun mix(u: Int, o: Int) = (u + (o - u) * a).toInt().coerceIn(0, 255)
            return Color.rgb(mix(Color.red(under), Color.red(over)), mix(Color.green(under), Color.green(over)), mix(Color.blue(under), Color.blue(over)))
        }

        override fun draw(canvas: Canvas) {
            canvas.save()
            canvas.translate(bounds.left.toFloat(), bounds.top.toFloat())
            canvas.drawRect(0f, 0f, bounds.width().toFloat(), bounds.height().toFloat(), paint)
            canvas.restore()
        }

        override fun setAlpha(alpha: Int) {}
        override fun setColorFilter(colorFilter: ColorFilter?) {}
        @Deprecated("Deprecated in Java")
        override fun getOpacity() = PixelFormat.OPAQUE
    }
}
