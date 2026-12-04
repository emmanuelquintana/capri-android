package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Presentation
import android.content.Context
import android.content.Intent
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
    /** (1.13.4) Her face full screen on THIS screen: what a TV in "mirror" mode (Smart View, Chromecast, Miracast) shows. */
    private var mirror: CastActivity? = null
    private var watcher: DisplayManager.DisplayListener? = null

    val active get() = shown != null || mirror != null

    /** The second screens Android offers apps for presentations now: by category, and the route the system selected. */
    fun displays(c: Context): List<Display> {
        val dm = c.getSystemService(DisplayManager::class.java) ?: return emptyList()
        val found = dm.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION).toMutableList()
        runCatching {
            @Suppress("DEPRECATION")
            val route = c.getSystemService(android.media.MediaRouter::class.java)?.getSelectedRoute(android.media.MediaRouter.ROUTE_TYPE_LIVE_VIDEO)
            route?.presentationDisplay?.let { d -> if (found.none { it.displayId == d.displayId }) found.add(d) }
        }
        return found
    }

    /**
     * Starts on the first second screen, or stops if it is on. (1.13.4, community: "ya conecté mi Smart TV y solo se ve mi
     * pantalla") A TV connected by Smart View, Chromecast or Miracast only duplicates the phone: Android lists no second
     * screen for apps, so the face used to go nowhere. Now it fills THIS screen (and so the TV that mirrors it), and moves to
     * the second screen by itself if one shows up. [from] is a screen of hers (to start the page from).
     * Returns "off", "screen" (a second screen), "mirror" or "fail".
     */
    fun toggle(service: Context, from: Context = service): String {
        if (active) { stop(); return "off" }
        val display = displays(service).firstOrNull()
        if (display != null) return runCatching { start(service, display); "screen" }.getOrElse { Diag.add("W", "cast: ${it.message}"); "fail" }
        return runCatching { startMirror(service, from); "mirror" }.getOrElse { Diag.add("W", "cast: mirror ${it.message}"); "fail" }
    }

    private fun startMirror(service: Context, from: Context) {
        from.startActivity(Intent(from, CastActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        // the TV connected after pressing: its screen shows up, and the face moves there on its own
        val dm = service.getSystemService(DisplayManager::class.java) ?: return
        val l = object : DisplayManager.DisplayListener {
            override fun onDisplayAdded(displayId: Int) {
                val d = displays(service).firstOrNull() ?: return
                Diag.add("I", "cast: a second screen appeared, the face goes there")
                mirror?.finish()
                unwatch(service)
                runCatching { start(service, d) }.onFailure { Diag.add("W", "cast: ${it.message}") }
            }
            override fun onDisplayRemoved(displayId: Int) {}
            override fun onDisplayChanged(displayId: Int) {}
        }
        watcher = l
        dm.registerDisplayListener(l, android.os.Handler(android.os.Looper.getMainLooper()))
    }

    /** The mirror page (CastActivity) is up / gone, with its web view. */
    fun mirrorUp(a: CastActivity, view: WebView) { mirror = a; web = view; ready = false; Diag.add("I", "cast: her face on this screen (mirror)") }
    fun mirrorDown(a: CastActivity) { if (mirror === a) { mirror = null; if (shown == null) { web = null; ready = false; unwatch() } } }
    fun pageReady() { ready = true }

    private fun unwatch(c: Context? = null) {
        val l = watcher ?: return
        watcher = null
        val ctx = c ?: CapriService.current ?: return
        runCatching { ctx.getSystemService(DisplayManager::class.java)?.unregisterDisplayListener(l) }
    }

    /** The system's own screen to connect a TV (Smart View, Cast…), with fallbacks. */
    fun openConnect(c: Context): Boolean {
        for (action in listOf(android.provider.Settings.ACTION_CAST_SETTINGS, "android.settings.WIFI_DISPLAY_SETTINGS", android.provider.Settings.ACTION_DISPLAY_SETTINGS))
            if (runCatching { c.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return true
        return false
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
        mirror?.let { runCatching { it.finish() } }
        mirror = null
        unwatch()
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
