package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.database.ContentObserver
import android.provider.MediaStore
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject

/**
 * (1.13.0, Emma: "la música abre como en otra ventana en lugar de ser una pestaña") the music tab of the pill bar:
 * her music page (assets/android/music.html + music-player.js, the same one the PC panel uses) lives inside the
 * tab, not in a screen of its own. Its page is made when you first open the tab and rests while you're elsewhere.
 */
class MusicTab(private val activity: Activity) {
    private var web: WebView? = null
    private val frame = FrameLayout(activity).apply { setBackgroundColor(Hud.INK) }
    private var loaded = false
    private var query = ""
    private val worker by lazy { java.util.concurrent.Executors.newSingleThreadExecutor(Threads.factory) }
    private val mediaObserver = object : ContentObserver(Handler(Looper.getMainLooper())) {
        override fun onChange(selfChange: Boolean) {
            val permission = if (android.os.Build.VERSION.SDK_INT >= 33) android.Manifest.permission.READ_MEDIA_AUDIO else android.Manifest.permission.READ_EXTERNAL_STORAGE
            if (loaded && activity.checkSelfPermission(permission) == android.content.pm.PackageManager.PERMISSION_GRANTED) importDevice()
        }
    }

    fun build(): View = frame

    /** The tab came to the front: its page is made the first time, then brought up to date. */
    @SuppressLint("SetJavaScriptEnabled")
    fun onShow() {
        if (web == null) make()
        web?.onResume()
        if (loaded) web?.evaluateJavascript("window.capriMusicShown?.()", null)
        else { loaded = true; web?.loadUrl("https://${PageActivity.HOST}/android/music.html?embed=1") }
    }

    /** A song or artist to look for (a voice command that found nothing to play outright). */
    fun find(text: String) {
        query = text
        if (loaded) web?.evaluateJavascript("window.capriMusicFind?.(${JSONObject.quote(text)})", null)
    }

    /** Another tab came to the front: its page stops drawing and its timers rest (the song goes on in her service). */
    fun onHide() { web?.onPause() }

    fun destroy() {
        runCatching { activity.contentResolver.unregisterContentObserver(mediaObserver) }
        worker.shutdownNow()
        web?.let { (it.parent as? ViewGroup)?.removeView(it); it.destroy() }
        web = null
    }

    /** Songs picked from the phone's files (MainActivity.onActivityResult). */
    fun picked(data: Intent) {
        val uris = data.clipData?.let { clip -> (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri } }
            ?: listOfNotNull<Uri>(data.data)
        worker.execute {
            val n = MusicLibrary.add(activity.applicationContext, uris)
            activity.runOnUiThread { web?.evaluateJavascript("window.capriMusicImported?.($n)", null) }
        }
    }

    /** A whole folder picked through Android's Storage Access Framework. */
    fun folderPicked(data: Intent) {
        val tree = data.data ?: return
        worker.execute {
            val n = MusicLibrary.addTree(activity.applicationContext, tree)
            activity.runOnUiThread { web?.evaluateJavascript("window.capriMusicImported?.($n)", null) }
        }
    }

    /** Import the phone's downloaded music (asks Android's audio permission the first time). */
    fun scan() {
        val permission = if (android.os.Build.VERSION.SDK_INT >= 33) android.Manifest.permission.READ_MEDIA_AUDIO
            else android.Manifest.permission.READ_EXTERNAL_STORAGE
        if (activity.checkSelfPermission(permission) == android.content.pm.PackageManager.PERMISSION_GRANTED) importDevice()
        else activity.requestPermissions(arrayOf(permission), MUSIC_PERMISSION)
    }

    /** The answer to that permission (MainActivity.onRequestPermissionsResult). */
    fun permissionAnswered(granted: Boolean) {
        if (granted) importDevice() else web?.evaluateJavascript("window.capriMusicImportFailed?.()", null)
    }

    private fun importDevice() {
        worker.execute {
            val result = runCatching { MusicLibrary.importDownloads(activity.applicationContext) }
            activity.runOnUiThread {
                result.onSuccess { web?.evaluateJavascript("window.capriMusicImported?.($it)", null) }
                    .onFailure { web?.evaluateJavascript("window.capriMusicImportFailed?.()", null) }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun make() {
        runCatching { activity.contentResolver.registerContentObserver(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, true, mediaObserver) }
        val view = WebView(activity).apply {
            setBackgroundColor(Hud.INK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.textZoom = 100
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (request.url.host != PageActivity.HOST) return null
                    return PageActivity.serveAsset(activity.assets, request.url.path ?: "/")
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                // its page crashed or was killed for memory: the tab makes a new one the next time, not the whole app
                @android.annotation.TargetApi(26) // Android only calls this on 26+ (RenderProcessGoneDetail is an Android 8 class)
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    Diag.add("W", "music: page gone (crash: ${detail.didCrash()})")
                    if (web === view) web = null
                    loaded = false
                    (view.parent as? ViewGroup)?.removeView(view)
                    view.destroy()
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                    Log.i("capri-music", "${m.message()} (${m.sourceId().substringAfterLast('/')}:${m.lineNumber()})")
                    return true
                }
            }
            addJavascriptInterface(Bridge(), "CapriPage")
        }
        web = view
        frame.addView(view, FrameLayout.LayoutParams(-1, -1))
    }

    private inner class Bridge {
    /** (1.18) Betas only: «acceso maestro» (master.js). The public/Play build never says yes. */
    @JavascriptInterface
    fun beta(): Boolean = Beta.isBetaBuild()

        @JavascriptInterface
        fun info(): String = JSONObject()
            .put("lang", Lang.current(activity))
            .put("motion", Store(activity).configString("motion") ?: "auto")
            .put("name", CapriSettings.name(activity))
            .put("game", query)
            .put("source", MusicLibrary.source(activity) ?: "local")
            .toString()

        @JavascriptInterface
        fun music(id: Int, op: String, input: String) {
            if (op == "scan") {
                activity.runOnUiThread { scan(); reply(id, Result.success(true)) }
                return
            }
            if (op == "pick") {
                activity.runOnUiThread {
                    val result = runCatching {
                        @Suppress("DEPRECATION")
                        activity.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                            // (1.13.3) some phones file their songs as «octet-stream» or «ogg»: with only audio/* those came out grey
                            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("audio/*", "video/*", "application/ogg", "application/x-flac", "application/octet-stream"))
                            .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PageActivity.PICK_MUSIC)
                    }
                    reply(id, result.map { true })
                }
                return
            }
            if (op == "folder") {
                activity.runOnUiThread {
                    val result = runCatching {
                        @Suppress("DEPRECATION")
                        activity.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), PageActivity.PICK_MUSIC_FOLDER)
                    }
                    reply(id, result.map { true })
                }
                return
            }
            worker.execute {
                val result = runCatching { MusicLibrary.call(activity, op, JSONObject(input)) }
                activity.runOnUiThread { reply(id, result) }
            }
        }

        private fun reply(id: Int, result: Result<Any>) {
            val json = JSONObject().put("ok", result.isSuccess)
            result.onSuccess { json.put("value", JSONObject.wrap(it)) }
                .onFailure { json.put("error", it.message.orEmpty()) }
            web?.evaluateJavascript("window.capriMusicReply?.($id,${JSONObject.quote(json.toString())})", null)
        }

        @JavascriptInterface
        fun haptic() = activity.runOnUiThread { web?.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP) }

        // (the tab has no screen of its own to close)
        @JavascriptInterface
        fun done() {}
    }
}

private const val MUSIC_PERMISSION = 408
