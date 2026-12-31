package io.github.emmanuelquintana.capri

import android.util.Log
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * The page's line to Android (assets/android/native.js), as preload.js + ipcMain are on the
 * desktop. invoke(id, method, args) answers later through window.__capri.reply(id, ok, json);
 * an empty id is a call nobody waits on. Method names follow the desktop's IPC channels.
 */
class HostBridge(private val service: CapriService) {
    /** (1.18) Betas only: «acceso maestro» (master.js). The public/Play build never says yes. */
    @JavascriptInterface
    fun beta(): Boolean = Beta.isBetaBuild()

    val store = Store(service)
    val log = Diag
    private val actions = Actions(service, store)
    private val fetch = NativeFetch { channel, json -> service.overlay?.emit(channel, json) }
    private val worker = Executors.newSingleThreadExecutor(Threads.factory)
    // her eyes wait on Android's dialog (up to a minute or so): never in the way of everything else
    private val slow = Executors.newSingleThreadExecutor(Threads.factory)
    // (1.16.1, «no me responde y se quedó todo trabado») music that plays without opening its app waits for the app's
    // session (several seconds) and Home Assistant waits on the network: on their own thread, so her settings, memory,
    // keys and chat answers never queue behind them
    private val media = Executors.newSingleThreadExecutor(Threads.factory)
    private val reading = Executors.newSingleThreadExecutor(Threads.factory) // (1.17.0) links and voice notes (page.js, note.js)
    // (1.18) class and meeting notes: one session at a time, and a stop waits for the last window to be written down
    private val meeting = Executors.newSingleThreadExecutor(Threads.factory)

    @JavascriptInterface
    fun invoke(id: String, method: String, argsJson: String) {
        // (1.14.0) a recording (up to a minute) and her eyes wait on the slow thread: the others don't queue behind them
        val lane = when {
            method.startsWith("look:") || method == "audio:record" || method == "doctor:fish" -> slow
            // (1.17.0) a page being read and a voice note being written down take their time: on their own thread too
            method.startsWith("voicenote:") || method == "page:read" -> reading
            method.startsWith("meeting:") -> meeting
            method.startsWith("music:") || method == "home:request" || method.startsWith("link:") -> media
            else -> worker
        }
        lane.execute {
            try {
                val args: Any? = if (argsJson.isEmpty() || argsJson == "null") null else JSONArray("[$argsJson]").get(0)
                val result = handle(method, args)
                service.overlay?.reply(id, true, if (result == null || result == Unit) "null" else toJson(result))
            } catch (e: Exception) {
                if (e !is Actions.Unsupported) {
                    Log.w("capri", "$method failed: ${e.message}")
                    log.add("W", "$method: ${e.message}")
                }
                service.overlay?.reply(id, false, JSONObject().put("error", e.message ?: e.javaClass.simpleName).toString())
            }
        }
    }

    @JavascriptInterface
    fun fetchStart(id: String, url: String, method: String, headers: String, body: String) = fetch.start(id, url, method, headers, body)

    @JavascriptInterface
    fun fetchAbort(id: String) = fetch.abort(id)

    /** Modo ligero (Perf.kt), asked by her page as it starts (compat.js), before it draws anything. */
    /** (1.17) The app lock (AppLock.kt): her page asks, at each thing she'd say that hands something of yours over. */
    @JavascriptInterface
    fun locked(): Boolean = AppLock.gated(service)

    @JavascriptInterface
    fun lockLine(): String = Lang.wrap(service).getString(if (AppLock.isLocked(service)) R.string.lock_voice_line else R.string.lockscreen_voice_line)

    /** (1.18) «Pantalla bloqueada»: her page asks how it is set (lockscreen:status). */
    @JavascriptInterface
    fun lockScreenOn(): Boolean = LockScreen.blocked(service)

    @JavascriptInterface
    fun lite(): Boolean = Perf.lite(service)

    /** Her picture in 2D, without WebGL (1.9.1, Perf.flat): asked as her page starts (compat.js). */
    @JavascriptInterface
    fun flat(): Boolean = Perf.flat(service)

    private fun obj(args: Any?) = args as? JSONObject ?: JSONObject()

