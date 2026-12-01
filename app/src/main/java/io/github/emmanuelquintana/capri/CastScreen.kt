package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Presentation
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Bundle
import android.view.Display
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * (1.13.0, Emma: "proyectar Capri a cualquier pantalla externa… solo su cara en toda la pantalla y desde ahí nos habla")
 * Her face, big, on a second screen (a TV or monitor by HDMI/USB-C, or a wireless display Android lists as one):
 * it moves while she talks and shows what she says. It's a page of her own (assets/android/cast.html) in a window
 * Android gives to apps for second screens; nothing leaves the phone. Off by default, started from Ajustes.
 */
object CastScreen {
    private var shown: Presentation? = null
    private var web: WebView? = null
    @Volatile private var ready = false

    val active get() = shown != null

    /** The second screens Android offers apps for presentations now. */
    fun displays(c: Context): List<Display> =
        c.getSystemService(DisplayManager::class.java)?.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)?.toList().orEmpty()

    /** Starts on the first second screen, or stops if it is on. Returns false when there is no second screen. */
    fun toggle(service: Context): Boolean {
        if (shown != null) { stop(); return true }
        val display = displays(service).firstOrNull() ?: return false
        return runCatching { start(service, display); true }.getOrElse { Diag.add("W", "cast: ${it.message}"); false }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun start(service: Context, display: Display) {
        val p = object : Presentation(service, display) {
            override fun onCreate(savedInstanceState: Bundle?) {
                super.onCreate(savedInstanceState)
                window?.setType(WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY) // (from her service, with her "draw over apps")
                val view = WebView(context).apply {
                    setBackgroundColor(Hud.INK)
                    settings.javaScriptEnabled = true
                    settings.allowFileAccess = false
                    settings.allowContentAccess = false
                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                            if (request.url.host != PageActivity.HOST) return null
                            return PageActivity.serveAsset(service.assets, request.url.path ?: "/")
                        }
                        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
                        override fun onPageFinished(view: WebView, url: String) { ready = true }
                    }
                    loadUrl("https://${PageActivity.HOST}/android/cast.html")
                }
                web = view
                setContentView(view)
            }
        }
        p.setOnDismissListener { stopQuiet() }
        ready = false
        shown = p
        p.show()
        Diag.add("I", "cast: her face on ${display.name}")
    }

    fun stop() {
        shown?.let { runCatching { it.dismiss() } }
        stopQuiet()
    }

    private fun stopQuiet() {
        web?.let { runCatching { it.destroy() } }
        web = null
        shown = null
        ready = false
    }

    /** Her voice events and words, for the face (Ears.voiceEvent). */
    fun voice(state: String, text: String) {
        val w = web ?: return
        if (!ready) return
        val js = "window.capriCast?.voice(${JSONObject.quote(state)},${JSONObject.quote(text.take(400))})"
        android.os.Handler(android.os.Looper.getMainLooper()).post { runCatching { w.evaluateJavascript(js, null) } }
    }
}
