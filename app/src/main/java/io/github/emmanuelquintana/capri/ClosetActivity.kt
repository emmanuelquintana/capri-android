package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import org.json.JSONObject

/**
 * Her Vestuario as a screen of its own, inside the app (1.8.1): the same sheet as over your screen
 * (assets/android/closet.html + wardrobe.js), with her on a little stage above it. What you pick is
 * saved as her page saves it (config.json's `look`) and, if she's on, she changes at once. From here
 * you can also dress her the other way, over your screen.
 */
class ClosetActivity : Activity() {
    private var web: WebView? = null

    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    // (1.13.11, Emma: «la Capri flotante sale desplazada y mezclada» over the wardrobe and the store) the closet has her
    // on its own stage: her floating self (see-through, over the cards) steps aside while it's in front
    override fun onResume() {
        super.onResume()
        CapriService.current?.overlay?.shy(true, "closet")
    }

    override fun onPause() {
        super.onPause()
        CapriService.current?.overlay?.shy(false, "closet")
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Hud.INK
        window.navigationBarColor = Hud.INK
        val fresh = Skins.newBuild(this, "closet", true)
        val view = WebView(this).apply {
            if (fresh) clearCache(true) // (1.13.11) a new build: no old page or drawing kept from the last one
            setBackgroundColor(Hud.INK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (request.url.host != HOST) return null
                    val path = request.url.path ?: "/"
                    return Skins.serve(this@ClosetActivity, path) ?: serve(path)
                }

                override fun onPageFinished(view: WebView, url: String?) { Hud.xmasInto(this@ClosetActivity, view) }

                // nothing but her own page here
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                // (1.9.0) its page crashed or was killed for memory: this screen closes, not the whole app
                // (without this, Android takes the app down with the page)
                @android.annotation.TargetApi(26) // Android only calls this on 26+ (RenderProcessGoneDetail is an Android 8 class)
                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    Diag.add("W", "closet: page gone (crash: ${detail.didCrash()})")
                    if (web === view) web = null
                    (view.parent as? android.view.ViewGroup)?.removeView(view)
                    view.destroy()
                    if (!isFinishing) finish()
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                    Log.i("capri-closet", "${m.message()} (${m.sourceId().substringAfterLast('/')}:${m.lineNumber()})")
                    return true
                }
            }
            addJavascriptInterface(Bridge(), "CapriCloset")
        }
        web = view
        setContentView(Hud.clearOfBars(this, view))
        view.loadUrl("https://$HOST/android/closet.html" + if (intent.getBooleanExtra(EXTRA_STORE, false)) "?store=1" else "")
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val w = web ?: return super.onBackPressed()
        w.evaluateJavascript("window.__closetBack ? window.__closetBack() : false") { closed ->
            if (closed != "true" && !isFinishing) {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

        override fun onDestroy() {
        web?.destroy()
        web = null
        super.onDestroy()
    }

    /** Only her page's own files (android/, capri/), as Overlay serves them. */
    private fun serve(path: String): WebResourceResponse = try {
        val rel = path.removePrefix("/")
        if (rel.contains("..") || !(rel.startsWith("capri/") || rel.startsWith("android/"))) throw SecurityException(rel)
        val type = when (rel.substringAfterLast('.', "").lowercase()) {
            "html" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "css" -> "text/css"
            "json" -> "application/json"
            "png" -> "image/png"
            "webp" -> "image/webp"
            "woff2" -> "font/woff2"
            else -> "application/octet-stream"
        }
        WebResourceResponse(type, if (type.startsWith("text/")) "utf-8" else null, assets.open(rel)).apply {
            responseHeaders = mapOf("Cache-Control" to "no-cache")
        }
    } catch (e: Exception) {
        WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
    }

    private inner class Bridge {
    /** (1.18) Betas only: «acceso maestro» (master.js). The public/Play build never says yes. */
    @JavascriptInterface
    fun beta(): Boolean = Beta.isBetaBuild()

        /** Her saved look and secrets (what the wedding unlocked), and the app's language. */
        @JavascriptInterface
        fun config(): String {
            val cfg = runCatching { JSONObject(Store(this@ClosetActivity).read(Store.CONFIG) ?: "{}") }.getOrElse { JSONObject() }
            val out = JSONObject().put("appLang", Lang.current(this@ClosetActivity))
                .put("motion", cfg.optString("motion", "auto"))
                .put("lite", Perf.lite(this@ClosetActivity)) // (1.16) modo ligero: the store's pull keeps its moves short
            cfg.optJSONObject("look")?.let { out.put("look", it) }
            cfg.optJSONArray("unlocked")?.let { out.put("unlocked", it) }
            return out.toString()
        }

        /** What you picked: on her now if she's on, and saved either way. */
        @JavascriptInterface
        fun save(look: String) {
            val value = runCatching { JSONObject(look) }.getOrNull() ?: return
            CapriSettings.setLook(this@ClosetActivity, value)
        }

        /** Her wardrobe over your screen instead (the other way to dress her). */
        @JavascriptInterface
        fun onScreen() = runOnUiThread {
            if (!Settings.canDrawOverlays(this@ClosetActivity)) {
                Toast.makeText(this@ClosetActivity, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
                return@runOnUiThread
            }
            if (CapriService.running) CapriService.send(this@ClosetActivity, CapriService.ACTION_WARDROBE)
            else CapriService.start(this@ClosetActivity, CapriService.ACTION_WARDROBE)
            finish()
            moveTaskToBack(true)
        }

        /** Her page's own notes and errors, in the app's log. */
        @JavascriptInterface
        fun log(line: String) {
            Log.i("capri-closet", line.take(500))
        }

        @JavascriptInterface
        fun done() = runOnUiThread { finish() }

        // ---- (1.13.0) the community store (store.js, Skins.kt) ----

        /** The community skins on this phone, with their credits. */
        @JavascriptInterface
        fun skins(): String = Skins.list(this@ClosetActivity).toString()

        /** Downloads one the store listed; answers window.__capriSkinDone(id, error). */
        @JavascriptInterface
        fun skinAdd(entry: String) {
            val meta = runCatching { JSONObject(entry) }.getOrNull() ?: return
            val id = meta.optString("id")
            Threads.make {
                val error = runCatching { Skins.add(this@ClosetActivity, meta) }.getOrElse { "error" }
                runOnUiThread {
                    web?.evaluateJavascript("window.__capriSkinDone && window.__capriSkinDone(${JSONObject.quote(id)}, ${if (error == null) "null" else JSONObject.quote(error)})", null)
                }
            }.start()
        }

        /** (1.13.11) «Actualizar mis skins»: every skin on this phone is downloaded again; answers window.__capriSkinsRefreshed(n). */
        @JavascriptInterface
        fun skinsRefresh() {
            Skins.refreshAll(this@ClosetActivity) { n ->
                runOnUiThread { web?.evaluateJavascript("window.__capriSkinsRefreshed && window.__capriSkinsRefreshed($n)", null) }
            }
        }

        @JavascriptInterface
        fun skinDrop(id: String) = Skins.drop(this@ClosetActivity, id)

        // ---- (1.15.0) the community effects (store.js, Skins.kt): only their recipes ----

        /** The community effects on this phone (their recipes). */
        @JavascriptInterface
        fun fxList(): String = Skins.fxList(this@ClosetActivity).toString()

        /** Keeps one the store listed; answers window.__capriFxDone(id, error). */
        @JavascriptInterface
        fun fxAdd(entry: String) {
            val meta = runCatching { JSONObject(entry) }.getOrNull() ?: return
            val id = meta.optString("id")
            Threads.make {
                val error = runCatching { Skins.fxAdd(this@ClosetActivity, meta) }.getOrElse { "error" }
                runOnUiThread {
                    web?.evaluateJavascript("window.__capriFxDone && window.__capriFxDone(${JSONObject.quote(id)}, ${if (error == null) "null" else JSONObject.quote(error)})", null)
                }
            }.start()
        }

        @JavascriptInterface
        fun fxDrop(id: String) = Skins.fxDrop(this@ClosetActivity, id)

        // ---- (1.17) the community animations (store.js, Skins.kt): a strip each ----

        @JavascriptInterface
        fun animList(): String = Skins.animList(this@ClosetActivity).toString()

        /** Downloads and keeps one the store listed; answers window.__capriAnimDone(id, error). */
        @JavascriptInterface
        fun animAdd(entry: String) {
            val meta = runCatching { JSONObject(entry) }.getOrNull() ?: return
            val id = meta.optString("id")
            Threads.make {
                val error = runCatching { Skins.animAdd(this@ClosetActivity, meta) }.getOrElse { "error" }
                runOnUiThread {
                    web?.evaluateJavascript("window.__capriAnimDone && window.__capriAnimDone(${JSONObject.quote(id)}, ${if (error == null) "null" else JSONObject.quote(error)})", null)
                }
            }.start()
        }

        @JavascriptInterface
        fun animDrop(id: String) = Skins.animDrop(this@ClosetActivity, id)

        /** The installation's id for the hearts (not the phone's). */
        @JavascriptInterface
        fun device(): String = Skins.device(this@ClosetActivity)

        /** (1.13.0) Capri's website opened in the browser (the form to send your skin). Only her own site. */
        @JavascriptInterface
        fun openUrl(url: String) = runOnUiThread {
            if (url.startsWith("https://capri-web-sdkn.vercel.app/")) {
                runCatching { startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))) }
            }
        }

        /** A beta: the store also shows its test skins. */
        @JavascriptInterface
        fun test(): Boolean = Beta.running || Beta.unlocked(this@ClosetActivity)
    }

    companion object {
        private const val HOST = "appassets.androidplatform.net"
        const val EXTRA_STORE = "store"
    }
}
