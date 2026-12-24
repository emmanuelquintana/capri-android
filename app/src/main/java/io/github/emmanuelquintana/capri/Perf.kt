package io.github.emmanuelquintana.capri

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.webkit.WebView

/**
 * Old and modest phones (1.9.0). "Modo ligero": her picture drawn at fewer pixels (the GPU's biggest
 * job, the screen-sized one for her effects included) and no blur behind her menus. It's on by
 * itself on a phone with little memory or an old Android, and can be set by hand in Ajustes.
 * And her page needs a WebView recent enough: an old one gets told how to update it.
 */
object Perf {
    /** Below this, her page can't run at all (the language her page is written in is newer). */
    const val MIN_WEBVIEW = 85
    private const val LOW_RAM = 3_300_000_000L // ~3 GB phones and less

    /** "auto" (default), "lite", "full" or "ultra" (lite + animations off, 1.13.0). */
    fun mode(context: Context): String = Store(context).configString("perfMode") ?: "auto"

    fun lite(context: Context, mode: String = mode(context)): Boolean = when (mode) {
        "lite", "ultra" -> true
        "full" -> false
        else -> modest(context)
    }

    /**
     * The phone's real core count. availableProcessors() follows the process's CPU affinity: while Android keeps her in the
     * background it can be limited to the 4 little cores, and a flagship (8 cores) then looked «modest», so «Modo ligero»
     * turned on by itself after two system closes. /sys/.../possible lists every core whatever the process may use.
     */
    fun cores(): Int {
        val seen = Runtime.getRuntime().availableProcessors()
        val all = runCatching {
            java.io.File("/sys/devices/system/cpu/possible").readText().trim().split(',').sumOf { part ->
                val r = part.split('-'); if (r.size == 2) r[1].toInt() - r[0].toInt() + 1 else 1
            }
        }.getOrDefault(0)
        return maxOf(seen, all)
    }

    /** A phone that does better with less: little memory, Android 8, (1.12.0) a 32-bit-only phone or 4 cores or fewer. */
    fun modest(context: Context): Boolean = modest ?: run {
        val am = context.getSystemService(ActivityManager::class.java)
        val mem = ActivityManager.MemoryInfo().also { am?.getMemoryInfo(it) }
        val low = am?.isLowRamDevice == true || (mem.totalMem in 1 until LOW_RAM) || Build.VERSION.SDK_INT < Build.VERSION_CODES.P ||
            Build.SUPPORTED_64_BIT_ABIS.isEmpty() || cores() <= 4
        modest = low
        low
    }
    @Volatile private var modest: Boolean? = null

    /** (1.13.0, Emma: "Automático lo elige en teléfonos muy modestos") much less than "modest": under ~2.2 GB, a low-RAM device, or a 32-bit-only phone with 4 cores or fewer. */
    fun veryModest(context: Context): Boolean {
        val am = context.getSystemService(ActivityManager::class.java)
        val mem = ActivityManager.MemoryInfo().also { am?.getMemoryInfo(it) }
        return am?.isLowRamDevice == true || (mem.totalMem in 1 until 2_200_000_000L) ||
            (Build.SUPPORTED_64_BIT_ABIS.isEmpty() && cores() <= 4)
    }

    /**
     * Once, on a very modest phone left on "Automático": it becomes "Ultra ligero" (lite + animations off), and the choice shows
     * so in Ajustes › Rendimiento. Whoever picks something else afterwards is never changed again.
     */
    fun autoUltraOnce(context: Context) {
        val store = Store(context)
        if (store.configString("perfAutoUltra") != null) return
        CapriSettings.set(context, "perfAutoUltra", "1")
        if (mode(context) != "auto" || !veryModest(context)) return
        CapriSettings.set(context, "perfMode", "ultra")
        CapriSettings.set(context, "motion", "off")
        Diag.add("I", "perf: very modest phone, Ultra ligero chosen by itself")
    }

    // ---------- her picture without WebGL (1.9.1) ----------
    // Community reports on 1.9.0 (Redmi Note 11, Honor 8X, realme…): her WebGL picture lost, then the
    // whole app closing or the screen going white, again and again. On those phones the GPU driver
    // goes down with it (in the app's own process). Drawing her with a plain 2D canvas has no WebGL
    // to lose: in modo ligero always, and by itself on any phone where it was lost twice lately.