    /** (1.18, «Personas importantes») what her page shows: on, the names, how many held, and whether the notice access is given. */
    private fun vipState(): JSONObject = JSONObject()
        .put("supported", true)
        .put("on", ImportantPeople.on(service))
        .put("names", JSONArray(ImportantPeople.names(service)))
        .put("held", ImportantPeople.held)
        .put("allowed", CapriNotifications.allowed(service))

    /** The held count starts again; what is kept for «qué me perdí» goes too, unless that summary is on by itself. */
    private fun clearHeldPeople() {
        ImportantPeople.clearHeld()
        if (!NoticePolicy(service).missed) CapriNotifications.instance?.clearMissed()
    }

    private fun clipboard(): String {
        val latch = java.util.concurrent.CountDownLatch(1)
        var text = ""
        android.os.Handler(service.mainLooper).post {
            runCatching {
                val cm = service.getSystemService(android.content.ClipboardManager::class.java)
                text = cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(service)?.toString().orEmpty()
            }.onFailure { log.add("W", "clipboard: ${it.message}") }
            latch.countDown()
        }
        latch.await(3, java.util.concurrent.TimeUnit.SECONDS)
        return text.trim()
    }

    /** (1.17, «Dictar y pulir») The polished message on the clipboard, only when you tap Copy or say «copia». */
    private fun clipboardWrite(text: String): Boolean {
        if (text.isBlank() || text.length > 20_000) return false
        val latch = java.util.concurrent.CountDownLatch(1)
        var ok = false
        android.os.Handler(service.mainLooper).post {
            runCatching {
                service.getSystemService(android.content.ClipboardManager::class.java)
                    ?.setPrimaryClip(android.content.ClipData.newPlainText("Capri", text))
                ok = true
            }.onFailure { log.add("W", "clipboard: ${it.message}") }
            latch.countDown()
        }
        latch.await(3, java.util.concurrent.TimeUnit.SECONDS)
        return ok
    }

