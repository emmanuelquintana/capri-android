package io.github.emmanuelquintana.capri

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import org.json.JSONObject

/**
 * Capri's process, as main.js is on the desktop: her window (Overlay), the hook server Claude
 * Code reaches (HookServer), and her "tray icon", which on a phone is this service's notification:
 * Menu, Put away / Bring back (Ctrl+Alt+C), Quit.
 */
class CapriService : Service() {
    override fun attachBaseContext(newBase: android.content.Context) = super.attachBaseContext(Lang.wrap(newBase))

    var overlay: Overlay? = null
        private set
    private lateinit var bridge: HostBridge
    private var hooks: HookServer? = null
    private var visible = true
    /** Her drawing is on screen (not hidden from the notification): the peek stays away then (1.13.0). */
    val onScreen get() = visible
    var ears: Ears? = null
        private set
    var games: GameWatch? = null // gamer mode on its own, when you open a game (GameWatch.kt)
    private var audioWatch: AudioWatch? = null // headphones plugged in or out, told to her page (AudioWatch.kt)
    val eyes by lazy { eyesMade = true; Eyes(this) } // her look at your screen, only when you ask (Eyes.kt)
    private var eyesMade = false

    private var screenOffAt = 0L
    private var shake: Shake? = null
    private val screen = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    screenOffAt = System.currentTimeMillis()
                    Sleep.screenOff(context) // (1.11.0) her sleep mode counts it
                    LockScreen.screenOff() // (1.18) her screen over the lock screen goes with it
                    overlay?.pause()
                    shake?.set(false)
                    // su mirada en vivo se para con la pantalla apagada (sin pantalla no hay nada que mirar, y la captura
                    // gasta batería). No se reanuda al encenderla: volver a capturar pediría otra vez el permiso de Android
                    if (eyesMade && eyes.live) { eyes.stopLive(); overlay?.emit("look:stopped", "{}") }
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    if (intent.action == Intent.ACTION_SCREEN_ON) { Sleep.screenOn(context); LockScreen.screenOn(context) } // (1.18) «Pantalla bloqueada»
                    if (intent.action == Intent.ACTION_USER_PRESENT) LockScreen.unlocked()
                    if (intent.action == Intent.ACTION_USER_PRESENT) Zen.unlocked(context) // (Zen.kt) an unlock, counted in her zen mode
                    overlay?.resume()
                    shake?.set(true)
                    rebindNotes()
                    // how long the phone was put down (her breaks: phone-care.js)
                    if (screenOffAt > 0) {
                        val off = System.currentTimeMillis() - screenOffAt
                        screenOffAt = 0L
                        overlay?.emit("screen:on", JSONObject().put("offMs", off).toString())
                    }
                }
            }
            ears?.update() // her ears only with the screen on
        }
    }

    // the battery, as Android tells every app (no permission): her alerts when it's charged or low
    private var lastBattery = ""
    /** La batería ahora mismo (-1 si Android no lo dice): sus oídos pasivos descansan con poca carga (Ears.update). */
    @Volatile var batteryPercent = -1
        private set
    @Volatile var batteryCharging = false
        private set
    private val battery = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            val level = intent.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1)
            val scale = intent.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 100)
            if (level < 0 || scale <= 0) return
            val status = intent.getIntExtra(android.os.BatteryManager.EXTRA_STATUS, -1)
            val plugged = intent.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0
            val percent = Math.round(level * 100f / scale)
            val charging = plugged || status == android.os.BatteryManager.BATTERY_STATUS_CHARGING
            batteryPercent = percent
            batteryCharging = charging
            val key = "$percent/$charging"
            if (key == lastBattery) return
            lastBattery = key
            ears?.update() // (poca batería: sus oídos pasivos descansan, Ears.update)
            overlay?.emit("battery:update", JSONObject().put("percent", percent).put("charging", charging)
                .put("full", status == android.os.BatteryManager.BATTERY_STATUS_FULL).toString())
        }
    }
    // (1.10.0) an app uninstalled: she fires her beam at it (laser.js). Its name is looked up while it
    // was still there (the list of your apps her page keeps), here only its package.
    private val removed = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) return // (an update, not gone)
            val pkg = intent.data?.schemeSpecificPart ?: return
            if (pkg == packageName) return
            overlay?.emit("phone:removed", JSONObject().put("pkg", pkg).toString())
        }
    }

    /**
     * (1.10.0) Your notifications and music card missing on some phones (Xiaomi, HyperOS) until a heavy
     * game was opened: Android had let go of her notification listener and didn't bind it again. Asked
     * to, when she starts and each time the screen comes on.
     */
    fun rebindNotes() {
        if (CapriNotifications.instance != null || !CapriNotifications.allowed(this)) return
        runCatching {
            android.service.notification.NotificationListenerService.requestRebind(android.content.ComponentName(this, CapriNotifications::class.java))
            Diag.add("I", "notifications: asked Android to connect her again")
        }
    }

    /** The battery right now, for her page when it's (re)loaded. */
    fun batteryNow() {
        lastBattery = ""
        registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.let { battery.onReceive(this, it) }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
            runCatching { hot(getSystemService(android.os.PowerManager::class.java)!!.currentThermalStatus) }
    }

    // (1.12.0, Emma: "me decía que mi cpu estaba al 85") the phone getting warm (Android 10+): her page draws less
    // often (saver.js), and her passive ears rest when it's very hot (Ears.update) until it cools down
    @Volatile var thermal = 0
        private set
    private fun hot(status: Int) {
        thermal = status
        overlay?.emit("phone:hot", JSONObject().put("level", status).toString())
        ears?.update() // (muy caliente: sus oídos pasivos descansan)
    }
    private val thermalListener: Any? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
        android.os.PowerManager.OnThermalStatusChangedListener { st ->
            if ((st >= android.os.PowerManager.THERMAL_STATUS_MODERATE) != (thermal >= android.os.PowerManager.THERMAL_STATUS_MODERATE))
                Diag.add("I", "phone ${if (st >= android.os.PowerManager.THERMAL_STATUS_MODERATE) "warm ($st): she goes lighter" else "cool again ($st)"}")
            hot(st)
        } else null

    override fun onBind(intent: Intent?): IBinder? = null

    // Android running short: her page drops what it can reload (her intro's drawings, her effects'
    // canvas), so Android has no reason to close her
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_RUNNING_LOW) overlay?.trim()
        // (1.15) the neural ears' engines (Parakeet alone is ~650 MB) go too: they load again when her ears need them
        if (level >= TRIM_MEMORY_RUNNING_LOW && level != TRIM_MEMORY_UI_HIDDEN) runCatching { io.github.emmanuelquintana.capri.ears2.EngineCache.releaseAll() }
        // (1.11.0, V8.5) her neural voice's model (~1 GB) goes first; it loads again on her next answer.
        // (1.11.8) Not on TRIM_MEMORY_UI_HIDDEN (20): that only means the app's screens went to the background,
        // which happened every time you left the app, and her next answer had to load the model all over again.
        if (level >= TRIM_MEMORY_RUNNING_LOW && level != TRIM_MEMORY_UI_HIDDEN) CapriNeural.release("memory")
    }

    override fun onLowMemory() {
        super.onLowMemory()
        overlay?.trim()
        runCatching { io.github.emmanuelquintana.capri.ears2.EngineCache.releaseAll() }
        CapriNeural.release("memory")
    }

    // (1.15) swiped away from the recent apps: some phones then stop her service. She asks to come back at once.
    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        if (Watchdog.wanted(this)) Watchdog.comeBackSoon(this)
    }

    override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
        super.onConfigurationChanged(newConfig)
        overlay?.turned()
    }

    override fun onCreate() {
        super.onCreate()
        AudioRoutes.loadOut(this)
        Diag.init(this)
        Perf.noteWebView(this) // (1.17) Android 7: the WebView's version and package, read once
        running = true
        current = this
        CapriVoice.keepFresh(this) // (1.17) her phrases up to date in the background, even with the app closed
        // (1.16) the notification first: Android gives a few seconds after the start, and a slow first run after an
        // update («la app no responde») must not use them up. «wanted» is set in onStartCommand, not here: a start
        // nobody asked for (an alarm, the app's chat) must not turn her watchdog back on after a «Salir».
        createChannel()
        startForegroundCompat()
        bridge = HostBridge(this)
        // (1.14.x) keys saved before the Keystore fallback: sealed the new way, before her page reads them (small, quick)
        runCatching { bridge.store.upgradeSecrets() }.onFailure { Diag.add("W", "key: upgrade failed (${it.javaClass.simpleName})") }
        visible = bridge.store.configFlag("visible", true)
        Diag.add("I", "service started (Android ${Build.VERSION.RELEASE}, API ${Build.VERSION.SDK_INT})")
        // (1.16) these ask the system (a binder call each): not on the screen's thread
        Threads.make {
            runCatching { Watchdog.schedule(this) }
            runCatching { Watchdog.learnFromExit(this) }
            // (1.13.0) why the system closed her last time (memory, a crash, a restriction): in the log a bug report carries
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) runCatching {
                getSystemService(android.app.ActivityManager::class.java)?.getHistoricalProcessExitReasons(packageName, 0, 2)?.forEach {
                    Diag.add("I", "last exit: reason ${it.reason} (${it.description ?: "-"}) importance ${it.importance}")
                }
            }
        }.start()
        checkUpdates()
        CapriWidget.update(this, visible)
        if (!Settings.canDrawOverlays(this)) {
            Diag.add("E", "no permission to show over other apps")
            // no right to be on top: the app asks for it (MainActivity), she starts from there
            stopSelf()
            return
        }
        overlay = try {
            Overlay(this, bridge).also { it.show() }
        } catch (e: Exception) {
            Diag.add("E", "her window could not open: ${e.message}")
            null
        }
        ears = Ears(this).also { it.update() }
        // (1.18, «Modo coche») the car's Bluetooth: a chosen device connects → car mode (BluetoothWatch.kt, CarMode.kt)
        runCatching {
            BluetoothWatch.start(this) { _, _, _ -> CarMode.refresh(this) }
            CarMode.attach(this)
        }.onFailure { Diag.add("W", "car: ${it.message}") }
        // (1.18, «Llegué bien») the home Wi-Fi: when you get back, she offers to tell the person you chose (ArriveWatch.kt)
        runCatching { ArriveWatch.refresh(this) }.onFailure { Diag.add("W", "arrive: ${it.message}") }
        // (1.12.0) a shake of the phone: she reacts (shake.js)
        shake = Shake(this) { overlay?.emit("phone:shaken", "{}") }.also { it.set(true) }
        games = GameWatch(this).also { it.start() }
        Zen.resume(this) // (Zen.kt) a zen mode still on goes on where it was
        hooks =HookServer(this) { evt -> overlay?.emit("claude:event", evt) }.also { it.start() }
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) registerReceiver(screen, filter, RECEIVER_NOT_EXPORTED)
        else registerReceiver(screen, filter)
        val power = IntentFilter(Intent.ACTION_BATTERY_CHANGED)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) registerReceiver(battery, power, RECEIVER_NOT_EXPORTED)
        else registerReceiver(battery, power)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) runCatching {
            getSystemService(android.os.PowerManager::class.java)!!.addThermalStatusListener(mainExecutor, thermalListener as android.os.PowerManager.OnThermalStatusChangedListener)
        }
        // (a system broadcast: exported, or Android 14 never hands it over)
        val gone = IntentFilter(Intent.ACTION_PACKAGE_REMOVED).apply { addDataScheme("package") }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) registerReceiver(removed, gone, RECEIVER_EXPORTED)
        else registerReceiver(removed, gone)
        // (AudioWatch.kt) headphones plugged in or out: her page is told; nothing is said for those already there at start
        audioWatch = AudioWatch(this) { json -> overlay?.emit("audio:headphones", json) }.also { it.start() }
        rebindNotes()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // (1.16) she's «wanted» only when somebody asked for her (the app, her widget, a tile, boot): not for a quit,
        // nor for a start the system made on its own (null intent) or an alarm/chat that only needed her page for a moment.
        if (intent != null && intent.action != ACTION_QUIT && !intent.getBooleanExtra(EXTRA_AUTO, false)) Watchdog.setWanted(this, true)
        when (intent?.action) {
            ACTION_MENU -> command("menu")
            ACTION_TOGGLE -> command("toggle")
            ACTION_SUMMON -> if (pageReady) command("summon") else queued = "summon"
            ACTION_QUIT -> quit()
            ACTION_CHAT -> if (pageReady) command("chat") else queued = "chat" // (her widget can start her with it)
            ACTION_LOOK -> if (pageReady) command("look") else queued = "look"
            ACTION_SETUP -> if (pageReady) command("setupChat") else queued = "setupChat"
            ACTION_WARDROBE -> if (pageReady) command("wardrobe") else queued = "wardrobe"
            // something shared with her (ShareActivity): her page takes it (share.js)
            ACTION_SHARE -> if (pageReady) shared() else shareQueued = true
            // debug builds only (the service isn't exported otherwise): what she'd hear, for tests
            ACTION_HEAR -> if (BuildConfig.DEBUG) overlay?.emit("capri:heard", JSONObject().put("text", intent.getStringExtra("text") ?: "").toString())
            // (as if your phone were playing something, or that kind of app were in front: react.js)
            ACTION_AGENDA -> if (BuildConfig.DEBUG) Agenda.demo(this)
            ACTION_NEURALTEST -> if (BuildConfig.DEBUG) CapriNeural.selfTest(this)
            ACTION_VOICETEST -> if (BuildConfig.DEBUG) VoiceSelfTest.run(this)
            // (1.11.7, debug only) her voice in the real moments, for tools/ci/voice-flows.sh: the phone on vibrate,
            // one of her lines as a moment of hers (voicelines.js), a message in the app's Chat tab (appchat.js)
            ACTION_FLOWTEST -> if (BuildConfig.DEBUG) when (intent.getStringExtra("do")) {
                "ringer" -> runCatching {
                    val audio = getSystemService(android.media.AudioManager::class.java)
                    audio.ringerMode = if (intent.getStringExtra("mode") == "vibrate") android.media.AudioManager.RINGER_MODE_VIBRATE else android.media.AudioManager.RINGER_MODE_NORMAL
                    android.util.Log.i("CapriVoiceTest", "ringer=${audio.ringerMode}")
                }.onFailure { android.util.Log.i("CapriVoiceTest", "ringer failed ${it.message}") }
                "moment" -> overlay?.emit("debug:moment", JSONObject().put("pool", intent.getStringExtra("pool") ?: "").toString())
                "chat" -> AppChat.ask(this, intent.getStringExtra("text") ?: "")
                // her answer as listen.js/chatvoice.js send it (kind answer): the engine you picked says it
                "say" -> ears?.say(intent.getStringExtra("text") ?: "", intent.getStringExtra("lang") ?: "en-US",
                    JSONObject().put("id", intent.getStringExtra("id") ?: "flow-say").put("kind", "answer"))
            }
            ACTION_SENSE -> if (BuildConfig.DEBUG) overlay?.emit("phone:activity", JSONObject().put("sound", intent.getBooleanExtra("sound", false)).put("kind", intent.getStringExtra("kind") ?: "").toString())
        }
        return START_STICKY
    }

    // a command for her page from the app's screen, held until her page is up
    @Volatile var pageReady = false
        private set
    @Volatile private var queued: String? = null

    /** (1.12.2) settings from the app's screens while her page was starting (or starting again): sent once it's up.
     *  It may have read config.json before they were written there, and would save its old copy over them. */
    private val settingsQueued = mutableListOf<String>()

    fun queueSettings(json: String) = synchronized(settingsQueued) { if (settingsQueued.size < 40) settingsQueued.add(json) }

    /** (1.12.2) her page was dropped (a fresh one coming): until it says it's up, nothing goes to it. */
    fun pageGone() { pageReady = false }

    fun onPageReady() {
        pageReady = true
        val held = synchronized(settingsQueued) { settingsQueued.toList().also { settingsQueued.clear() } }
        for (json in held) overlay?.emit("settings:apply", json)
        // after her intro, so her panel doesn't land on top of her first hello
        queued?.let { queued = null; android.os.Handler(mainLooper).postDelayed({ command(it) }, 6000) }
        if (shareQueued) { shareQueued = false; android.os.Handler(mainLooper).postDelayed({ shared() }, 6000) }
        AppChat.flush(this) // (1.11.0) what you wrote in the app's Chat while she was starting
    }

    private var shareQueued = false
    private fun shared() = overlay?.emit("share:in", "{}")

    private fun command(name: String) = overlay?.emit("capri:command", JSONObject().put("name", name).toString())

    /** Her settings changed (host.js saved them): what the notification shows may have too. */
    fun onConfig(cfg: JSONObject) {
        // Chat reminders are persisted by the renderer.  Re-plan immediately so creating,
        // editing or cancelling one also updates the post-reboot AlarmManager schedule.
        if (cfg.has("reminders")) Agenda.plan(this)
        val g = cfg.optBoolean("gamer", false)
        if (g != gamer) {
            gamer = g
            ears?.update() // gamer mode: no ears (the game's sound and your voice chat are yours)
        }
        val v = cfg.optBoolean("visible", true)
        if (v != visible) {
            visible = v
            refreshNotification()
            CapriWidget.update(this, visible)
        }
    }

    /** (1.10.0) Battery saver, from her page (saver.js): what costs battery the most rests until you charge. */
    fun setSaving(on: Boolean) {
        if (on == saving) return
        saving = on
        Diag.add("I", if (on) "battery saver: on" else "battery saver: off")
        ears?.update()
        if (on) {
            if (eyesMade) eyes.stopLive()
            games?.stop()
        } else games?.start()
    }

    /** Her ears switched on or off (the app's Settings), or the mic allowed: her service's type too. */
    fun voiceChanged() {
        startForegroundCompat()
        ears?.update()
    }

    fun refreshNotification() {
        getSystemService(NotificationManager::class.java)!!.notify(NOTIFICATION_ID, buildNotification())
    }

    fun quit() {
        Watchdog.setWanted(this, false) // you closed her: nobody brings her back
        Watchdog.cancelComeBack(this)
        // (1.16) her window goes now, not only when Android gets to onDestroy
        overlay?.destroy()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        running = false
        // (1.16) her window first, and every step on its own: one that threw left her invisible window over the screen,
        // taking the taps of whatever was under it.
        runCatching { overlay?.destroy() }
        overlay = null
        runCatching { CapriNeural.cancel() }
        runCatching { CapriNeural.release("stop") }
        ticker.removeCallbacks(check)
        ticker.removeCallbacks(newsTick)
        if (current === this) current = null
        Diag.add("I", "service stopped")
        runCatching { CapriWidget.update(this) }
        try { unregisterReceiver(screen) } catch (_: Exception) {}
        try { unregisterReceiver(battery) } catch (_: Exception) {}
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) runCatching {
            getSystemService(android.os.PowerManager::class.java)!!.removeThermalStatusListener(thermalListener as android.os.PowerManager.OnThermalStatusChangedListener)
        }
        try { unregisterReceiver(removed) } catch (_: Exception) {}
        runCatching { audioWatch?.stop() }
        audioWatch = null
        runCatching { hooks?.stop() }
        GptLive.stopFor(this)
        runCatching { CarMode.detach(this) }
        runCatching { BluetoothWatch.stop(this) }
        runCatching { ArriveWatch.stop(this) }
        runCatching { ears?.destroy() }
        ears = null
        runCatching { shake?.set(false) }
        shake = null
        runCatching { games?.stop() }
        games = null
        runCatching { if (eyesMade) eyes.destroy() }
        if (::bridge.isInitialized) runCatching { bridge.shutdown() }
        super.onDestroy()
    }

    // ---------- her notification: the tray icon's place ----------

    private fun createChannel() {
        val nm = getSystemService(NotificationManager::class.java)!!
        Compat.channel(nm, CHANNEL, getString(R.string.channel_name), NotificationManager.IMPORTANCE_LOW) {
            configureChannel(this)
        }
    }

    /** Only run from Compat.channel, which calls its configure lambda on 26+ only (NotificationChannel setters are Android 8 API). */
    @android.annotation.TargetApi(26)
    private fun configureChannel(ch: android.app.NotificationChannel) {
        ch.description = getString(R.string.channel_desc)
        ch.setShowBadge(false)
    }

    /** (1.13.0, community: "la app se cierra sola") Android may refuse a foreground start (a restart from the background,
     *  a type it isn't ready for): that used to crash her service. Now it falls back to the plain one, or just logs. */
    private fun startForegroundCompat() {
        try {
            startForegroundTyped()
        } catch (e: Exception) {
            Diag.add("E", "foreground refused: ${e.javaClass.simpleName} ${e.message}")
            // (1.18.1) never the untyped call on 29+: it asks for every type in the manifest and fails again
            runCatching {
                val type = Compat.fallbackForegroundType(Build.VERSION.SDK_INT)
                if (type >= 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(NOTIFICATION_ID, buildNotification(), type) else startForeground(NOTIFICATION_ID, buildNotification())
            }.onFailure { Diag.add("E", "foreground failed again: ${it.message}") }
        }
    }

    private fun startForegroundTyped() {
        val n = buildNotification()
        // the microphone, only while her ears are on (and allowed): Android shows it's in use
        val mic = (Ears.requested(this) || ears?.held == true) && Ears.allowed(this)
        // and the screen capture, only while her eyes are open (Eyes.kt)
        val cast = if (Eyes.projecting && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION else 0
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val special = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE or cast
            try {
                startForeground(NOTIFICATION_ID, n, if (mic) special or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else special)
            } catch (e: Exception) {
                Diag.add("W", "microphone not allowed for her service now: ${e.message}")
                startForeground(NOTIFICATION_ID, n, special)
            }
        } else if ((mic || cast != 0) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            startForeground(NOTIFICATION_ID, n, (if (mic) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0) or cast)
        } else if (cast != 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, n, cast)
        } else {
            startForeground(NOTIFICATION_ID, n)
        }
    }

    private fun pending(action: String, code: Int) = PendingIntent.getService(
        this, code, Intent(this, CapriService::class.java).setAction(action),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    // a newer release: her notification, and she says so on screen too (host.js)
    private val ticker = android.os.Handler(android.os.Looper.getMainLooper())
    private val check = Runnable { checkUpdates() }

    private fun checkUpdates() {
        Updater.checkInBackground(this) { r -> newRelease(r) }
        watchNews()
        Link.refreshShareEntry(this)
        watchLink()
        UpdateJob.schedule(this)
        ticker.removeCallbacks(check)
        ticker.postDelayed(check, Updater.CHECK_EVERY + 60_000)
    }

    // (1.15.7) «Noticias y avances»: a notification and her word; a look every half hour while her service is up
    private val newsTick = Runnable { watchNews() }

    private fun watchNews() {
        NewsWatch.check(this) { items -> newNews(items) }
        ticker.removeCallbacks(newsTick)
        ticker.postDelayed(newsTick, 30L * 60L * 1000L)
    }

    // (1.17.0) your paired PC: does it have something for this phone? Cheap (it backs off to 10 min when the PC is off)
    private val linkTick = Runnable { watchLink() }

    private fun watchLink() {
        Link.poll(this)
        ticker.removeCallbacks(linkTick)
        ticker.postDelayed(linkTick, 45_000L)
    }

    /** A newer release just found: she says so on screen too (host.js). */
    fun newRelease(r: Updater.Release) {
        val json = JSONObject().put("version", r.version).put("notes", r.notes).toString()
        ticker.postDelayed({ overlay?.emit("capri:update", json) }, if (pageReady) 0 else 20_000)
    }

    /** (1.15.7) New «Noticias y avances» just found: she says it on screen too (host.js: capri:news, her phrase news.new). */
    fun newNews(items: List<NewsFeed.Item>) {
        val json = org.json.JSONObject().put("count", items.size).put("title", items.firstOrNull()?.title.orEmpty()).toString()
        ticker.postDelayed({ overlay?.emit("capri:news", json) }, if (pageReady) 0 else 20_000)
    }

    // her last word, for her notification (a wink in your notification shade): what she said, her face
    private var wink: String? = null
    private var winkFace = "smug"
    private var winkAt = 0L
    private val faces = HashMap<String, android.graphics.Bitmap?>()

    fun wink(line: String, face: String) {
        wink = line.take(200)
        winkFace = face
        winkAt = System.currentTimeMillis()
        refreshNotification()
        // an old line doesn't stay there for hours: back to how she is after a while
        ticker.removeCallbacks(winkGone)
        ticker.postDelayed(winkGone, WINK_FOR)
    }

    private val winkGone = Runnable { wink = null; refreshNotification() }

    private fun face(name: String): android.graphics.Bitmap? = faces.getOrPut(name) {
        val file = if (name in FACES) "face-$name.png" else "capri-face.png"
        runCatching { assets.open("capri/assets/capri/$file").use { android.graphics.BitmapFactory.decodeStream(it) } }.getOrNull()
    }

    private fun buildNotification(): Notification {
        val said = wink?.takeIf { visible }
        return Compat.builder(this, CHANNEL, NotificationManager.IMPORTANCE_LOW)
            .setSmallIcon(R.drawable.ic_notify)
            .setContentTitle(if (said != null) "Capri" else getString(R.string.notify_title))
            .setContentText(said ?: if (visible) getString(R.string.notify_text) else getString(R.string.notify_text_hidden))
            .also { b ->
                if (said != null) {
                    b.setStyle(Notification.BigTextStyle().bigText(said))
                    b.setWhen(winkAt).setShowWhen(true)
                } else b.setShowWhen(false)
                face(if (said != null) winkFace else "smug")?.let { b.setLargeIcon(it) }
            }
            // her colours: the shade shows her plate in ink, with her yellow (not as a live update:
            // Android 16 only promotes notifications that aren't colorized)
            .setColor(Hud.INK)
            .also { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) it.setColorized(!LiveBar.wanted(this)) } // Android 8+ only
            .setContentIntent(pending(ACTION_MENU, 1)) // a tap on it is a click on her tray icon: her menu
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .also { if (LiveBar.wanted(this)) it.addAction(Notification.Action.Builder(null, getString(R.string.live_chat), LiveBar.chat(this)).build()) }
            .addAction(Notification.Action.Builder(null, getString(R.string.action_menu), pending(ACTION_MENU, 2)).build())
            .addAction(Notification.Action.Builder(null, getString(if (visible) R.string.action_hide else R.string.action_show), pending(ACTION_TOGGLE, 3)).build())
            .addAction(Notification.Action.Builder(null, getString(R.string.action_quit), pending(ACTION_QUIT, 4)).build())
            .also { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) it.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE) }
            // (1.11.0, Emma: "en Samsung o los que tengan islas dinámicas, unas interacciones en su píldora, como
            // en la Now Bar, depende del dispositivo y si está disponible"): a live update on Android 16+
            .also { LiveBar.promote(this, it, if (said != null) winkFace else "smug", visible) }
            .build()
    }

    companion object {
        /** Her gamer mode is on (her page's config): small in a corner, no ears. */
        @Volatile
        var gamer = false
            private set
        /** (1.10.0) Battery saver on (saver.js): her ears, her live look and her app watch rest. */
        @Volatile var saving = false
            private set
        @Volatile
        var running = false
            private set
        @Volatile
        var current: CapriService? = null
            private set
        private const val CHANNEL = "capri"
        private const val NOTIFICATION_ID = 1
        private const val WINK_FOR = 10 * 60 * 1000L
        const val ACTION_MENU = "capri.MENU"
        const val ACTION_TOGGLE = "capri.TOGGLE"
        const val ACTION_SUMMON = "capri.SUMMON" // (1.10.0) Android's accessibility button: out of nowhere
        const val ACTION_QUIT = "capri.QUIT"
        const val EXTRA_AUTO = "capri.auto"
        const val ACTION_SETUP = "capri.SETUP"
        const val ACTION_WARDROBE = "capri.WARDROBE" // the app's Settings: open her wardrobe on her
        const val ACTION_CHAT = "capri.CHAT"
        const val ACTION_LOOK = "capri.LOOK" // her widget: look at my screen
        const val ACTION_HEAR = "capri.HEAR"
        const val ACTION_FLOWTEST = "capri.FLOWTEST" // (1.11.7, debug only) her voice in the real moments
        const val ACTION_VOICETEST = "capri.VOICETEST" // (1.11.3, debug only) VoiceSelfTest: «Bajar su voz» + a phrase out loud
        const val ACTION_NEURALTEST = "capri.NEURALTEST" // (V8.5, debug only) CapriNeural.selfTest
        const val ACTION_SENSE = "capri.SENSE"
        const val ACTION_AGENDA = "capri.AGENDA" // (debug: her class notification now)
        const val ACTION_SHARE = "capri.SHARE"
        private val FACES = setOf("aside", "calm", "laugh", "look", "many", "smug", "wide")

        /** (1.16) [auto]: the start wasn't asked for by you (an alarm, a message in the app's Chat): she isn't «wanted» by it. */
        fun start(context: Context, action: String? = null, auto: Boolean = false) {
            Compat.startForeground(context, Intent(context, CapriService::class.java).setAction(action).putExtra(EXTRA_AUTO, auto))
        }

        fun send(context: Context, action: String) {
            context.startService(Intent(context, CapriService::class.java).setAction(action))
        }
    }
}
