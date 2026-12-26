package io.github.emmanuelquintana.capri

import android.app.ActivityManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import android.provider.Settings
import android.view.KeyEvent
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.net.Inet4Address
import java.util.Locale

/**
 * What she does to the phone itself, when her renderer asks: the Android side of the desktop's
 * launch.js, system.js and apps.js. Same requests, same shapes of answers; where Android doesn't
 * let an app do it (closing other apps, shutting the phone down), the desktop's own "no".
 */
class Actions(private val context: Context, private val store: Store) {

    class Unsupported(what: String) : Exception("$what is not possible on Android")

    fun deviceInfo(): JSONObject {
        val am = context.getSystemService(ActivityManager::class.java)!!
        val mem = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        return JSONObject()
            .put("lang", Locale.getDefault().toLanguageTag())
            .put("ram", mem.totalMem)
            .put("sdk", Build.VERSION.SDK_INT)
            .put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
            .put("termux", installed(TERMUX))
            .put("roblox", installed("com.roblox.client"))
    }

    private fun installed(pkg: String) = try {
        context.packageManager.getPackageInfo(pkg, 0)
        true
    } catch (_: PackageManager.NameNotFoundException) {
        false
    }

    /** A link, in whatever app handles it (throws when nothing does: launch.js falls back to the web). */
    /** Her app, in front (her quick menu's "Open the app"). */
    fun openApp() {
        context.startActivity(Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
    }

    /**
     * (1.14.0, "ponme una alarma a las 7" / "temporizador de 5 minutos") The phone's own clock app sets it, silently
     * (no screen unless the clock app insists): { kind: "alarm", hour, minute } or { kind: "timer", seconds }.
     */
    fun setClock(req: JSONObject): Boolean {
        val intent = when (req.optString("kind")) {
            "alarm" -> {
                val h = req.optInt("hour", -1)
                val m = req.optInt("minute", -1)
                if (h !in 0..23 || m !in 0..59) return false
                // (1.17 audit) «de lunes a viernes» / «todos los días»: 0 = domingo … 6 = sábado → Calendar.SUNDAY (1) … SATURDAY (7)
                val days = req.optJSONArray("days")?.let { a -> ArrayList<Int>().apply { for (i in 0 until a.length()) { val d = a.optInt(i, -1); if (d in 0..6) add(d + 1) } } }
                Intent(android.provider.AlarmClock.ACTION_SET_ALARM)
                    .putExtra(android.provider.AlarmClock.EXTRA_HOUR, h)
                    .putExtra(android.provider.AlarmClock.EXTRA_MINUTES, m)
                    .putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, "Capri")
                    .apply { if (!days.isNullOrEmpty()) putIntegerArrayListExtra(android.provider.AlarmClock.EXTRA_DAYS, days) }
            }
            "timer" -> {
                val sec = req.optInt("seconds", 0)
                if (sec !in 1..86400) return false
                Intent(android.provider.AlarmClock.ACTION_SET_TIMER)
                    .putExtra(android.provider.AlarmClock.EXTRA_LENGTH, sec)
                    .putExtra(android.provider.AlarmClock.EXTRA_MESSAGE, "Capri")
            }
            else -> return false
        }
        intent.putExtra(android.provider.AlarmClock.EXTRA_SKIP_UI, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching { context.startActivity(intent) }.recoverCatching {
            // a clock app that wants its own screen: show it (the alarm is already filled in)
            intent.removeExtra(android.provider.AlarmClock.EXTRA_SKIP_UI)
            context.startActivity(intent)
        }.isSuccess
    }

    fun openUrl(url: String) {
        val uri = Uri.parse(url)
        if (uri.scheme.isNullOrEmpty() || uri.scheme == "javascript" || uri.scheme == "file" || uri.scheme == "content") {
            throw IllegalArgumentException("not a link")
        }
        // (1.13.0, community: "elegir la app de música y de vídeo, no la predeterminada") the app you chose, if it takes it
        preferred(uri)?.let { pkg ->
            if (runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage(pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) return
        }
        context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /** The video app (links to YouTube) or the music app (Spotify, YouTube Music, Deezer, TIDAL) you picked in Ajustes, if any. */
    private fun preferred(uri: Uri): String? {
        val host = (uri.host ?: "").lowercase()
        val key = when {
            host == "music.youtube.com" || host == "music.apple.com" || host.endsWith("spotify.com") || uri.scheme == "spotify" || host.endsWith("deezer.com") || host.endsWith("tidal.com") -> "musicPkg"
            host.endsWith("youtube.com") || host == "youtu.be" -> "videoPkg"
            else -> return null
        }
        return store.configString(key)?.takeIf { installed(it) }
    }

    /**
     * (1.10.1) "en Spotify solo la busca y ya": the song itself, playing. Android's "play from search"
     * (what the Assistant uses: "pon X en Spotify"), aimed at Spotify, which looks it up and plays it.
     * False when Spotify isn't there or won't take it (her page then opens the search, as before).
     */
    fun playSong(query: String, service: String? = null): Boolean {
        val q = query.trim().take(200)
        if (q.isEmpty()) return false
        fun intent(pkg: String?) = Intent(android.provider.MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH)
            .apply { if (pkg != null) setPackage(pkg) }
            .putExtra(android.app.SearchManager.QUERY, q)
            .putExtra(android.provider.MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        // (1.14.0, community: "pon X en YouTube Music" / "en Apple Music") the service named: its app, else its search in the web
        val named = service?.takeIf { it in MusicApps.EXTERNAL }
        val namedPkg = named?.let { MusicApps.pkgFor(it) }
        if (named != null && namedPkg != null && !installed(namedPkg)) {
            runCatching { openUrl(MusicApps.searchUrl(named, q)) }
            toast(context.getString(R.string.music_not_installed, MusicApps.label(named)))
            return true
        }
        val chosen = namedPkg
            ?: store.configString("musicPkg")?.takeIf { installed(it) }
            // (1.14.0) the Settings choice alone (no app picked): YouTube Music / Apple Music by its package
            ?: store.configString("musicApp")?.takeIf { it in MusicApps.EXTERNAL }?.let { MusicApps.pkgFor(it) }?.takeIf { installed(it) }
        // (1.13.4, community: "le pido música de un artista y solo abre YouTube") the app you chose first, whichever it is
        // (any music app that takes "play from search"), then the phone's own music app; never YouTube from here
        // (an explicit YouTube Music / Apple Music never hands the song to another app)
        val tries = if (named != null) listOfNotNull(chosen) else listOfNotNull(chosen ?: SPOTIFY.takeIf { installed(it) }, defaultMusicPkg()).distinct()
        for (pkg in tries) if (runCatching { context.startActivity(intent(pkg)) }.isSuccess) return true
        // (1.14.0) it won't search from here: its own search page opens in that app
        chosen?.let { pkg ->
            val svc = MusicApps.serviceForPkg(pkg)?.takeIf { it in MusicApps.EXTERNAL }
            if (svc != null && runCatching {
                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(MusicApps.searchUrl(svc, q))).setPackage(pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                }.isSuccess) return true
        }
        // it won't search from here: its app opens and she says so (never a silent nothing)
        val open = chosen ?: defaultMusicPkg()
        if (open != null) {
            val launch = context.packageManager.getLaunchIntentForPackage(open)
            if (launch != null && runCatching { context.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess) {
                val name = runCatching { context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(open, 0)).toString() }.getOrDefault(open)
                toast(context.getString(R.string.music_search_unsupported, name, q))
                return true
            }
        }
        return false
    }

    /** (1.13.4) The phone's own music app (the one Android opens for "music"), if it has one: its package. */
    fun defaultMusicPkg(): String? = runCatching {
        val main = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC)
        context.packageManager.resolveActivity(main, 0)?.activityInfo?.packageName
            ?.takeIf { it != "android" && !it.contains("resolver", true) && it != context.packageName }
    }.getOrNull()

    /**
     * (1.10.0) "Mándale a Ana por WhatsApp que ya voy" (asks.js): that app opens with the message
     * written, and you pick who and send it. Android has no way for an app to send it for you, and
     * she wouldn't: you always see it first. SMS: the phone's messages app. No such app: Android's
     * share sheet with the text.
     */
    fun shareMessage(app: String, pkg: String?, text: String): Boolean {
        val flags = Intent.FLAG_ACTIVITY_NEW_TASK
        if (app == "sms") {
            return runCatching {
                context.startActivity(Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:")).putExtra("sms_body", text).addFlags(flags))
            }.isSuccess
        }
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        if (!pkg.isNullOrEmpty()) {
            val ok = runCatching { context.startActivity(Intent(send).setPackage(pkg).addFlags(flags)) }.isSuccess
            if (ok) return true
            // (WhatsApp Business)
            if (pkg == "com.whatsapp" && runCatching { context.startActivity(Intent(send).setPackage("com.whatsapp.w4b").addFlags(flags)) }.isSuccess) return true
        }
        return runCatching { context.startActivity(Intent.createChooser(send, null).addFlags(flags)) }.isSuccess
    }

    /**
     * (1.14.0, "mándale a Ana por WhatsApp que ya voy") the message, written in the app she asks for, to the number she
     * knows. "direct": the chat is open with the number (and the text) already there; "share": the app opened and you
     * pick who; "none": nothing took it. Her page asks you first whether she should press Send (ControlService, "send").
     */
    fun compose(app: String, pkg: String?, number: String?, text: String): String {
        val intl = intlNumber(number)
        val local = number?.filter { it in '0'..'9' || it == '+' }.orEmpty()
        if (app == "sms") {
            val to = intl ?: local
            val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$to"))
                .putExtra("sms_body", text)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return if (runCatching { context.startActivity(intent) }.isSuccess) (if (to.isEmpty()) "share" else "direct") else "none"
        }
        // WhatsApp opens a chat with a number only in international form (wa.me); its Business app takes the same link
        if (app == "whatsapp" && intl != null) {
            val url = "https://wa.me/${intl.drop(1)}?text=${Uri.encode(text)}"
            for (target in listOf("com.whatsapp", "com.whatsapp.w4b")) {
                val open = Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                if (runCatching { context.startActivity(open) }.isSuccess) return "direct"
            }
        }
        return if (shareMessage(app, pkg, text)) "share" else "none"
    }

    /**
     * (1.17, «Responder correos») the reply written in a mail app: the recipient, the subject and the body (cut to 1500
     * characters) filled in, and the body also on your clipboard. Nothing is sent here: you see it and press Send, or say
     * yes to her "¿Lo envío?" (ControlService, "send" with mail). "direct": opened with the recipient filled; "open": opened
     * without one; "none": no app took it. The mail app she names is tried first, then any mail app.
     */
    fun composeMail(to: String, subject: String, body: String, pkg: String?): String {
        // a plain address, or a contact's name looked up in her contacts (Contacts.emailFor: exact, unique, only if allowed)
        val typed = to.trim()
        val address = when {
            EMAIL.matches(typed) -> typed
            typed.isNotEmpty() -> Contacts.emailFor(context, typed).orEmpty().takeIf { EMAIL.matches(it) }.orEmpty()
            else -> ""
        }
        val text = body.take(1500)
        val uri = Uri.parse(
            "mailto:$address?subject=${Uri.encode(subject.take(200))}&body=${Uri.encode(text)}",
        )
        runCatching {
            context.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("Capri", text))
        }.onFailure { Diag.add("W", "mail: clipboard ${it.message}") }
        fun open(i: Intent) = runCatching { context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
        val intent = Intent(Intent.ACTION_SENDTO, uri)
        val inApp = if (!pkg.isNullOrEmpty() && pkg in MailImportance.MAIL_APPS) Intent(intent).setPackage(pkg) else null
        val opened = (inApp != null && open(inApp)) || open(Intent(intent))
        if (!opened) return "none"
        return if (address.isEmpty()) "open" else "direct"
    }

    /** A phone number as an international one ("+52 55 1234 5678", "0052…"): "+" and 8 to 15 digits, or null. */
    private fun intlNumber(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        var s = raw.trim().filter { it in '0'..'9' || it == '+' }
        if (s.startsWith("00")) s = "+" + s.substring(2)
        if (!s.startsWith("+")) return null
        val digits = s.substring(1)
        return if (digits.length in 8..15 && digits.all { it in '0'..'9' }) "+$digits" else null
    }

    /**
     * (1.14.0, "busca en Google Maps…", "busca X en Amazon") the search, in the app or the site she names. Only web
     * (http/https), map (geo) and Play Store (market) links; false when nothing opened.
     */
    fun search(engine: String, query: String): Boolean {
        val q = query.trim().take(200)
        if (q.isEmpty()) return false
        val enc = Uri.encode(q)
        // Wikipedia in your language (the app's); a plain two-letter code, never anything else in the address
        val lang = Locale.getDefault().language.takeIf { it.matches(Regex("[a-z]{2,3}")) } ?: "en"
        fun view(url: String) = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val tries: List<Intent> = when (engine) {
            "maps" -> listOf(view("geo:0,0?q=$enc"), view("https://www.google.com/maps/search/?api=1&query=$enc"))
            "playstore", "play" -> listOf(view("market://search?q=$enc&c=apps"), view("https://play.google.com/store/search?q=$enc&c=apps"))
            "wikipedia" -> listOf(view("https://$lang.wikipedia.org/wiki/Special:Search?search=$enc"))
            "amazon" -> listOf(view("https://www.amazon.com/s?k=$enc"))
            "instagram" -> listOf(view("https://www.instagram.com/explore/search/keyword/?q=$enc"))
            "tiktok" -> listOf(view("https://www.tiktok.com/search?q=$enc"))
            "web" -> listOf(
                Intent(Intent.ACTION_WEB_SEARCH).putExtra(android.app.SearchManager.QUERY, q).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                view("https://www.google.com/search?q=$enc"),
            )
            else -> return false
        }
        // only the links above (web, map, store): nothing else leaves from here
        return tries.any { i ->
            val scheme = i.data?.scheme ?: ""
            (scheme.isEmpty() || scheme == "http" || scheme == "https" || scheme == "geo" || scheme == "market") &&
                runCatching { context.startActivity(i) }.isSuccess
        }
    }

    /**
     * Her hooks can't be written into Termux from here: the command goes on your clipboard, and
     * Termux opens to paste it in. ("Install Claude Code hooks" in her menu, "Plug me in" in her guide.)
     */
    fun copyHooksCommand(assistant: String, uninstall: Boolean): JSONObject {
        val clip = context.getSystemService(ClipboardManager::class.java)!!
        val data = ClipData.newPlainText("Capri", HookServer.installCommand(context, assistant, uninstall))
        data.description.extras = android.os.PersistableBundle().apply {
            putBoolean("android.content.extra.IS_SENSITIVE", true)
        }
        clip.setPrimaryClip(data)
        toast(context.getString(R.string.hooks_copied))
        context.packageManager.getLaunchIntentForPackage(TERMUX)?.let {
            context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        return JSONObject().put("ok", true).put("termux", installed(TERMUX))
    }

    fun toast(text: String) {
        android.os.Handler(context.mainLooper).post { Toast.makeText(context, text, Toast.LENGTH_LONG).show() }
    }

    fun sounds(): JSONArray {
        val out = JSONArray()
        val files = store.soundsDir.listFiles() ?: return out
        for (f in files.sortedBy { it.name }) {
            val m = SOUND_EXT.find(f.name) ?: continue
            out.put(JSONObject()
                .put("name", f.name.substring(0, m.range.first).lowercase())
                .put("url", "https://${Overlay.HOST}/usersounds/${Uri.encode(f.name)}"))
        }
        return out
    }

    /** How hard the phone works, as the desktop's processor % (pc.js): its thermal state. */
    fun cpu(): Any {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return JSONObject.NULL
        val pm = context.getSystemService(PowerManager::class.java)!!
        return when (pm.currentThermalStatus) {
            PowerManager.THERMAL_STATUS_NONE -> 15
            PowerManager.THERMAL_STATUS_LIGHT -> 55
            PowerManager.THERMAL_STATUS_MODERATE -> 85
            else -> 98
        }
    }

    // ---------- apps (launch.js) ----------

    /** The phone's apps, as launch.js lists the Start menu's: [{ name, kind: 'app', id }]. */
    // (1.14.0, "tarda mucho en ejecutar las acciones") the apps list takes a few hundred ms to build: kept for a minute
    private var launchCache: Pair<Long, JSONArray>? = null

    fun launchables(): JSONArray {
        launchCache?.let { if (android.os.SystemClock.elapsedRealtime() - it.first < 60_000) return it.second }
        val pm = context.packageManager
        val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val out = JSONArray()
        val seen = HashSet<String>()
        for (ri in pm.queryIntentActivities(main, 0)) {
            val pkg = ri.activityInfo.packageName
            if (pkg == context.packageName || !seen.add(pkg)) continue
            out.put(JSONObject().put("name", ri.loadLabel(pm).toString()).put("kind", "app").put("id", pkg))
        }
        launchCache = android.os.SystemClock.elapsedRealtime() to out
        return out
    }

    fun launch(item: JSONObject) {
        if (item.optString("kind") != "app") throw Unsupported("opening that")
        val intent = context.packageManager.getLaunchIntentForPackage(item.optString("id"))
            ?: throw IllegalArgumentException("not found")
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /**
     * (1.13.0, community: "cortocircuito") when you ask for it: she hops through up to four of your apps, a moment each,
     * and brings you back to the home screen. Never banks or wallets; only apps with a launcher icon.
     */
    fun shortCircuit() {
        val pm = context.packageManager
        val skip = Regex("bank|banco|wallet|pay|nubank|bbva|santander|paypal|finance|\\.authenticator|settings", RegexOption.IGNORE_CASE)
        val pool = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName }.distinct()
            .filter { it != context.packageName && !skip.containsMatchIn(it) }
            .shuffled().take(4)
        if (pool.isEmpty()) return
        val handler = android.os.Handler(android.os.Looper.getMainLooper())
        pool.forEachIndexed { i, pkg ->
            handler.postDelayed({
                runCatching {
                    pm.getLaunchIntentForPackage(pkg)?.let { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                }
            }, 900L + i * 1300L)
        }
        handler.postDelayed({
            runCatching {
                context.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }, 900L + pool.size * 1300L)
    }

    /**
     * (1.13.0, community: "que Capri pueda analizar apps y detectar virus") the safe version: she never deletes anything and
     * can't tell a virus from an app; she lists the apps with the most delicate permissions, noting which didn't come from
     * a store, so you decide (and uninstall from Android's own screen).
     */
    fun appReview(): JSONArray {
        val pm = context.packageManager
        val delicate = mapOf(
            "READ_SMS" to "reads texts", "RECEIVE_SMS" to "receives texts", "SEND_SMS" to "sends texts", "READ_CONTACTS" to "reads contacts",
            "READ_CALL_LOG" to "reads call log", "RECORD_AUDIO" to "microphone", "CAMERA" to "camera", "ACCESS_FINE_LOCATION" to "exact location",
            "SYSTEM_ALERT_WINDOW" to "draws over apps", "REQUEST_INSTALL_PACKAGES" to "installs apps", "MANAGE_EXTERNAL_STORAGE" to "all files",
        )
        val out = ArrayList<Triple<Int, String, JSONObject>>()
        val launchers = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0).map { it.activityInfo.packageName }.distinct()
        for (pkg in launchers) {
            if (pkg == context.packageName) continue
            runCatching {
                val info = pm.getPackageInfo(pkg, android.content.pm.PackageManager.GET_PERMISSIONS)
                val ai = info.applicationInfo ?: return@runCatching
                if (ai.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM != 0) return@runCatching
                val installer = runCatching {
                    if (Build.VERSION.SDK_INT >= 30) pm.getInstallSourceInfo(pkg).installingPackageName else @Suppress("DEPRECATION") pm.getInstallerPackageName(pkg)
                }.getOrNull()
                val store = installer != null && (installer == "com.android.vending" || installer.contains("samsung") || installer.contains("huawei") || installer.contains("xiaomi") || installer.contains("amazon"))
                val perms = info.requestedPermissions?.toList().orEmpty()
                val flagged = delicate.filterKeys { k -> perms.any { it.endsWith(".$k") } }.values.toList()
                val score = flagged.size + if (!store) 2 else 0
                if ((!store && flagged.size >= 2) || flagged.size >= 5) {
                    out.add(Triple(score, pkg, JSONObject().put("name", ai.loadLabel(pm).toString()).put("pkg", pkg).put("store", store).put("perms", JSONArray(flagged))))
                }
            }
        }
        return JSONArray().also { arr -> out.sortedByDescending { it.first }.take(8).forEach { arr.put(it.third) } }
    }

    /** The system page where Capri gets notification access. */
    fun notificationAccess() {
        Vendor.notificationAccess(context)
    }

    /** The media keys (launch.js media()): whatever plays music reacts. */
    fun media(action: String): Boolean {
        val audio = context.getSystemService(AudioManager::class.java)!!
        val key = when (action) {
            // (play and pause apart: "pause" twice doesn't start it again)
            "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
            "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
            "toggle" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
            "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            "volup" -> {
                repeat(2) { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_RAISE, AudioManager.FLAG_SHOW_UI) }
                return true
            }
            "voldown" -> {
                repeat(2) { audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI) }
                return true
            }
            "mute" -> {
                audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_TOGGLE_MUTE, AudioManager.FLAG_SHOW_UI)
                return true
            }
            else -> return false
        }
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, key))
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, key))
        return true
    }

    // ---------- the phone itself (system.js act()) ----------

    fun pcDo(req: JSONObject): Any = when (req.optString("action")) {
        "settings" -> settings(req.optString("page"))
        "info" -> info(req.optString("what"))
        "volume" -> volume(
            if (req.has("level") && !req.isNull("level")) req.optInt("level") else null,
            if (req.has("mute") && !req.isNull("mute")) req.optBoolean("mute") else null,
        )
        // (1.13.0) "ponte en vibración" / "sonido normal": the ringer, which Android lets any app set to vibrate or normal
        "ringer" -> runCatching {
            val audio = context.getSystemService(AudioManager::class.java)!!
            audio.ringerMode = if (req.optString("mode") == "vibrate") AudioManager.RINGER_MODE_VIBRATE else AudioManager.RINGER_MODE_NORMAL
            true
        }.getOrDefault(false)
        // (1.17.0) "abre mis descargas / mis fotos / mis archivos": the phone's own apps for them (no storage permission needed)
        "folder" -> runCatching {
            val intent = when (req.optString("name")) {
                "downloads" -> Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS)
                "pictures" -> Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_GALLERY)
                "documents" -> Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE)
                else -> null
            }
            if (intent == null) false else { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true }
        }.getOrDefault(false)
        // no snipping tool, no windows to sweep aside or arrange, no theme or power switch for an app
        "snip", "tidy", "theme", "power" -> false
        "arrange" -> JSONObject().put("found", false)
        else -> JSONObject.NULL
    }

    private fun settings(page: String): Boolean {
        val action = when (page) {
            "bluetooth" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "sound" -> Settings.ACTION_SOUND_SETTINGS
            // Android 10+ lets no app switch Wi-Fi or data itself: its quick panel, over what you were doing
            "wifi" -> if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS
            "network", "data" -> if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_INTERNET_CONNECTIVITY else Settings.ACTION_WIRELESS_SETTINGS
            "nfc" -> Settings.ACTION_NFC_SETTINGS
            "airplane" -> Settings.ACTION_AIRPLANE_MODE_SETTINGS
            "location" -> Settings.ACTION_LOCATION_SOURCE_SETTINGS
            "hotspot" -> Settings.ACTION_WIRELESS_SETTINGS
            "apps" -> Settings.ACTION_APPLICATION_SETTINGS
            "language" -> Settings.ACTION_LOCALE_SETTINGS
            "date" -> Settings.ACTION_DATE_SETTINGS
            "accessibility" -> Settings.ACTION_ACCESSIBILITY_SETTINGS
            "security" -> Settings.ACTION_SECURITY_SETTINGS
            "all" -> Settings.ACTION_SETTINGS
            "update" -> "android.settings.SYSTEM_UPDATE_SETTINGS"
            "display" -> Settings.ACTION_DISPLAY_SETTINGS
            "notifications" -> if (Build.VERSION.SDK_INT >= 26) Settings.ACTION_APP_NOTIFICATION_SETTINGS else Settings.ACTION_SETTINGS
            "power", "battery" -> Settings.ACTION_BATTERY_SAVER_SETTINGS
            "background" -> Intent.ACTION_SET_WALLPAPER
            "storage" -> Settings.ACTION_INTERNAL_STORAGE_SETTINGS
            "mouse" -> Settings.ACTION_INPUT_METHOD_SETTINGS
            else -> return false
        }
        val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (action == Settings.ACTION_APP_NOTIFICATION_SETTINGS) intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        return try {
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            context.startActivity(Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        }
    }

    private fun info(what: String): Any = when (what) {
        "battery" -> {
            val b = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val level = b?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val scale = b?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
            val status = b?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
            if (level < 0) JSONObject().put("none", true)
            else JSONObject()
                .put("percent", Math.round(level * 100f / scale))
                .put("charging", status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL)
        }
        "disk" -> {
            val s = StatFs(Environment.getDataDirectory().path)
            JSONObject().put("drive", "Android").put("free", s.availableBytes).put("total", s.totalBytes)
        }
        "ram" -> {
            val mem = ActivityManager.MemoryInfo().also { context.getSystemService(ActivityManager::class.java)!!.getMemoryInfo(it) }
            JSONObject().put("total", mem.totalMem).put("used", mem.totalMem - mem.availMem)
        }
        "ip" -> JSONObject().put("ip", localIp() ?: JSONObject.NULL)
        else -> JSONObject.NULL
    }

    fun localIp(): String? {
        val cm = context.getSystemService(ConnectivityManager::class.java)!!
        val props: LinkProperties = cm.getLinkProperties(cm.activeNetwork) ?: return null
        return props.linkAddresses.map { it.address }.firstOrNull { it is Inet4Address && !it.isLoopbackAddress }?.hostAddress
    }

    private fun volume(level: Int?, mute: Boolean?): Any {
        val audio = context.getSystemService(AudioManager::class.java)!!
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        if (mute != null) {
            audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, if (mute) AudioManager.ADJUST_MUTE else AudioManager.ADJUST_UNMUTE, AudioManager.FLAG_SHOW_UI)
        }
        if (level != null) {
            audio.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(level.coerceIn(0, 100) * max / 100f), AudioManager.FLAG_SHOW_UI)
        }
        val now = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        return JSONObject().put("level", Math.round(now * 100f / max))
    }

    companion object {
        const val SPOTIFY = "com.spotify.music"
        const val TERMUX = "com.termux"
        private val SOUND_EXT = Regex("\\.(mp3|wav|ogg|m4a)$", RegexOption.IGNORE_CASE)
        /** (1.17) a plain e-mail address, the only recipient she writes in a mail app */
        private val EMAIL = Regex("[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}")
    }
}
