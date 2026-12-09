package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Bundle
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * (1.13.4, community: "ya conecté mi Smart TV y no funciona proyectar, solo se ve mi pantalla") Her face full screen on THIS
 * screen, kept on. A TV that mirrors the phone (Smart View, Chromecast, Miracast) shows exactly this, so «Proyectar»
 * works with any TV, not only with a cable or a screen Android offers to apps. Same page as the second-screen way
 * (assets/android/cast.html). Back or tapping the face closes it.
 */
class CastActivity : Activity() {
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = android.view.View.SYSTEM_UI_FLAG_FULLSCREEN or android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        val view = WebView(this).apply {
            setBackgroundColor(Hud.INK)
            settings.javaScriptEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (request.url.host != PageActivity.HOST) return null
                    return PageActivity.serveAsset(assets, request.url.path ?: "/")
                }
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
                override fun onPageFinished(view: WebView, url: String) { CastScreen.pageReady() }
            }
            setOnClickListener { finish() }
            loadUrl("https://${PageActivity.HOST}/android/cast.html")
        }
        setContentView(view)
        CastScreen.mirrorUp(this, view)
    }

    override fun onDestroy() {
        CastScreen.mirrorDown(this)
        super.onDestroy()
    }
}
