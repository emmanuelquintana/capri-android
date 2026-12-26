package io.github.emmanuelquintana.capri

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.media.AudioManager
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import org.json.JSONObject

/**
 * Gamer mode on its own: only if you turned it on (Ajustes › Modo gamer › Al abrir un juego) and
 * gave her "Acceso de uso". Every few seconds, with the screen on, she asks Android which app is
 * in front; when it's one its store calls a game, her gamer mode goes on, and off again a little
 * after you leave it. Only the name of the app in front is read, nothing of what's in it, and it
 * never leaves the phone.
 *
 * 1.9.0, her reactions by herself (react.js): every few seconds her page is also told whether
 * something is playing sound (music, a video: AudioManager, no permission needed) and, only with
 * "Acceso de uso" already given, what kind of app is in front (game, video, music, social), never
 * which one.
 */
class GameWatch(private val service: CapriService) {
    private val main = Handler(Looper.getMainLooper())
    private var onByMe = false   // gamer mode is on because of a game (not because you asked)
    private var leftAt = 0L      // when the game stopped being in front
    private var lastApp = ""
    private var dismissed = ""   // the game you turned gamer mode off in
    private val games = HashMap<String, Boolean>()
    private val kinds = HashMap<String, String>()
    private var told = "" // what her page was last told (react.js)

    private val tick = object : Runnable {
        override fun run() {
            runCatching { check() }.onFailure { Diag.add("W", "games: ${it.message}") }
            main.postDelayed(this, if (BankGuard.active(service)) FAST else EVERY)
        }
    }

    fun start() {
        BankGuard.leave(service) // (1.16) her switches still off from before a close: back on (a bank in front turns them off again)
        main.removeCallbacks(tick)
        main.postDelayed(tick, if (BankGuard.active(service)) FAST else EVERY)
    }

    // (1.16) a bank hid her and the watcher stops (battery saver, "Acceso de uso" revoked): she comes back
    private fun releaseBank() {
        if (shyFor.isNotEmpty()) {
            shyFor = ""
            service.overlay?.shy(false)
            BankGuard.leave(service)
        }
    }

    fun stop() {
        main.removeCallbacks(tick)
        releaseBank()
    }

    private fun check() {
        if (!service.getSystemService(PowerManager::class.java)!!.isInteractive) return
        val usage = allowed(service)
        if (usage) {
            val app = front() ?: lastApp
            if (app != lastApp) Diag.add("I", "in front: ${app.ifEmpty { "(home or nothing)" }} (${kind(app).ifEmpty { "app" }})")
            lastApp = app
            gamerCheck(app)
            bankCheck(app)
        } else {
            if (onByMe) gamer(false)
            releaseBank() // (1.16) no usage access: nothing tells us a bank left, so she doesn't stay hidden
        }
        // what's going on on your phone, for her reactions
        val sound = runCatching { service.getSystemService(AudioManager::class.java)!!.isMusicActive }.getOrDefault(false)
        val kind = if (usage && lastApp.isNotEmpty()) kind(lastApp) else ""
        val now = JSONObject().put("sound", sound).put("kind", kind).put("app", if (lastApp.contains("minecraft", ignoreCase = true)) "minecraft" else "").toString()
        if (!service.pageReady) told = "" // (a fresh page is told again)
        else if (now != told) {
            told = now
            service.overlay?.emit("phone:activity", now)
        }
    }