    private const val LOST_WINDOW = 2 * 3_600_000L
    private const val PREFS = "perf"

    /** Her page reported her WebGL picture lost: kept (on disk at once: the process may be about to go). */
    fun gpuLost(context: Context) {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val recent = (p.getString("lost", "") ?: "").split(',').mapNotNull { it.toLongOrNull() }.filter { now - it < LOST_WINDOW } + now
        p.edit().putString("lost", recent.takeLast(6).joinToString(",")).commit()
        if (recent.size == 2) Diag.add("W", "her picture was lost twice: from now on she's drawn without WebGL")
    }

    /** Lost twice in the last hours (it stays so until the phone has gone a while without it). */
    fun gpuShaky(context: Context): Boolean {
        val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        if (p.getLong("flatSince", 0) > now - 3 * 86_400_000L) return true
        val n = (p.getString("lost", "") ?: "").split(',').mapNotNull { it.toLongOrNull() }.count { now - it < LOST_WINDOW }
        if (n >= 2) p.edit().putLong("flatSince", now).apply()
        return n >= 2
    }

    /** Her picture in 2D, no WebGL: modo ligero, or a phone whose GPU kept losing it ("full" never). */
    fun flat(context: Context, mode: String = mode(context)): Boolean = mode != "full" && (lite(context, mode) || gpuShaky(context))

    /**
     * The WebView's major version (Chrome's), 0 if Android won't say. Below Android 8 (getCurrentWebViewPackage is 26+) it is
     * what noteWebView read from the user agent, 0 until then.
     */
    fun webView(): Int = if (Build.VERSION.SDK_INT < 26) oldWebView else runCatching {
        currentWebViewInfo()?.versionName?.substringBefore('.')?.toIntOrNull() ?: 0
    }.getOrDefault(0)

    /**
     * The WebView's package name. Below Android 8 it is the first of the usual ones installed (noteWebView), the Google one
     * when none is found or noted yet.
     */
    fun webViewPackage(): String =
        (if (Build.VERSION.SDK_INT < 26) oldWebViewPackage else runCatching { currentWebViewInfo()?.packageName }.getOrNull()) ?: "com.google.android.webview"

    // ---------- the WebView below Android 8 (1.17) ----------
    // Android 7 can't say which WebView it uses, so the version comes from the default user agent ("Chrome/NN") and the
    // package from the first usual one installed. Read once; never throws; cheap after that.
    private val OLD_WEBVIEW_PACKAGES = listOf("com.google.android.webview", "com.android.webview", "com.android.chrome")
    private val CHROME_VERSION = Regex("Chrome/(\\d+)")
    @Volatile private var oldWebView: Int = 0
    @Volatile private var oldWebViewPackage: String = "com.google.android.webview"
    @Volatile private var oldWebViewNoted = false

    /** Below Android 8 only: reads the WebView's version and package once. Call it early (MainActivity, CapriService, Overlay). */
    fun noteWebView(context: Context) {
        if (Build.VERSION.SDK_INT >= 26 || oldWebViewNoted) return
        runCatching {
            val ua = android.webkit.WebSettings.getDefaultUserAgent(context)
            CHROME_VERSION.find(ua)?.groupValues?.get(1)?.toIntOrNull()?.let { oldWebView = it }
        }
        runCatching {
            val pm = context.packageManager
            OLD_WEBVIEW_PACKAGES.firstOrNull { pkg -> runCatching { pm.getPackageInfo(pkg, 0) }.isSuccess }
                ?.let { oldWebViewPackage = it }
        }
        oldWebViewNoted = true
    }

    // WebView.getCurrentWebViewPackage is an Android 8 API: only called from the SDK-guarded functions above.
    @android.annotation.TargetApi(26)
    private fun currentWebViewInfo(): android.content.pm.PackageInfo? = WebView.getCurrentWebViewPackage()

    /** Too old for her page: it has to be updated from the Play Store. */
    fun webViewTooOld(): Boolean = webView().let { it in 1 until MIN_WEBVIEW }
}
