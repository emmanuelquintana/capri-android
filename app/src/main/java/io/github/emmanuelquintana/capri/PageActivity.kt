package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import io.github.emmanuelquintana.voice.ClipPlaybackResult
import io.github.emmanuelquintana.voice.CapriVoiceClipPlayer
import io.github.emmanuelquintana.voice.VoiceClip
import io.github.emmanuelquintana.voice.VoiceClipLibrary
import io.github.emmanuelquintana.voice.VoicePlaybackState
import org.json.JSONObject

/**
 * A screen of the app drawn by one of her pages (1.10.0), like her Vestuario (ClosetActivity):
 * - "chatlog": your chat history with her (ChatLog.kt), to read again or empty.
 * - "games": games with her (assets/android/games.html): chess, minesweeper, 21, tic-tac-toe, ping pong, rock-paper-scissors.
 * - "neuro": her neurodanzas (1.11.0, Neuro.kt, assets/android/neuro.html), to watch and rate.
 * - "routines": your own routines by name (1.17.0, assets/android/routines.html), kept in localStorage capri.routines.
 * - "places": where you left things, as you told her (1.17.0, assets/android/places.html), kept in localStorage capri.places.
 * - "habits": your habits with streaks (1.17.0, assets/android/habits.html), kept in localStorage capri.habits.
 * - "moments": special dates, days together and your album of memories (1.18.0, assets/android/moments.html), kept in localStorage capri.moments.
 * - "decor": the community's decorations for her room (1.18, assets/android/decor.html, Decor.kt): the store's list, add and remove.
 * - "room": her room (1.18.0, assets/android/room.html): decoration, weather clothes and what the days together open, kept in localStorage capri.room.
 * - "journal", "mood", "breathe", "stories": diary, mood, breathing and bedtime stories (1.18, assets/android/<id>.html); diary and mood are kept in localStorage capri.journal / capri.mood and ask for the lock.
 * - "friends": visits and challenges with friends (1.18, assets/android/friends.html), codes sent through any chat, kept in localStorage capri.friends.
 * - "lists": your voice lists (1.17.0, assets/android/lists.html), kept in localStorage capri.lists.
 * - "bills": your fixed payments and budgets (1.17.0, assets/android/bills.html), kept in localStorage capri.bills and capri.expenses.
 * - "calendar": Mi agenda (1.17.0, assets/android/calendar.html): tus eventos, el calendario del teléfono (solo lectura) y el plan del día.
 * - "widgets": Mis widgets (1.18, assets/android/widgets.html): los widgets a tu medida que le describiste, y cómo ponerlos en tu pantalla.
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
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true) // (CI only: tools/ci/room-cdp.mjs drives the room page in the emulator; never in the release)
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

                override fun onPageFinished(view: WebView, url: String?) { Hud.xmasInto(this@PageActivity, view) }

                // its page crashed or was killed for memory: this screen closes, not the whole app
                @android.annotation.TargetApi(26) // Android only calls this on 26+ (RenderProcessGoneDetail is an Android 8 class)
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
        if (page == "cook") window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) // (1.18) the kitchen page: the screen stays on while you cook
        view.loadUrl("https://$HOST/android/$page.html")
        if (page == "recap") Recap.markSeen(this) // (1.16.0) the campanita's card goes away once you've opened it
    }

    // (1.11.0, Emma: "cuando juegues en la app debe desaparecer la capri de encima, como opcional"): while
    // the games are in front, her floating self steps aside (Juegos › «Capri flotante mientras juegas»)
    private var gameFrom = 0L

    // (1.17) the pages that show what you said to her or your year with her ask for the lock like the app does
    private val sensitive get() = page in setOf("chatlog", "recap", "places", "habits", "moments", "lists", "bills", "calendar", "meetings", "care", "journal", "mood", "school", "friends", "meds")
    private var counted = false
    override fun onStart() {
        super.onStart()
        if (sensitive) { counted = true; AppLock.secure(window, this); AppLock.onStart(this) }
    }

    override fun onStop() {
        if (counted) { counted = false; AppLock.onStop(this) }
        super.onStop()
    }

    override fun onResume() {
        super.onResume()
        if (page == "games" && hideWhilePlaying(this)) CapriService.current?.overlay?.shy(true, "games")
        if (page == "games") gameFrom = android.os.SystemClock.elapsedRealtime()
        resumed = true // (1.16.2) the recap's music goes on again when you come back
        bedSync()
    }

    override fun onPause() {
        super.onPause()
        CapriService.current?.overlay?.shy(false, "games")
        // (1.17) «¿qué me perdí?»: leaving the games, her overlay may offer the summary (missed.js; nothing if you left it off)
        if (page == "games" && gameFrom > 0L) {
            CapriService.current?.overlay?.emit("missed:offer", org.json.JSONObject().put("kind", "game").put("ms", android.os.SystemClock.elapsedRealtime() - gameFrom).toString())
            gameFrom = 0L
        }
        resumed = false // (1.16.2) the recap's music pauses and her phrase stops when you leave
        recapStopPhrase()
        bedSync()
    }

    override fun onDestroy() {
        if (page == "circle") shot = null
        bedClose()
        recapStopPhrase()
        RecapName.release()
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

    private fun serve(path: String) = Decor.serve(this, path) ?: serveAsset(assets, path) // (1.18) her kept community decorations are served too

    // ---- (1.16.2, Tu recap) her recorded phrases, played here on the UI thread (a player per phrase, as the app's voice)
    private var recapPhrase: CapriVoiceClipPlayer? = null
    private var recapFocus: Compat.Focus? = null
    private var phraseSounding = false // her phrase is being said: the recap's music goes lower meanwhile
    // (1.16.3) your name, said right after her phrase (the intro's order): it waits for the phrase's end, 15 s at most
    private val mainHandler = Handler(Looper.getMainLooper())
    private var pendingName: (() -> Unit)? = null
    private val pendingNameTimeout = Runnable { runPendingName() }

    private fun recapPlay(lib: VoiceClipLibrary, clip: VoiceClip, event: String) {
        recapStopPhrase()
        recapTakeFocus()
        val player = CapriVoiceClipPlayer(lib)
        recapPhrase = player
        val volume = Store(this).configNumber("voiceClipVolume", 1.0).toFloat().coerceIn(0f, 1f)
        val speed = Store(this).configNumber("voiceClipSpeed", 1.0).toFloat().coerceIn(0.75f, 1.25f)
        val res = runCatching {
            player.playEvent("recap-$event", clip.eventId, clip.language, clip.emotion, volume = volume, speed = speed) { ev ->
                if (recapPhrase !== player) return@playEvent // (stopped or replaced: nothing more from it)
                when (ev.state) {
                    VoicePlaybackState.VOICE_STARTED -> { phraseSounding = true; bedApplyVolume() }
                    VoicePlaybackState.VOICE_FINISHED, VoicePlaybackState.VOICE_ERROR, VoicePlaybackState.VOICE_CANCELLED -> {
                        if (ev.state == VoicePlaybackState.VOICE_ERROR) Diag.add("W", "recap: her phrase $event: ${ev.error}")
                        recapPhrase = null
                        phraseSounding = false
                        bedApplyVolume()
                        recapDropFocus()
                        if (ev.state == VoicePlaybackState.VOICE_CANCELLED) dropPendingName() else runPendingName()
                    }
                    else -> {}
                }
            }
        }.getOrElse {
            Diag.add("W", "recap: her phrase $event: ${it.message}")
            null
        }
        if (res != ClipPlaybackResult.QUEUED) {
            if (res != null) Diag.add("W", "recap: her phrase $event didn't start (${res.name})")
            recapPhrase = null
            runCatching { player.stop() }
            recapDropFocus()
        }
    }

    /** Her phrase stops now (the recap is closed or paused, or a newer phrase takes its place). Main thread only. */
    private fun recapStopPhrase() {
        val p = recapPhrase
        recapPhrase = null
        phraseSounding = false
        if (p != null) runCatching { p.stop() }
        recapDropFocus()
        bedApplyVolume()
        dropPendingName()
        RecapName.cancel() // (the name, if it's being said, goes with her phrase)
    }

    /** (1.16.3) Your name: now, or right after her phrase if she's saying one (never over it). Main thread only. */
    private fun recapNameSoon(who: String, lang: String) {
        if (recapPhrase == null) {
            RecapName.say(this, who, lang)
            return
        }
        pendingName = { RecapName.say(this, who, lang) }
        mainHandler.removeCallbacks(pendingNameTimeout)
        mainHandler.postDelayed(pendingNameTimeout, 15_000L)
    }

    private fun runPendingName() {
        mainHandler.removeCallbacks(pendingNameTimeout)
        val say = pendingName ?: return
        pendingName = null
        say()
    }

    private fun dropPendingName() {
        mainHandler.removeCallbacks(pendingNameTimeout)
        pendingName = null
    }

    /** Others (a call, another app) lower or stop theirs while her phrase is said, as for a video. */
    private fun recapTakeFocus() {
        val audio = getSystemService(AudioManager::class.java) ?: return
        recapDropFocus()
        val req = Compat.Focus(audio, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK,
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build(), Handler(Looper.getMainLooper()), AudioManager.OnAudioFocusChangeListener { change ->
                if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) recapStopPhrase()
            })
        recapFocus = req
        req.request()
    }

    private fun recapDropFocus() {
        val req = recapFocus ?: return
        recapFocus = null
        req.abandon()
    }

    // ---- (1.16.2, Tu recap) the music under the slides: assets android/recap-bed.m4a, looping, lower while she talks.
    // It plays only while the page wants it (its 🔊) and the screen is in front; paused when you leave, released at the end.
    private var bed: MediaPlayer? = null
    private var bedReady = false
    private var bedWanted = false // the page's voice (and so its music) is on
    private var resumed = false   // the screen is in front

    private fun bedApplyVolume() {
        val p = bed ?: return
        if (!bedReady) return
        val v = if (phraseSounding) 0.07f else 0.18f
        runCatching { p.setVolume(v, v) }
    }

    private fun bedOpen() {
        if (bed != null) return bedSync()
        val afd = runCatching { assets.openFd("android/recap-bed.m4a") }
            .onFailure { Diag.add("W", "recap music: ${it.message}") }.getOrNull() ?: return
        val p = MediaPlayer()
        bed = p
        bedReady = false
        try {
            p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            p.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
            p.isLooping = true
            p.setOnPreparedListener { if (bed === it) { bedReady = true; bedSync() } }
            p.setOnErrorListener { _, what, extra ->
                Diag.add("W", "recap music: MediaPlayer $what/$extra")
                bedClose()
                true
            }
            p.prepareAsync()
        } catch (e: Exception) {
            Diag.add("W", "recap music: ${e.message}")
            bedClose()
        } finally {
            runCatching { afd.close() }
        }
    }

    /** Plays while wanted and in front; otherwise paused (never started before it's ready). */
    private fun bedSync() {
        val p = bed ?: return
        if (!bedReady) return
        bedApplyVolume()
        val should = bedWanted && resumed
        try {
            if (should && !p.isPlaying) p.start()
            else if (!should && p.isPlaying) p.pause()
        } catch (e: IllegalStateException) {
            Diag.add("W", "recap music: ${e.message}")
        }
    }

    private fun bedClose() {
        val p = bed ?: return
        bed = null
        bedReady = false
        runCatching { p.stop() }
        p.release()
    }

    private inner class Bridge {
    /** (1.18) Betas only: «acceso maestro» (master.js). The public/Play build never says yes. */
    @JavascriptInterface
    fun beta(): Boolean = Beta.isBetaBuild()

        /**
         * (1.18) «Compartir en la tienda» (routines.html): her own website opened in the browser, with the routine written into the form
         * (the text only; she reads it and sends it herself). Only https://capri-web-sdkn.vercel.app/…, nothing else.
         */
        @JavascriptInterface
        fun openUrl(url: String): Boolean {
            if (!url.startsWith("https://capri-web-sdkn.vercel.app/")) return false
            runOnUiThread { runCatching { startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))) } }
            return true
        }

        /** (1.18) «Ponerlo en mi pantalla» on Mis widgets: asks the launcher to pin that design; false when it can't (the page then shows the manual steps). */
        @JavascriptInterface
        fun widgetPin(id: String): Boolean = runCatching {
            CustomWidgets.pin(this@PageActivity, id).optBoolean("ok")
        }.getOrDefault(false)

        /** The app's language and what she calls you. */
        @JavascriptInterface
        fun info(): String = JSONObject()
            .put("lang", Lang.current(this@PageActivity))
            .put("motion", Store(this@PageActivity).configString("motion") ?: "auto")
            .put("name", CapriSettings.name(this@PageActivity))
            .put("easy", Easy.on(this@PageActivity)) // (1.18) «Modo fácil»: a11y.js zooms the page in
            .put("game", intent.getStringExtra(EXTRA_GAME) ?: "")
            .toString()

        /** Your chat history, oldest first. */
        // ---- (1.18) the community's decorations for her room (decor.html, Decor.kt) ----

        @JavascriptInterface
        fun decorList(): String = Decor.list(this@PageActivity).toString()

        /** Downloads and keeps one the store listed; answers window.__capriDecorDone(id, error). */
        @JavascriptInterface
        fun decorAdd(entry: String) {
            val meta = runCatching { JSONObject(entry) }.getOrNull() ?: return
            val id = meta.optString("id")
            Threads.make {
                val error = runCatching { Decor.add(this@PageActivity, meta) }.getOrElse { "error" }
                runOnUiThread {
                    web?.evaluateJavascript("window.__capriDecorDone && window.__capriDecorDone(${JSONObject.quote(id)}, ${if (error == null) "null" else JSONObject.quote(error)})", null)
                }
            }.start()
        }

        @JavascriptInterface
        fun decorDrop(id: String) = Decor.drop(this@PageActivity, id)

        /** The installation's id for the hearts (not the phone's). */
        @JavascriptInterface
        fun decorDevice(): String = Skins.device(this@PageActivity)

        @JavascriptInterface
        fun chatlog(): String = ChatLog.all(this@PageActivity).toString()

        @JavascriptInterface
        fun clearChatlog() = ChatLog.clear(this@PageActivity).let { }

        /** (1.17.0) Your fixed payments, as the page keeps them (JSON array): the phone's own copy for her warnings (Bills.kt). */
        @JavascriptInterface
        fun billsSync(json: String) = Bills.sync(this@PageActivity, json)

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

        /** (1.17.0) Mi agenda: el calendario del teléfono entre dos horas, solo para leer ("[]" salvo que lo hayas encendido). */
        @JavascriptInterface
        fun calendarBetween(from: Double, to: Double): String = Agenda.eventsBetween(this@PageActivity, from.toLong(), to.toLong()).toString()

        /** (1.17.0) si el interruptor del calendario está encendido (Ajustes › Agenda). */
        @JavascriptInterface
        fun calendarOn(): Boolean = Agenda.calendarOn(this@PageActivity)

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
            // (1.16.2) played here, not by the app's service: it says the same with the ringer on silent, and with
            // the service off too. Only the media volume (the one you turn down for a video) can silence it.
            if (!Store(c).configFlag("speak", true)) { Diag.add("I", "recap: her voice is off (Personalizar)"); return "" }
            val tag = CapriVoice.voiceLang(lang) ?: return ""
            if (!CapriVoice.clipsOn(c)) { Diag.add("I", "recap: her phrase $event: her voice clips are off"); return "" }
            val lib = CapriVoice.installed(tag) ?: run {
                CapriVoice.reload(c) // (the packs may not be read yet on this start)
                CapriVoice.installed(tag)
            }
            if (lib == null) {
                Diag.add("I", "recap: no $tag pack installed, her phrase $event isn't said")
                CapriVoice.ensureRecap(c, tag)
                return ""
            }
            val found = lib.listClips().firstOrNull { it.eventId == event || it.eventId.startsWith("$event.") }
            if (found == null) {
                Diag.add("I", "recap: her phrase $event isn't in her $tag pack")
                CapriVoice.ensureRecap(c, tag)
                return ""
            }
            val media = runCatching { c.getSystemService(AudioManager::class.java)?.getStreamVolume(AudioManager.STREAM_MUSIC) }.getOrNull()
            if (media == 0) {
                Diag.add("I", "recap: her phrase $event isn't said: the media volume is 0")
                return ""
            }
            runOnUiThread { recapPlay(lib, found, event) }
            return found.text
        }

        /** (1.16.0) Her voice stops (the recap is closed, or its voice is turned off). */
        @JavascriptInterface
        fun recapHush() {
            CapriService.current?.ears?.hushVoice("")
            runOnUiThread { recapStopPhrase() }
        }

        /** (1.16.3) Your name, said right after her phrase on the intro (the page asks for it there): by the cloud voice
         *  when it's set up (RecapName), else her voice on the phone, else the phone's. Never holds the slide. False when
         *  there's nothing to say (no name, her voice off, media volume at 0). */
        @JavascriptInterface
        fun recapName(name: String, lang: String): Boolean {
            val c = this@PageActivity
            val who = name.trim().take(40)
            if (who.isEmpty() || !Store(c).configFlag("speak", true)) return false
            val media = runCatching { c.getSystemService(AudioManager::class.java)?.getStreamVolume(AudioManager.STREAM_MUSIC) }.getOrNull()
            if (media == 0) {
                Diag.add("I", "recap: your name isn't said: the media volume is 0")
                return false
            }
            runOnUiThread { recapNameSoon(who, lang) }
            return true
        }

        /** (1.16.3) «¿Cómo te llamo?»: your name, kept as Ajustes keeps it (CapriSettings.setName). Returns the name kept, or
         *  "" when it isn't kept. The page draws its intro again with it. */
        @JavascriptInterface
        fun recapSetName(name: String): String {
            val c = this@PageActivity
            val clean = name.trim().take(24)
            if (clean.isEmpty()) return ""
            return runCatching {
                CapriSettings.setName(c, clean)
                CapriSettings.name(c)
            }.onFailure { Diag.add("W", "recap: name not kept: ${it.message}") }.getOrDefault("")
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

        /** (1.18) Amigos: a visit or challenge message (it carries a code) to the share sheet, so you send it through any chat. false when there is none. */
        @JavascriptInterface
        fun friendsShare(text: String): Boolean = runCatching {
            val msg = text.take(1000)
            if (msg.contains("CAPRI-AMIGOS-")) { // only what this screen makes
                runOnUiThread {
                    getSystemService(android.content.ClipboardManager::class.java)?.setPrimaryClip(android.content.ClipData.newPlainText("Capri", msg))
                    startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, msg), null))
                }
                true
            } else false
        }.getOrDefault(false)

        /** (1.18) Amigos: what you copied (the page is in front, so Android lets it read the clipboard). Only text, at most 1000 characters. */
        @JavascriptInterface
        fun friendsPaste(): String = runCatching {
            getSystemService(android.content.ClipboardManager::class.java)?.primaryClip?.getItemAt(0)?.coerceToText(this@PageActivity)?.toString()?.take(1000).orEmpty()
        }.getOrDefault("")

        // ---- (1.18) Amigos en vivo por Wi-Fi (Lan.kt, lan-core.js): only the friends page may use it, only when the person taps ----
        private fun lanOk() = page == "friends" || page == "games"
        @JavascriptInterface fun lanIp(): String = if (lanOk()) Lan.ip() else ""
        @JavascriptInterface fun lanHost(): Boolean = lanOk() && Lan.host({ l -> lanTell("line", l) }, { e -> lanTell("event", e) })
        @JavascriptInterface fun lanJoin(ip: String): Boolean = lanOk() && Lan.join(ip.trim().take(15), { l -> lanTell("line", l) }, { e -> lanTell("event", e) })
        @JavascriptInterface fun lanSend(line: String): Boolean = lanOk() && Lan.send(line)
        @JavascriptInterface fun lanOpen(): Boolean = lanOk() && Lan.isOpen.also { if (it) Lan.attach({ l -> lanTell("line", l) }, { e -> lanTell("event", e) }) }
        @JavascriptInterface fun lanClose() { if (lanOk()) Lan.close() }
        private fun lanTell(kind: String, value: String) {
            runOnUiThread { web?.evaluateJavascript("window.__capriLan && window.__capriLan(${JSONObject.quote(kind)}, ${JSONObject.quote(value)})", null) }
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

        /** (1.16.2) The recap's music on (its 🔊 with the voice) or off (🔇, or closed). Her phrases lower it while she talks. */
        @JavascriptInterface
        fun recapMusic(on: Boolean) = runOnUiThread {
            bedWanted = on
            if (on) bedOpen() else bedClose()
        }
    }

    companion object {
        const val HOST = "appassets.androidplatform.net"
        const val EXTRA_PAGE = "page"
        const val EXTRA_GAME = "game"
        const val PICK_MUSIC = 407 // (the music tab, MainActivity)
        const val PICK_MUSIC_FOLDER = 409
        private val PAGES = setOf("chatlog", "games", "minecraft", "neuro", "circle", "recap", "routines", "automations", "places", "habits", "moments", "lists", "bills", "calendar", "widgets", "meetings", "room", "decor", "care", "journal", "mood", "breathe", "stories", "cook", "school", "friends", "meds", "leave", "breaks")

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
                "m4a" -> "audio/mp4" // (1.16.2) the recap's music file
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
