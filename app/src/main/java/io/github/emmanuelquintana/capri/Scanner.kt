package io.github.emmanuelquintana.capri

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * (1.13.0, community: "escáner de virus") the safe kind of scanner. It needs no new permission and none of the powers that
 * banks and wallets block (no accessibility service, no device admin, no "all files"): it reads what Android already lets any
 * app read about the apps you can open, hashes their APK (SHA-256) and, if you gave it your own free VirusTotal key, asks
 * only for that hash (the file never leaves the phone). Without a key it still reads each app's signs offline.
 * It never deletes or blocks anything: it tells you, and you decide in Android's own Settings.
 */
object Scanner {
    private const val PREFS = "scanner"
    private const val API = "https://www.virustotal.com/api/v3/files/"
    private const val MAX_LOOKUPS = 25          // free keys allow 4 a minute and 500 a day
    private const val PAUSE_MS = 15_500L
    private const val MAX_COPY = 150L * 1024 * 1024 // a file's own permissions are only read from APKs up to this size
    private val STORES = listOf("com.android.vending", "samsung", "huawei", "xiaomi", "amazon", "oppo", "vivo", "heytap", "honor")
    private val RISKY_TYPES = setOf("apk", "xapk", "exe", "msi", "scr", "bat", "cmd", "com", "js", "jar", "vbs", "ps1", "lnk", "dmg", "apks")

    // ---------- the key (yours, sealed, never travels with your account) ----------

    private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun hasKey(c: Context) = !prefs(c).getString("vt", null).isNullOrEmpty()
    private fun key(c: Context): String = prefs(c).getString("vt", null)?.let { Store(c).open(it) }.orEmpty()
    fun setKey(c: Context, plain: String): Boolean {
        val k = plain.trim()
        if (!Regex("[0-9a-fA-F]{64}").matches(k)) return false
        prefs(c).edit().putString("vt", Store(c).seal(k)).apply()
        return true
    }
    fun forgetKey(c: Context) { prefs(c).edit().remove("vt").apply() }

    // ---------- what a scan says ----------

    const val OK = 0
    const val LOOK = 1
    const val BAD = 2

    /** reasons are codes the screen turns into words (MainActivity.reasonText), in the app's language. */
    class Item(val name: String, val pkg: String?, val sha: String, val level: Int, val reasons: List<String>, val vtBad: Int = 0, val vtTotal: Int = 0)

    class Report(val checked: Int, val lookedUp: Int, val items: List<Item>, val stopped: String?)

    @Volatile var cancelled = false

    // ---------- the apps ----------