    /**
     * (1.18, «Resumen de partida») what the phone itself says while you play, asked by her page (gamesession.js) about once a
     * minute: the battery's temperature and level, Android's thermal state and, with "Acceso de uso" already given, the name of
     * the game in front. All of it comes from Android's own battery and power services. Nothing is read from the game, no
     * overlay is drawn over it and nothing is hooked into it, so an anti-cheat has nothing to see. FPS is not here: Android
     * only gives them to the app that draws them, so the page says "not available" and never invents a number.
     */
    fun vitals(): JSONObject {
        val out = JSONObject()
        runCatching {
            val i = service.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val tenths = i?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE) ?: Int.MIN_VALUE
            if (tenths != Int.MIN_VALUE && tenths in 1..1200) out.put("temp", tenths / 10.0)
            val level = i?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val scale = i?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
            if (level >= 0 && scale > 0) out.put("percent", level * 100 / scale)
            val plug = i?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
            out.put("charging", plug != 0)
        }
        out.put("thermal", if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) service.thermal else -1)
        val app = lastApp
        out.put("game", if (app.isNotEmpty() && isGame(app)) runCatching {
            service.packageManager.getApplicationLabel(service.packageManager.getApplicationInfo(app, 0)).toString().take(60)
        }.getOrDefault("") else "")
        return out
    }

    private fun gamerCheck(app: String) {
        if (!enabled(service)) {
            if (onByMe) gamer(false)
            return
        }
        gamerSwitch(app)
    }

    private fun gamerSwitch(app: String) {
        val playing = app.isNotEmpty() && isGame(app)
        val now = System.currentTimeMillis()
        // you turned it off yourself during this game: not again until another app comes in front
        if (onByMe && !CapriService.gamer) {
            onByMe = false
            if (playing) dismissed = app
        }
        if (app != dismissed) dismissed = ""
        when {
            playing && app == dismissed -> Unit
            playing && !CapriService.gamer -> {
                Diag.add("I", "games: $app in front, gamer mode on")
                gamer(true)
            }
            playing -> leftAt = 0L
            onByMe && CapriService.gamer -> {
                if (leftAt == 0L) leftAt = now
                // a quick look at a message mid-game doesn't end it
                if (now - leftAt > LEAVE_AFTER) {
                    Diag.add("I", "games: left the game, gamer mode off")
                    gamer(false)
                }
            }
        }
    }

    // (1.10.0) a bank or payments app in front: she steps out of its way (Overlay.shy)
    private var shyFor = ""
    private fun bankCheck(app: String) {
        val bank = app.isNotEmpty() && isBank(app)
        if (bank && shyFor != app) {
            shyFor = app
            Diag.add("I", "bank app in front ($app): she hides")
            service.overlay?.shy(true)
            BankGuard.enter(service)
        } else if (!bank && shyFor.isNotEmpty()) {
            shyFor = ""
            service.overlay?.shy(false)
            BankGuard.leave(service)
        }
    }

    private val banks = HashMap<String, Boolean>()
    private fun isBank(pkg: String): Boolean = banks.getOrPut(pkg) { looksLikeBank(service, pkg) }

    private fun gamer(on: Boolean) {
        leftAt = 0L
        val ok = CapriSettings.tell(JSONObject().put("gamer", on)) // only while her page is up
        onByMe = on && ok
    }

    // The app in front, from what Android says came to the front or went away in the last minute:
    // null when nothing happened (the same app is still there), "" when the one in front went away
    // and nothing it can name came after (the home screen often says nothing).
    private fun front(): String? {
        val usm = service.getSystemService(UsageStatsManager::class.java) ?: return null
        val now = System.currentTimeMillis()
        val events = usm.queryEvents(now - 60_000, now)
        val e = UsageEvents.Event()
        var cur: String? = null
        var seen = false
        @Suppress("DEPRECATION")
        val resumed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) UsageEvents.Event.ACTIVITY_RESUMED else UsageEvents.Event.MOVE_TO_FOREGROUND
        @Suppress("DEPRECATION")
        val paused = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) UsageEvents.Event.ACTIVITY_PAUSED else UsageEvents.Event.MOVE_TO_BACKGROUND
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            val pkg = e.packageName ?: continue
            if (pkg in OVERLAYS || pkg == service.packageName) continue // floating panels, not where you are
            when (e.eventType) {
                resumed -> { cur = pkg; seen = true }
                paused -> if (pkg == cur || cur == null) { cur = ""; seen = true }
            }
        }
        return if (seen) cur else null
    }

    // what kind of app: a game, a video one (TikTok, YouTube…), music, social; "" for the rest
    private fun kind(pkg: String): String = kinds.getOrPut(pkg) {
        if (pkg.isEmpty()) return@getOrPut ""
        if (isGame(pkg)) return@getOrPut "game"
        VIDEO.firstOrNull { pkg.startsWith(it) }?.let { return@getOrPut "video" }
        val info = runCatching { service.packageManager.getApplicationInfo(pkg, 0) }.getOrNull() ?: return@getOrPut ""
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@getOrPut ""
        when (info.category) {
            ApplicationInfo.CATEGORY_VIDEO -> "video"
            ApplicationInfo.CATEGORY_AUDIO -> "music"
            ApplicationInfo.CATEGORY_SOCIAL -> "social"
            else -> ""
        }
    }

    // a game, as its store filed it (or as it says of itself)
    private fun isGame(pkg: String): Boolean = games.getOrPut(pkg) {
        if (pkg == service.packageName || pkg.startsWith("com.samsung.android.game.")) return@getOrPut false // Samsung's game tools aren't the game
        // cloud gaming (1.9.1, from the community: Boosteroid didn't count): their stores file them as
        // tools or entertainment, but what's in front is a game
        if (CLOUD.any { it in pkg.lowercase() }) return@getOrPut true
        val info = runCatching { service.packageManager.getApplicationInfo(pkg, 0) }.getOrNull() ?: return@getOrPut false
        @Suppress("DEPRECATION")
        val flagged = info.flags and ApplicationInfo.FLAG_IS_GAME != 0
        flagged || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && info.category == ApplicationInfo.CATEGORY_GAME)
    }

    companion object {
        private const val EVERY = 8000L // (batería: cada 8 s; el guardia de bancos sigue cada 1,5 s)
        private const val FAST = 1500L // (1.16) bank guard: step aside before the bank looks
        // banks and payments, by their package or their name (Latin America, Brazil, Spain, the US…)
        private val BANK = Regex("bank|banco|banca|bancolombia|bbva|santander|banorte|banamex|citibanamex|scotiabank|hsbc|itau|bradesco|caixa|nubank|nu\\.production|picpay|mercadopago|mercadolibre\\.wallet|nequi|daviplata|\\.uala|brubank|paypal|venmo|cashapp|squareup\\.cash|zelle|revolut|transferwise|wise\\.android|inter\\.android|c6bank|bancointer|sicoob|sicredi|banrisul|interbank|yape|coppel|azteca|spin\\.oxxo|hey\\.banco|openbank|bankinter|sabadell|bancosantander|lacaixa|kutxa|unicaja|ibercaja|com\\.chase|wellsfargo|bofa|capitalone|usaa|tinkoff|sberbank|alfabank|raiffeisen", RegexOption.IGNORE_CASE)
        private val BANK_NAME = Regex("\\b(banco|bank|banca|banking|banque|банк)\\b", RegexOption.IGNORE_CASE)
        /** A bank or payments app, by its package or its name (also ControlService: she never acts in one). */
        fun looksLikeBank(context: android.content.Context, pkg: String): Boolean {
            val label = runCatching {
                context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(pkg, 0)).toString()
            }.getOrDefault("")
            return BANK.containsMatchIn(pkg) || BANK_NAME.containsMatchIn(label)
        }
        private const val LEAVE_AFTER = 10_000L
        // panels that float over the app you're in (the notification shade, Samsung's game tools):
        // their coming and going doesn't mean you left your game
        private val OVERLAYS = setOf("com.android.systemui", "com.samsung.android.game.gametools", "com.samsung.android.game.gos")
        private const val PREF = "autoGamer"
        // cloud gaming and remote play apps, by a piece of their package name
        private val CLOUD = listOf(
            "boosteroid", "geforcenow", "xcloud", "xboxone.smartglass", "gamepass", "steamlink", "limelight",
            "moonlight", "remoteplay", "parsec", "shadow.mobile", "playstation.remote", "amazon.luna", "cloudgaming",
            "netboom", "gloud", "cloudplay", "nowgg", "blacknut",
        )
        // short videos and streams, whatever category they filed themselves under
        private val VIDEO = listOf(
            "com.zhiliaoapp.musically", "com.ss.android.ugc", "com.google.android.youtube", "com.netflix.",
            "com.instagram.android", "tv.twitch.", "com.amazon.avod", "com.disney.", "com.kwai.", "com.crunchyroll.",
        )

        fun enabled(context: Context) = context.getSharedPreferences("app", Context.MODE_PRIVATE).getBoolean(PREF, false)

        fun setEnabled(context: Context, on: Boolean) {
            context.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putBoolean(PREF, on).apply()
        }

        /** "Acceso de uso" given to her (Android's special access, in its Settings). */
        fun allowed(context: Context): Boolean {
            val ops = context.getSystemService(AppOpsManager::class.java) ?: return false
            @Suppress("DEPRECATION")
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
                ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
            else ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
            return mode == AppOpsManager.MODE_ALLOWED
        }
    }
}