    private fun handle(method: String, args: Any?): Any? = when (method) {
        // her settings and her memory (config.js, main.js)
        // (1.12.2, Emma: "de la nada seleccionó el inglés") her language is always the app's (Ajustes › Idioma):
        // whatever else wrote config.json (a copy from your account, from the PC; her page's own old copy) doesn't change it
        "config:load" -> JSONObject(store.read(Store.CONFIG) ?: "{}").let { it.put("lang", Lang.forHer(service, it.optString("lang", "auto"))) }
        "lang:app" -> Lang.setApp(service, obj(args).optString("lang")) // her own menu's Idioma: the app's too
        "config:save" -> store.write(Store.CONFIG, obj(args).toString()).let { service.onConfig(obj(args)) }
        "memory:load" -> store.memory()
        "memory:save" -> store.write(Store.MEMORY, obj(args).toString())
        // (1.10.0) your chat history, on this phone only (ChatLog.kt, shown in the app)
        // (1.13.0, community: "cortocircuito") she hops through a few of your apps and comes back (Actions.shortCircuit)
        "apps:review" -> actions.appReview()
        "short:circuit" -> actions.shortCircuit().let { true }
        "msg:share" -> obj(args).let { actions.shareMessage(it.optString("app"), it.optString("pkg").takeIf { p -> p.isNotEmpty() && p != "null" }, it.optString("text")) }
        // (1.14.0) "mándale a Ana por WhatsApp…": the chat opened with the text ("direct" / "share" / "none", Actions.compose)
        "msg:compose" -> obj(args).let { actions.compose(it.optString("app"), it.optString("pkg").takeIf { p -> p.isNotEmpty() && p != "null" }, it.optString("number").takeIf { n -> n.isNotEmpty() && n != "null" }, it.optString("text")) }
        // (1.14.0) "busca X en Amazon / en Google Maps / en la Play Store…" (Actions.search)
        "search:do" -> obj(args).let { actions.search(it.optString("engine"), it.optString("query")) }
        "saver:set" -> service.setSaving(obj(args).optBoolean("on"))
        // (1.10.0) she uses your phone for you, if you turned it on (ControlService.kt)
        "control:state" -> ControlService.instance != null
        "pilot:state" -> BuildConfig.PILOT // (1.17.0) Pilot exists only in the APK, never in the Play build
        "control:do" -> obj(args).let { a ->
            val svc = ControlService.instance
            // (1.17, «Responder correos») mail = true: the Send of a mail app (ControlService.sendMessage), never another app's
            if (svc == null) false else { svc.act(a.optString("what"), a.optString("text"), a.optBoolean("mail")); true }
        }
        "control:settings" -> runCatching {
            service.startActivity(android.content.Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
        }.isSuccess
        "page:open" -> obj(args).optString("page").let { if (it == "games" || it == "chatlog" || it == "neuro" || it == "routines" || it == "automations" || it == "places" || it == "habits" || it == "moments" || it == "room" || it == "decor" || it == "lists" || it == "bills" || it == "calendar" || it == "widgets" || it == "care" || it == "journal" || it == "mood" || it == "breathe" || it == "stories" || it == "friends" || it == "meds" || it == "leave" || it == "breaks") PageActivity.open(service, it) }
        // (1.18, «Widgets a tu medida») the designs she drew for the home screen (CustomWidgets.kt): kept here to draw without the page
        "widget:sync" -> CustomWidgets.sync(service, obj(args).optJSONArray("designs")?.toString() ?: "[]").let { true }
        "widget:pin" -> CustomWidgets.pin(service, obj(args).optString("id"))
        "widget:placed" -> CustomWidgets.placed(service)
        "widget:remove" -> CustomWidgets.remove(service, obj(args).optString("id")).let { true }
        // (1.11.0) her sleep mode (Sleep.kt): "Capri, modo sueño / despiértame a las 7", and its state
        // (1.17 audit) whether Android lets her ring a reminder on the exact minute («Alarmas y recordatorios»), and the screen to turn it on
        "alarm:exact" -> Sleep.exact(service)
        "alarm:askExact" -> { Sleep.askExact(service); true }
        "sleep:start" -> Sleep.start(service, obj(args).optLong("alarm", 0L)).let { true }
        "sleep:stop" -> Sleep.stop(service) ?: JSONObject.NULL
        "sleep:state" -> JSONObject().put("on", Sleep.on(service)).put("start", Sleep.startedAt(service)).put("alarm", Sleep.alarmAt(service)).put("times", Sleep.wakes(service).length())
        // (Agenda.kt) a focus block of your activities runs now (or is programmed): she keeps quiet (focus.js, "focus:set" follows)
        "focus:state" -> JSONObject().put("on", Agenda.focusing(service))
        // (1.17) what on your calendar just ended, for her follow-up questions (initiative.js); empty without the calendar switch
        "agenda:recent" -> Agenda.recentEvents(service)
        // (1.17.0) Mi agenda y «qué tengo mañana»: el calendario del teléfono entre dos horas, solo para leer (calendar.js)
        "calendar:between" -> obj(args).let { Agenda.eventsBetween(service, it.optLong("from"), it.optLong("to")) }
        "calendar:state" -> JSONObject().put("on", Agenda.calendarOn(service))
        // (Zen.kt) "Capri, modo zen / modo concentración / focus mode": her focus mode, by a time or until it's turned off
        "zen:start" -> Zen.start(service, obj(args).optInt("minutes", 0)).let { true }
        "zen:stop" -> Zen.stop(service) ?: JSONObject.NULL
        "zen:state" -> JSONObject().put("on", Zen.on(service)).put("until", Zen.until(service))
        "neuro:add" -> Neuro.add(service, obj(args)) // (1.11.0) a braindance she recorded for you (neuro.js)
        "appchat:spoken" -> AppChat.spoken(obj(args))
        "appchat:reply" -> AppChat.deliver(obj(args)) // (1.11.0) her answer for the app's Chat tab
        "appchat:partial" -> AppChat.partial(obj(args)) // (1.11.8) her answer as her AI writes it
        "appchat:undone" -> AppChat.undone(obj(args)) // (1.17) what the Chat tab's «Deshacer» took back, said under the answer
        "chatlog:add" -> obj(args).let { ChatLog.add(service, it.optString("q"), it.optString("a"), it.optLong("at", System.currentTimeMillis()), it.optString("c"), it.optBoolean("p", false)) }
        // (1.16.0) Tu recap: a counter her page saw happen (voice commands, pats, songs); only the known ones (Recap.COUNTERS)
        "recap:bump" -> obj(args).let { Recap.count(service, it.optString("k")) }
        // (1.17.0) your fixed payments (bills.js) mirrored for her warnings with the app closed (Bills.kt, Agenda.kt)
        "bills:sync" -> Bills.sync(service, obj(args).optJSONArray("list")?.toString() ?: "[]")
        // (1.16.0) several conversations (Conversations.kt): which one is open and which exist, read by her page at start
        "conv:state" -> Conversations.state(service)
        // (1.17.0) «Capri, manda esto a mi compu»: pair, send, ask the PC for what it has for you, look for it on the Wi-Fi (Link.kt)
        "link:state" -> Link.state(service)
        "link:pair" -> JSONObject().put("name", Link.pair(service, obj(args).optString("code")))
        "link:send" -> obj(args).let { a ->
            val text = a.optString("text").trim()
            val kind = if ((text.startsWith("http://") || text.startsWith("https://")) && text.none { it.isWhitespace() }) "link" else "text"
            JSONObject().put("name", Link.send(service, kind, "", text.toByteArray()))
        }
        "link:forget" -> Link.unpair(service).let { true }
        "link:ping" -> JSONObject().put("found", Link.ping(service))
        "link:pull" -> JSONObject().put("got", Link.pull(service, force = true))
        "keys:seal" -> store.seal(obj(args).optString("value"))
        "keys:open" -> store.open(obj(args).optString("value"))
        // "Pegar" for her key box: what you copied (Android lets her read it while you type in her panel)
        "clipboard:read" -> clipboard()
        "clipboard:write" -> clipboardWrite(obj(args).optString("text"))
        "device:info" -> actions.deviceInfo()
        // (1.17.0) «Capri, revísate»: what she sees in herself (Doctor.kt), and one small fix from a closed list
        "doctor:facts" -> Doctor.facts(service)
        "doctor:fish" -> Doctor.fish(service) // (1.17.0) «prueba mi configuración»: your Fish key tried with one word
        "selftest:result" -> Doctor.deliver(obj(args)).let { true }
        "doctor:fix" -> Doctor.fix(service, obj(args).optString("id"))
        // (1.18) «Reportar con un toque» after a failed answer or an ears problem: the report dialog opens in MainActivity
        "report:quick" -> {
            val a = obj(args)
            QuickReport.open(service, a.optString("kind"), a.optString("code"))
            true
        }

        // her window
        "overlay:ready" -> { service.overlay?.ready(); service.onPageReady() }
        "overlay:alive" -> service.overlay?.alive()
        "share:take" -> ShareActivity.take() ?: JSONObject.NULL
        // (1.17.0) «Resume este enlace» (PageReader.kt: public pages only) and «resume esta nota de voz» (VoiceNote.kt: her ears, then her page asks)
        "page:read" -> if (AppLock.gated(service)) JSONObject().put("ok", false).put("code", "locked") else PageReader.read(obj(args).optString("url"))
        "voicenote:read" -> if (AppLock.gated(service)) JSONObject().put("ok", false).put("code", "locked") else VoiceNote.read(service, obj(args).optBoolean("rough"))
        "voicenote:wav" -> VoiceNote.wav()
        "voicenote:drop" -> VoiceNote.drop()
        // (1.18, «Capri, toma notas de la clase / de la reunión») her ears write it down, in RAM only (MeetingRecorder.kt).
        // Start, stop and take hand over what is heard, so they wait for the app lock like the voice notes do.
        "meeting:start" -> if (AppLock.gated(service)) JSONObject().put("ok", false).put("code", "locked") else MeetingRecorder.start(service)
        "meeting:pause" -> MeetingRecorder.pause(obj(args).optBoolean("on"))
        "meeting:stop" -> if (AppLock.isLocked(service)) JSONObject().put("ok", false).put("code", "locked") else MeetingRecorder.stop()
        "meeting:take" -> if (AppLock.isLocked(service)) JSONObject().put("ok", false).put("code", "locked") else MeetingRecorder.take()
        "meeting:state" -> MeetingRecorder.state()
        // (1.17.0) «foto del ticket»: the words of a receipt photo, read on the phone (Receipt.kt, receipt.js)
        "receipt:ocr" -> if (AppLock.gated(service)) JSONObject().put("ok", false).put("code", "error") else Receipt.read(obj(args).optString("image"))
        "overlay:restart" -> service.overlay?.restart(obj(args).optString("why", "her page asked"))
        "gpu:lost" -> Perf.gpuLost(service)
        "log" -> log.add(obj(args).optString("level", "E"), obj(args).optString("text"))
        "overlay:focus" -> service.overlay?.setFocusable(obj(args).optBoolean("on"))
        "overlay:blur" -> service.overlay?.setBlur(obj(args).optBoolean("on"))
        "overlay:haptic" -> service.overlay?.haptic(obj(args).optBoolean("soft"))
        "battery:now" -> service.batteryNow()
        "touch:regions" -> service.overlay?.setRegions(obj(args).optJSONArray("rects") ?: JSONArray(), obj(args).optDouble("dpr", 1.0))
        "notify:update" -> service.refreshNotification()
        "notify:wink" -> service.wink(obj(args).optString("line"), obj(args).optString("face"))
        "boot:set" -> Unit // read from her config by BootReceiver
        "app:quit" -> service.quit()

        // "Capri, …" (Ears.kt, listen.js): her answer out loud, the flashlight, her ears off
        "voice:say" -> service.ears?.say(obj(args).optString("text"), obj(args).optString("lang", "es-MX"), obj(args))
        // (1.11.0) Capri Voice V8: stop what she says, and her recorded phrases (CapriVoice.kt, voicelines.js)
        "voice:stop" -> service.ears?.hushVoice(obj(args).optString("id"))
        // (1.11.8) her neural voice loaded ahead, while her AI writes the answer
        "voice:warm" -> { CapriNeural.warm(service, obj(args).optString("lang", "es-MX")); FishVoice.warm(service) }
        "voice:packs" -> CapriVoice.catalog(service)
        // (1.17.x, «saluda por su nombre») is there a recorded clip for that name (its words only; the names are not in the catalog)
        "voice:hasName" -> CapriVoice.nameClip(service, obj(args).optString("lang", "es-MX"), obj(args).optString("name")) != null
        // (1.17, «Capri habla más») her phone's «No molestar» is on (voicelines-core.js: she says nothing of her own then)
        "voice:quiet" -> service.getSystemService(android.app.NotificationManager::class.java)
            ?.let { it.currentInterruptionFilter != android.app.NotificationManager.INTERRUPTION_FILTER_ALL } ?: false
        "voice:torch" -> service.ears?.torch(if (obj(args).isNull("on")) null else obj(args).optBoolean("on")) ?: JSONObject.NULL
        "voice:off" -> Ears.setEnabled(service, false, "she heard «deja de escuchar»")
        // (1.17) modo llamada: «llámame» / «cuelga» start and end the live conversation (callmode.js); Ears decides if the mic is free
        "voice:call" -> { Ears.setConversation(service, obj(args).optBoolean("on")); Ears.conversation }
        // (1.17.3) what her ears are doing right now (Ears.status): callmode.js ends a call that can't hear you, saying why
        "voice:callState" -> Ears.status
        // (1.17) «Dictar y pulir» (dictate.js): the mic open for a long message, her page keeps what it hears to itself
        "voice:dictate" -> Ears.setDictating(service, obj(args).optBoolean("on"))
        "voice:sound" -> service.ears?.sound()

        // her look at your screen (Eyes.kt): one picture, live on or off, how much it changed
        // (1.13.0, community: "círculo para buscar") the screen frozen (she steps aside first) and a page to circle something on
        "look:circle" -> {
            service.overlay?.shy(true, "circle")
            try {
                Thread.sleep(350)
                // (1.13.4) it used to end in silence when she couldn't see the screen yet (not allowed, screen off): now she says so
                val picture = runCatching { service.eyes.snap() }.onFailure { Diag.add("W", "circle: ${it.message}") }.getOrNull()
                if (picture == null) {
                    actions.toast(service.getString(R.string.circle_failed))
                    false
                } else {
                    PageActivity.shot = picture
                    PageActivity.open(service, "circle")
                    true
                }
            } finally {
                android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ service.overlay?.shy(false, "circle") }, 1200)
            }
        }
        // (1.13.0) GPT Live: a real-time voice chat with your own OpenAI key (GptLive.kt); only when asked
        "live:toggle" -> GptLive.toggle(service, obj(args).optString("instructions"))
        "live:status" -> JSONObject().put("running", GptLive.running).put("status", GptLive.status).put("hasKey", GptLive.hasKey(service))
        "look:snap" -> JSONObject().put("image", service.eyes.snap(obj(args).optLong("wait", 0).coerceIn(0, 10) * 1000, auto = obj(args).optBoolean("auto", false)))
        "audio:record" -> obj(args).let { a ->
            // (1.13.0) "source": "system" = what's playing on the phone (a video), else the microphone
            // (1.14.0) a video can be listened to for up to a minute, and "frame" adds one picture of the screen at its end
            val system = a.optString("source") == "system"
            if (system) {
                service.eyes.playbackAudio(a.optInt("seconds", 10).coerceIn(3, 60), a.optBoolean("frame"))?.let { h ->
                    JSONObject().put("audio", h.audio).apply { h.image?.let { put("image", it) } }
                } ?: JSONObject.NULL
            } else {
                service.ears?.record(a.optInt("seconds", 10).coerceIn(3, 15))?.let { JSONObject().put("audio", it) } ?: JSONObject.NULL
            }
        } // (1.12.0) a song near you
        "look:live" -> if (obj(args).optBoolean("on")) service.eyes.startLive() else service.eyes.stopLive().let { false }
        "look:changed" -> service.eyes.changed()