    /** Every app of yours with a launcher icon (the ones Android already shows us): system apps are Google's/OEM's and skipped. */
    fun scanApps(c: Context, progress: (done: Int, total: Int, name: String) -> Unit): Report {
        cancelled = false
        val pm = c.packageManager
        val launchers = pm.queryIntentActivities(android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER), 0)
            .map { it.activityInfo.packageName }.distinct().filter { it != c.packageName }
        val mine = ArrayList<Pair<ApplicationInfo, PackageInfo>>()
        for (pkg in launchers) runCatching {
            val info = pm.getPackageInfo(pkg, PackageManager.GET_PERMISSIONS or PackageManager.GET_SERVICES or PackageManager.GET_RECEIVERS)
            val ai = info.applicationInfo ?: return@runCatching
            val system = ai.flags and ApplicationInfo.FLAG_SYSTEM != 0 && ai.flags and ApplicationInfo.FLAG_UPDATED_SYSTEM_APP == 0
            if (!system) mine.add(ai to info)
        }
        val vt = key(c)
        var lookups = 0
        var stopped: String? = null
        val items = ArrayList<Item>()
        mine.forEachIndexed { i, (ai, info) ->
            if (cancelled) { stopped = stopped ?: "cancelled"; return@forEachIndexed }
            val name = ai.loadLabel(pm).toString()
            progress(i, mine.size, name)
            val store = fromStore(pm, ai.packageName)
            val reasons = ArrayList<String>()
            if (!store) reasons += "sideload"
            reasons += signs(info)
            var level = OK
            // the delicate signs only worry when the app didn't come from a store; from one, Play Protect already looked
            val delicate = reasons.any { it != "sideload" }
            if (!store && delicate) level = LOOK
            var bad = 0
            var total = 0
            var sha = ""
            // only apps from outside a store are looked up (stores already scan theirs): it keeps the free quota for what matters
            if (!store && vt.isNotEmpty() && stopped == null) {
                if (lookups >= MAX_LOOKUPS) stopped = "quota"
                else runCatching {
                    sha = sha256(File(ai.sourceDir))
                    if (lookups > 0) Thread.sleep(PAUSE_MS)
                    lookups++
                    val r = lookup(vt, sha)
                    when {
                        r == null -> reasons += "vt_unknown"
                        r.optBoolean("badkey") -> stopped = "badkey"
                        r.optBoolean("quota") -> stopped = "quota"
                        else -> {
                            bad = r.optInt("malicious"); val sus = r.optInt("suspicious"); total = r.optInt("total")
                            if (bad >= 3) { level = BAD; reasons += "vt_bad" }
                            else if (bad > 0 || sus >= 3) { level = maxOf(level, LOOK); reasons += "vt_few" }
                            else reasons += "vt_clean"
                        }
                    }
                    Unit
                }.onFailure { Diag.add("W", "scanner: ${ai.packageName}: ${it.message}"); reasons += "vt_error" }
            }
            if (level > OK) items += Item(name, ai.packageName, sha, level, reasons, bad, total)
        }
        progress(mine.size, mine.size, "")
        return Report(mine.size, lookups, items.sortedByDescending { it.level }, stopped)
    }

    private fun fromStore(pm: PackageManager, pkg: String): Boolean {
        val installer = runCatching {
            if (Build.VERSION.SDK_INT >= 30) pm.getInstallSourceInfo(pkg).installingPackageName else @Suppress("DEPRECATION") pm.getInstallerPackageName(pkg)
        }.getOrNull() ?: return false
        return STORES.any { installer == it || installer.contains(it) }
    }

    /** The signs that make an app delicate: powers a banking trojan or spyware needs (read from its own manifest). */
    private fun signs(info: PackageInfo): List<String> {
        val out = ArrayList<String>()
        val perms = info.requestedPermissions?.toList().orEmpty()
        fun has(p: String) = perms.any { it.endsWith(".$p") }
        if (has("READ_SMS") || has("RECEIVE_SMS") || has("SEND_SMS")) out += "sms"
        if (has("SYSTEM_ALERT_WINDOW")) out += "overlay"
        if (has("REQUEST_INSTALL_PACKAGES")) out += "installs"
        if (has("MANAGE_EXTERNAL_STORAGE")) out += "allfiles"
        if (has("READ_CALL_LOG")) out += "calls"
        if (info.services?.any { it.permission == "android.permission.BIND_ACCESSIBILITY_SERVICE" } == true) out += "access"
        if (info.services?.any { it.permission == "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE" } == true) out += "notifs"
        if (info.receivers?.any { it.permission == "android.permission.BIND_DEVICE_ADMIN" } == true) out += "admin"
        return out
    }

    // ---------- one file you pick ----------

    /** A file you chose (the system's picker, so no storage permission): its hash, its kind, its permissions if it's an APK. */
    fun scanFile(c: Context, uri: Uri): Item {
        cancelled = false
        val cr = c.contentResolver
        var name = "file"
        var size = -1L
        cr.query(uri, null, null, null, null)?.use {
            if (it.moveToFirst()) {
                it.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { i -> i >= 0 }?.let { i -> name = it.getString(i) ?: name }
                it.getColumnIndex(OpenableColumns.SIZE).takeIf { i -> i >= 0 }?.let { i -> size = it.getLong(i) }
            }
        }
        val ext = name.substringAfterLast('.', "").lowercase()
        val reasons = ArrayList<String>()
        var level = OK
        if (ext in RISKY_TYPES) { reasons += "type_runs"; level = LOOK }
        // "foto.jpg.apk": a program dressed up as a picture or a document
        if (Regex("\\.(jpe?g|png|pdf|docx?|xlsx?|mp[34]|txt)\\.[a-z0-9]{2,5}$", RegexOption.IGNORE_CASE).containsMatchIn(name) && ext in RISKY_TYPES) { reasons += "type_disguised"; level = LOOK }
        val md = MessageDigest.getInstance("SHA-256")
        val keep = if (ext == "apk" && (size in 0..MAX_COPY)) File(c.cacheDir, "scan-${System.nanoTime()}.apk") else null
        try {
            cr.openInputStream(uri)?.use { input ->
                val out = keep?.outputStream()
                try {
                    val buf = ByteArray(64 * 1024)
                    while (true) { val n = input.read(buf); if (n < 0) break; md.update(buf, 0, n); out?.write(buf, 0, n) }
                } finally { out?.close() }
            } ?: throw IllegalStateException("can't read it")
            val sha = hex(md.digest())
            if (keep != null) runCatching {
                val info = c.packageManager.getPackageArchiveInfo(keep.path, PackageManager.GET_PERMISSIONS or PackageManager.GET_SERVICES or PackageManager.GET_RECEIVERS)
                if (info != null) {
                    val s = signs(info)
                    reasons += s
                    if (s.isNotEmpty()) level = maxOf(level, LOOK)
                }
            }
            var bad = 0
            var total = 0
            val vt = key(c)
            if (vt.isNotEmpty()) {
                val r = lookup(vt, sha)
                when {
                    r == null -> reasons += "vt_unknown"
                    r.optBoolean("badkey") -> reasons += "vt_badkey"
                    r.optBoolean("quota") -> reasons += "vt_quota"
                    else -> {
                        bad = r.optInt("malicious"); val sus = r.optInt("suspicious"); total = r.optInt("total")
                        if (bad >= 3) { level = BAD; reasons += "vt_bad" }
                        else if (bad > 0 || sus >= 3) { level = maxOf(level, LOOK); reasons += "vt_few" }
                        else reasons += "vt_clean"
                    }
                }
            }
            return Item(name, null, sha, level, reasons, bad, total)
        } finally {
            keep?.delete()
        }
    }

    // ---------- VirusTotal, by hash only ----------

    /**
     * Asks VirusTotal about a SHA-256 (nothing else is sent, never the file). null = it doesn't know that file;
     * { badkey } / { quota } = stop asking; otherwise { malicious, suspicious, total }.
     */
    private fun lookup(apiKey: String, sha: String): JSONObject? {
        val conn = URL(API + sha).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 10_000
            conn.readTimeout = 15_000
            conn.setRequestProperty("x-apikey", apiKey)
            conn.setRequestProperty("accept", "application/json")
            return when (conn.responseCode) {
                200 -> {
                    val stats = JSONObject(conn.inputStream.bufferedReader().readText())
                        .getJSONObject("data").getJSONObject("attributes").getJSONObject("last_analysis_stats")
                    val mal = stats.optInt("malicious")
                    val sus = stats.optInt("suspicious")
                    JSONObject().put("malicious", mal).put("suspicious", sus)
                        .put("total", mal + sus + stats.optInt("harmless") + stats.optInt("undetected"))
                }
                404 -> null
                401, 403 -> JSONObject().put("badkey", true)
                429 -> JSONObject().put("quota", true)
                else -> throw IllegalStateException("VirusTotal ${conn.responseCode}")
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun sha256(f: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { input ->
            val buf = ByteArray(64 * 1024)
            while (true) { val n = input.read(buf); if (n < 0) break; md.update(buf, 0, n) }
        }
        return hex(md.digest())
    }

    private fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
}
