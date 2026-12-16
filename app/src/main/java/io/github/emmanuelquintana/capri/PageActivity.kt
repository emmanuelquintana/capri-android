package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * A screen of the app drawn by one of her pages (1.10.0), like her Vestuario (ClosetActivity):
 * - "chatlog": your chat history with her (ChatLog.kt), to read again or empty.
 * - "games": games with her (assets/android/games.html): chess, minesweeper, 21, tic-tac-toe, ping pong, rock-paper-scissors.
 * - "neuro": her neurodanzas (1.11.0, Neuro.kt, assets/android/neuro.html), to watch and rate.
 * - "recap": Tu recap (1.16.0, Recap.kt, assets/android/recap.html), your year with her in slides to share.
 * Only her own files are served; nothing here goes on the internet.
 */
class PageActivity : Activity() {
    private var web: WebView? = null
    private var page = ""

    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        page = intent.getStringExtra(EXTRA_PAGE)?.takeIf { it in PAGES } ?: return finish()
        window.statusBarColor = Hud.INK
        window.navigationBarColor = Hud.INK
        val view = WebView(this).apply {
            setBackgroundColor(Hud.INK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.textZoom = 100
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (request.url.host != HOST) return null
                    return serve(request.url.path ?: "/")
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

                // its page crashed or was killed for memory: this screen closes, not the whole app
                override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                    Diag.add("W", "$page: page gone (crash: ${detail.didCrash()})")
                    if (web === view) web = null
                    (view.parent as? android.view.ViewGroup)?.removeView(view)
                    view.destroy()
                    if (!isFinishing) finish()
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                    Log.i("capri-$page", "${m.message()} (${m.sourceId().substringAfterLast('/')}:${m.lineNumber()})")
                    return true
                }
            }
            addJavascriptInterface(Bridge(), "CapriPage")
        }
        web = view
        setContentView(Hud.clearOfBars(this, view))
        view.loadUrl("https://$HOST/android/$page.html")
        if (page == "recap") Recap.markSeen(this) // (1.16.0) the campanita's card goes away once you've opened it
    }

    // (1.11.0, Emma: "cuando juegues en la app debe desaparecer la capri de encima, como opcional"): while
    // the games are in front, her floating self steps aside (Juegos › «Capri flotante mientras juegas»)
    override fun onResume() {
        super.onResume()
        if (page == "games" && hideWhilePlaying(this)) CapriService.current?.overlay?.shy(true, "games")
    }

    override fun onPause() {
        super.onPause()
        CapriService.current?.overlay?.shy(false, "games")
    }

    override fun onDestroy() {
        if (page == "circle") shot = null
        web?.destroy()
        web = null
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val w = web
        if (w == null) return super.onBackPressed()
        // her page first (a game's menu, a confirmation): it says if it took the Back
        w.evaluateJavascript("window.capriBack ? window.capriBack() : false") { took ->
            if (took != "true") finish()
        }
    }

    private fun serve(path: String) = serveAsset(assets, path)

    private inner class Bridge {
        /** The app's language and what she calls you. */
        @JavascriptInterface
        fun info(): String = JSONObject()
            .put("lang", Lang.current(this@PageActivity))
            .put("motion", Store(this@PageActivity).configString("motion") ?: "auto")
            .put("name", CapriSettings.name(this@PageActivity))
            .put("game", intent.getStringExtra(EXTRA_GAME) ?: "")
            .toString()

        /** Your chat history, oldest first. */
        @JavascriptInterface
        fun chatlog(): String = ChatLog.all(this@PageActivity).toString()

        @JavascriptInterface
        fun clearChatlog() = ChatLog.clear(this@PageActivity).let { }

        /** «Reportar» on one of her answers (Google Play's rule for AI-made content): what you said and
         *  what she answered go to Emma, like a bug report but without the app's log. Answers "ok",
         *  "rate", "off", "bad" or "net" to the page's capriReported(). */
        @JavascriptInterface
        fun reportReply(q: String, a: String) {
            val text = "[Respuesta de la IA reportada]\nTú: ${q.take(300)}\nCapri: ${a.take(650)}"
            Report.send(this@PageActivity, text, withLog = false) { r ->
                web?.evaluateJavascript("window.capriReported && capriReported(${JSONObject.quote(r)})", null)
            }
        }

        /** A game's result, so she can bring it up later over your screen (games.js). */
        @JavascriptInterface
        fun played(json: String) {
            val p = getSharedPreferences("games", Context.MODE_PRIVATE)
            p.edit().putString("last", json.take(400)).apply()
            Recap.game(this@PageActivity, runCatching { org.json.JSONObject(json).optString("game") }.getOrDefault("")) // (1.16.0) Tu recap
        }

        /** (1.11.0) her neurodanzas, newest first; and you watched one (rated 1 to 3, or 0). */
        @JavascriptInterface
        fun neuroList(): String = Neuro.all(this@PageActivity).toString()

        @JavascriptInterface
        fun neuroSeen(id: String, rating: Int) = Neuro.seen(this@PageActivity, id, rating)

        /** (1.12.0, community: "neurodanzas sin sonido") her line of the scene, in her voice (when she's on). */
        @JavascriptInterface
        fun say(text: String): Boolean {
            val ears = CapriService.current?.ears ?: return false
            ears.say(text.take(400), Lang.current(this@PageActivity), org.json.JSONObject().put("id", "bd").put("kind", "answer"))
            return true
        }

        @JavascriptInterface
        fun hush() { CapriService.current?.ears?.hushVoice("bd") }

        @JavascriptInterface
        fun haptic() = runOnUiThread { web?.performHapticFeedback(android.view.HapticFeedbackConstants.KEYBOARD_TAP) }

        /** (1.13.0, community: "tipo Google Lens… círculo para buscar") the frozen screen, as a base64 JPEG. */
        @JavascriptInterface
        fun shot(): String = PageActivity.shot.orEmpty()

        /** What you circled (a base64 JPEG): to her ("ask", she says what it is) or to Google Lens ("lens"). */
        @JavascriptInterface
        fun circleDone(action: String, jpeg: String) {
            val ok = runCatching {
                val f = java.io.File(java.io.File(cacheDir, "inbox").apply { mkdirs() }, "photo.jpg")
                f.writeBytes(android.util.Base64.decode(jpeg, android.util.Base64.DEFAULT))
                true
            }.getOrDefault(false)
            runOnUiThread {
                if (ok) runCatching {
                    val uri = ApkProvider.photo(this@PageActivity)
                    if (action == "lens") {
                        val send = Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, uri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        send.clipData = android.content.ClipData.newRawUri("", uri)
                        try {
                            startActivity(Intent(send).setPackage("com.google.android.googlequicksearchbox"))
                        } catch (e: Exception) {
                            startActivity(Intent.createChooser(send, null))
                        }
                    } else {
                        startActivity(Intent(this@PageActivity, ShareActivity::class.java).setAction(Intent.ACTION_SEND).setType("image/jpeg")
                            .putExtra(Intent.EXTRA_TEXT, "What is this? Tell me what it is and, if there is text in it, translate it.")
                            .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                    }
                }.onFailure { Diag.add("W", "circle: ${it.message}") }
                finish()
            }
        }

        /** A page may open another first-party page without exposing arbitrary URLs. */
        @JavascriptInterface
        fun openPage(next: String) {
            if (next !in PAGES || next == page) return
            runOnUiThread { open(this@PageActivity, next) }
        }

        /** Opens Minecraft only when the platform has a registered handler; no permission is needed. */
        @JavascriptInterface
        fun openMinecraft(): Boolean = runCatching {
            startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("minecraft://")))
            true
        }.getOrDefault(false)

        @JavascriptInterface
        fun done() = runOnUiThread { finish() }

        /** (1.16.0) Tu recap (recap.js): your numbers, the ones of this phone, and your name (for the slides). */
        @JavascriptInterface
        fun recapSnapshot(): String {
            val c = this@PageActivity
            // (1.16.1) "muted": her voice can't be heard at all while the media volume is at 0 (the page says so)
            val muted = runCatching { c.getSystemService(android.media.AudioManager::class.java)?.getStreamVolume(android.media.AudioManager.STREAM_MUSIC) == 0 }.getOrDefault(false)
            return Recap.snapshot(c)
                .put("name", CapriSettings.name(c))
                .put("callName", CapriSettings.name(c))
                .put("muted", muted)
                .toString()
        }

        /** (1.16.0, 1.16.1) One of her recorded phrases for the recap (eventId recap.* in her pack, CapriVoice.catalog), said
         *  now if she's on: as her own answer (kind "answer", so the ringer on silent doesn't stop it) and only as that
         *  recording (clipOnly), never in another voice. Returns the phrase's words (the page shows those), or "" when her
         *  pack has no such phrase: then the page shows its own text, and nothing is said. A missing pack is asked for once. */
        @JavascriptInterface
        fun recapSay(event: String, lang: String): String {
            val c = this@PageActivity
            if (!Store(c).configFlag("speak", true)) return ""
            val tag = CapriVoice.voiceLang(lang) ?: return ""
            val list = runCatching { CapriVoice.catalog(c).optJSONArray(tag) }.getOrNull()
            var clip: org.json.JSONObject? = null
            for (i in 0 until (list?.length() ?: 0)) {
                val o = list?.optJSONObject(i) ?: continue
                val e = o.optString("eventId")
                if (e == event || e.startsWith("$event.")) { clip = o; break }
            }
            val found = clip
            if (found == null) {
                Diag.add("I", "recap: her phrase $event isn't in her pack")
                CapriVoice.ensureRecap(c, tag)
                return ""
            }
            val text = found.optString("text")
            if (text.isEmpty()) return ""
            val ears = CapriService.current?.ears
            if (ears == null) {
                Diag.add("W", "recap: her voice isn't running (the app's service is off)")
                return ""
            }
            ears.say(text, lang, org.json.JSONObject()
                .put("id", "recap").put("kind", "answer").put("clip", found.optString("id")).put("clipOnly", true))
            return text
        }

        /** (1.16.0) Her voice stops (the recap is closed, or its voice is turned off). */
        @JavascriptInterface
        fun recapHush() { CapriService.current?.ears?.hushVoice("") }

        /** (1.16.0) Your name, said with the cloud voice (Fish) only when that's the voice her answers use; else nothing. */
        @JavascriptInterface
        fun recapName(name: String, lang: String): Boolean {
            val c = this@PageActivity
            val ears = CapriService.current?.ears ?: return false
            if (name.isBlank() || !Store(c).configFlag("speak", true)) return false
            if (CapriVoice.answerEngine(c, lang) != FishVoice.ID) return false
            ears.say(name.take(40), lang, org.json.JSONObject().put("id", "recap-name").put("kind", "answer"))
            return true
        }

        /** (1.16.0) «TikTok», «Instagram», «WhatsApp», «X» or «Más…»: the picture (base64 PNG) to that app, or the share sheet. */
        @JavascriptInterface
        fun recapShare(target: String, png: String, text: String): Boolean {
            val c = this@PageActivity
            val bytes = runCatching { android.util.Base64.decode(png, android.util.Base64.DEFAULT) }.getOrNull() ?: return false
            runOnUiThread {
                (getSystemService(android.content.ClipboardManager::class.java))?.setPrimaryClip(android.content.ClipData.newPlainText("Capri", text))
                Recap.share(c, target, bytes, text)
            }
            return true
        }

        /** (1.16.0) The text of the share to the clipboard (the «Copiar @» button and the caption). */
        @JavascriptInterface
        fun recapCopy(text: String): Boolean = runCatching {
            runOnUiThread { getSystemService(android.content.ClipboardManager::class.java)?.setPrimaryClip(android.content.ClipData.newPlainText("Capri", text)) }
            true
        }.getOrDefault(false)

        /** (1.16.0) «Guardar imagen»: the picture (base64 PNG) to Downloads. */
        @JavascriptInterface
        fun recapSave(png: String): Boolean {
            val bytes = runCatching { android.util.Base64.decode(png, android.util.Base64.DEFAULT) }.getOrNull() ?: return false
            val stamp = java.text.SimpleDateFormat("yyyyMMdd-HHmm", java.util.Locale.US).format(java.util.Date())
            return Recap.saveImage(this@PageActivity, bytes, "capri-recap-$stamp.png")
        }

        /** (1.16.0) Emma's TikTok or Instagram, or her Discord (Recap.LINKS only). */
        @JavascriptInterface
        fun recapOpen(which: String): Boolean = Recap.open(this@PageActivity, which)
    }

    companion object {
        const val HOST = "appassets.androidplatform.net"
        const val EXTRA_PAGE = "page"
        const val EXTRA_GAME = "game"
        const val PICK_MUSIC = 407 // (the music tab, MainActivity)
        const val PICK_MUSIC_FOLDER = 409
        private val PAGES = setOf("chatlog", "games", "minecraft", "neuro", "circle", "recap")

        /** (1.13.0) the frozen screen the «círculo para buscar» page draws on (taken before the page opens) */
        @Volatile var shot: String? = null

        /** Only her own files (assets/capri and assets/android) are served to her pages; nothing goes on the internet. */
        fun serveAsset(assets: android.content.res.AssetManager, path: String): WebResourceResponse = try {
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
                "ttf" -> "font/ttf"
                else -> "application/octet-stream"
            }
            WebResourceResponse(type, if (type.startsWith("text/")) "utf-8" else null, assets.open(rel)).apply {
                responseHeaders = mapOf("Cache-Control" to "no-cache")
            }
        } catch (e: Exception) {
            WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
        }

        fun open(context: Context, page: String, game: String? = null) {
            context.startActivity(Intent(context, PageActivity::class.java).putExtra(EXTRA_PAGE, page).putExtra(EXTRA_GAME, game)
                .addFlags(if (context is Activity) 0 else Intent.FLAG_ACTIVITY_NEW_TASK))
        }

        /** Her floating self hidden while you play in the app (on unless you turn it off). */
        fun hideWhilePlaying(context: Context) = context.getSharedPreferences("games", Context.MODE_PRIVATE).getBoolean("hideCapri", true)
        fun setHideWhilePlaying(context: Context, on: Boolean) = context.getSharedPreferences("games", Context.MODE_PRIVATE).edit().putBoolean("hideCapri", on).apply()
    }
}