        // (1.14.0) her house: Home Assistant's address and token are set in Ajustes › Casa inteligente (HomeAssistant.kt)
        "home:status" -> HomeAssistant.status(service)
        "home:request" -> obj(args).let { a -> HomeAssistant.request(service, a.optString("method", "GET"), a.optString("path"), a.optString("body").takeIf { b -> b.isNotEmpty() && b != "null" }) }

        // (1.14.0) a Minecraft addon Capri made from your chat (minecraft.js): saved to Downloads and opened (Addons.kt)
        "addon:save" -> obj(args).let { a -> Addons.save(service, a.optString("name"), a.optString("b64")) }
        "addon:open" -> obj(args).let { a -> Addons.open(service, a.optString("name")) }

        // (1.17.0) a picture Capri drew or asked an AI for (image.js): kept in the gallery, opened in ibisPaint (ImageFiles.kt)
        "image:save" -> obj(args).let { a -> ImageFiles.save(service, a.optString("name"), a.optString("b64")) }
        "image:open" -> obj(args).let { a -> ImageFiles.open(service, a.optString("name"), a.optBoolean("ibis")) }
        "image:ibis" -> ImageFiles.ibisInstalled(service)

        // (1.14.0) "llama a mamá": the contacts (read here, decided in call-core.js) and the dialer (Contacts.kt)
        "contacts:status" -> Contacts.allowed(service)
        "contacts:list" -> Contacts.list(service)
        "contacts:ask" -> Contacts.ask(service).let { true }
        "clock:set" -> actions.setClock(obj(args)) // (1.14.0) an alarm or a timer, in the phone's clock app
        "call:dial" -> Contacts.dial(service, obj(args).optString("number"))

