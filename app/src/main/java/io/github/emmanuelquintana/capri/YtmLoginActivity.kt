package io.github.emmanuelquintana.capri

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast

/** Google sign-in inside Capri for YouTube Music (1.16): when music.youtube.com loads signed in, its cookies are kept (YtmWeb). */
class YtmLoginActivity : Activity() {
    private lateinit var web: WebView

    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.setBackgroundColor(Color.BLACK)
        setContentView(web)
        val jar = CookieManager.getInstance()
        jar.setAcceptCookie(true)
        jar.setAcceptThirdPartyCookies(web, true)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        // Google refuses sign-in from a page that says it is an embedded WebView ("; wv"): present as plain Chrome
        web.settings.userAgentString = web.settings.userAgentString.replace("; wv", "").replace(Regex("Version/\\d+\\.\\d+ "), "")
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String?) {
                val host = runCatching { android.net.Uri.parse(url).host }.getOrNull().orEmpty()
                if (host != "music.youtube.com") return
                val cookie = jar.getCookie("https://music.youtube.com").orEmpty()
                if (YtmWeb.save(this@YtmLoginActivity, cookie)) {
                    jar.flush()
                    Toast.makeText(this@YtmLoginActivity, R.string.player_ytm_signed, Toast.LENGTH_LONG).show()
                    finish()
                }
            }
        }
        web.loadUrl("https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F")
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }
}