        // her hooks, her sounds, links
        "hooks:copy" -> obj(args).let { actions.copyHooksCommand(it.optString("assistant"), it.optBoolean("uninstall")) }
        "sounds:list" -> actions.sounds()
        "sounds:open" -> actions.toast(store.soundsDir.absolutePath)
        "open:url" -> actions.openUrl(obj(args).optString("url"))
        "music:explicit-spotify" -> obj(args).optString("query").let { query ->
            // (1.13.4) with another music app chosen, Spotify's account is not used behind its back
            // (1.14.0) the Settings choice of YouTube Music / Apple Music counts as "other" too, even with no app picked
            val other = store.configString("musicPkg")?.takeIf { it.isNotEmpty() && it != Actions.SPOTIFY }
                ?: store.configString("musicApp")?.takeIf { it in MusicApps.EXTERNAL }
            if (other == null && Spotify.connected(service)) {
                val id = Spotify.search(service, query).optJSONObject(0)?.optString("id")
                if (id.isNullOrEmpty()) false else {
                    Spotify.control(service, "play", id)
                    MusicService.send(service, "stop")
                    MusicLibrary.setSource(service, "spotify")
                    true
                }
            } else actions.playSong(query)
        }
        "music:choice" -> obj(args).let { request ->
            when (request.optString("op")) {
                "data" -> JSONObject().put("items", MusicLibrary.call(service, "list", JSONObject()))
                    .put("collections", MusicLibrary.call(service, "collections-load", JSONObject()))
                "play" -> MusicLibrary.call(service, "play", request.optJSONObject("data") ?: JSONObject())
                else -> error("music choice")
            }
        }
        "music:request" -> obj(args).let { MusicLibrary.perform(service, it.optString("query"), it.optBoolean("play")) }
        "music:external" -> obj(args).let { MusicLibrary.call(service, "open", it); true }
        // (1.14.0, community: "YouTube Music y Apple Music") a song in that service's app (or its search, see Actions.playSong)
        "music:app" -> obj(args).let { actions.playSong(it.optString("query"), it.optString("service")) }
        "app:open" -> actions.openApp()

        // the phone itself
        "pc:cpu" -> actions.cpu()
        "pc:do" -> actions.pcDo(obj(args))
        "apps:launchables" -> actions.launchables()
        "apps:music-default" -> actions.defaultMusicPkg() ?: ""
        "apps:launch" -> actions.launch(obj(args))
        "apps:media" -> (args as? String ?: "").let {
            MusicLibrary.command(service, it) || CapriNotifications.instance?.control(it) == true || actions.media(it)
        }
        // your notifications and your music (CapriNotifications.kt), once you allow it
        "notes:allowed" -> CapriNotifications.allowed(service)
        "notes:settings" -> actions.notificationAccess()
        "media:now" -> MusicService.now().takeIf { it.optBoolean("playing") } ?: CapriNotifications.instance?.media() ?: JSONObject()
        "media:control" -> obj(args).optString("action").let {
            MusicLibrary.command(service, it) || CapriNotifications.instance?.control(it) == true || actions.media(it)
        }
        "media:open" -> CapriNotifications.instance?.openPlayer() ?: false
        // (1.17) «¿qué me perdí?»: the summary's notices (kept in memory only when you turned it on, never a bank's)
        "missed:state" -> NoticePolicy(service).let { JSONObject().put("on", it.missed || ImportantPeople.active(service)).put("ai", it.missed && it.missedAi).put("allowed", CapriNotifications.allowed(service)) }
        "missed:get" -> if (NoticePolicy(service).missed || ImportantPeople.active(service)) CapriNotifications.instance?.missed(obj(args).optLong("since")) ?: JSONArray() else JSONArray()
        "missed:clear" -> { CapriNotifications.instance?.clearMissed(); true }
        // (1.18, «Personas importantes») the people she announces (ImportantPeople.kt): on, the names, how many messages she held
        "vip:state" -> vipState()
        "vip:set" -> obj(args).let { a ->
            if (a.has("on")) {
                ImportantPeople.setOn(service, a.optBoolean("on"))
                if (!a.optBoolean("on")) clearHeldPeople()
            }
            a.optJSONArray("names")?.let { arr -> ImportantPeople.setNames(service, (0 until arr.length()).map { arr.optString(it) }) }
            if (a.has("add")) ImportantPeople.add(service, a.optString("add"))
            if (a.has("remove")) ImportantPeople.remove(service, a.optString("remove"))
            vipState()
        }
        "vip:clear" -> { clearHeldPeople(); true }
        // (1.18, «Seguir mis paquetes») on/off and the notice access; the notices themselves come as «parcel:notice» (CapriNotifications)
        // (1.18, «Resumen de partida») the phone's own temperature, battery and thermal state while you play (GameWatch.vitals); no FPS: Android doesn't give them
        "game:vitals" -> service.games?.vitals() ?: JSONObject()
        // (1.18, «Subtítulos») the video you pick: its sound cut in 60 s pieces (SubsAudio.kt); the answer to «subs:pick» comes as the event «subs:ready»
        "subs:pick" -> {
            service.startActivity(android.content.Intent(service, SubsPickActivity::class.java).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
            JSONObject().put("started", true)
        }
        "subs:chunk" -> SubsAudio.chunk(service, obj(args).optInt("i", -1)) ?: JSONObject.NULL
        "subs:clear" -> { SubsAudio.clear(service); true }
        "parcels:state" -> NoticePolicy(service).let { JSONObject().put("on", it.parcels).put("allowed", CapriNotifications.allowed(service)) }
        // (1.17, «Responder correos») the last mail notices (kept in memory, never a bank's) and the draft in the mail app (Actions.composeMail)
        "mail:state" -> NoticePolicy(service).let { JSONObject().put("supported", true).put("on", it.mail).put("reply", it.mailReply).put("ai", it.mailReply && it.mailReplyAi).put("allowed", CapriNotifications.allowed(service)).put("control", ControlService.instance != null) }
        "mail:last" -> if (AppLock.gated(service) || !NoticePolicy(service).mailReply) JSONArray() else CapriNotifications.instance?.mailBox() ?: JSONArray()
        "mail:compose" -> if (AppLock.gated(service)) "none" else obj(args).let { a ->
            actions.composeMail(a.optString("to"), a.optString("subject"), a.optString("body"), a.optString("pkg").takeIf { p -> p.isNotEmpty() && p != "null" })
        }
        "note:open" -> CapriNotifications.instance?.open(obj(args).optString("key")) ?: false
        "note:reply" -> obj(args).let { a -> CapriNotifications.instance?.reply(a.optString("who"), a.optString("text").take(1000)) } ?: JSONObject.NULL // (1.12.0)
        // (1.18, «Modo coche») the car: her settings and the Bluetooth devices (CarMode.kt, BluetoothWatch.kt); what she kept to read
        "car:status" -> CarMode.status(service)
        "car:set" -> obj(args).let { a ->
            if (a.has("enabled")) CarMode.setEnabled(service, a.optBoolean("enabled"))
            if (a.has("full")) CarMode.setFull(service, a.optBoolean("full"))
            if (a.has("anywhere")) CarMode.setAnywhere(service, a.optBoolean("anywhere"))
            a.optJSONArray("devices")?.let { arr ->
                CarMode.setDevices(service, (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }.toSet())
            }
            if (a.has("now")) CarMode.setManual(service, a.optBoolean("now"))
            CarMode.status(service)
        }
        // (1.18, «Llegué bien») the home Wi-Fi and who to tell (ArriveWatch.kt); arrive.js asks for this when the phone gets home
        "arrive:status" -> ArriveWatch.status(service)
        "arrive:set" -> obj(args).let { a ->
            if (a.has("who")) ArriveWatch.setContact(service, a.optString("who"), a.optString("app", ArriveWatch.app(service)))
            if (a.optBoolean("saveHome")) ArriveWatch.saveHome(service)
            if (a.optBoolean("forgetHome")) ArriveWatch.forgetHome(service)
            if (a.has("enabled")) ArriveWatch.setEnabled(service, a.optBoolean("enabled")) else ArriveWatch.refresh(service)
            ArriveWatch.status(service)
        }
        "car:inbox" -> if (AppLock.gated(service)) JSONArray() else CarMode.inbox(service)
        "car:listen" -> obj(args).let { a -> CarMode.listenFor(service, a.optLong("ms", 0L).coerceIn(0L, 60_000L)); true }
        // (1.18, «Practicar idiomas») her ears in the language you practice (PracticeMic.kt); 0 lets go, even when locked
        "practice:listen" -> obj(args).let { a ->
            if (AppLock.isLocked(service) && a.optLong("ms", 0L) > 0L) false else { PracticeMic.listenFor(service, a.optLong("ms", 0L).coerceIn(0L, 60_000L), a.optString("lang")); true }
        }
        // (1.18, «Modo intérprete») the language her ears listen in on each turn ('' ends it); the app lock ends it, like car:inbox
        "interp:lang" -> if (AppLock.isLocked(service)) { Ears.setInterpreter(service, null); false } else obj(args).let { a -> Ears.setInterpreter(service, a.optString("tag").takeIf { it.isNotBlank() }); true }

        // Android never lets an app close another one: her "close Discord" answers with this
        "apps:list" -> JSONArray()
        "apps:find" -> null
        "apps:close" -> JSONObject().put("error", "Android does not let apps close other apps")

        else -> throw Actions.Unsupported(method)
    }

    private fun toJson(v: Any): String = when (v) {
        is JSONObject, is JSONArray -> v.toString()
        is String -> JSONObject.quote(v)
        JSONObject.NULL -> "null"
        else -> v.toString()
    }

    fun shutdown() {
        fetch.shutdown()
        worker.shutdownNow()
        slow.shutdownNow()
        media.shutdownNow()
        reading.shutdownNow()
        meeting.shutdownNow()
    }
}
