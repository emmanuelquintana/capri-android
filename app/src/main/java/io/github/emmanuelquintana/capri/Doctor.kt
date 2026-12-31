package io.github.emmanuelquintana.capri

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import org.json.JSONObject

/**
 * (1.17.0, «Capri, revísate») What she looks at in herself, and what she can put right with one tap of your «sí».
 * [facts] only reads (microphone permission, her ears, the call lock, the volume, the internet, her permissions);
 * [fix] does one small thing from a closed list, nothing else. The words, and the AI test, are in selfcheck.js.
 */
object Doctor {
    fun facts(context: Context): JSONObject {
        val audio = context.getSystemService(AudioManager::class.java)
        val max = audio?.getStreamMaxVolume(AudioManager.STREAM_MUSIC) ?: 0
        val vol = audio?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: 0
        val power = context.getSystemService(PowerManager::class.java)
        return JSONObject()
            .put("mic", Ears.allowed(context))
            .put("voiceOn", Ears.enabled(context))
            .put("ears", Ears.status)
            .put("busy", MicGuard.reason(context)) // "call", "car" or ""
            // her voice model (never in the APK): asked for, and not downloaded yet (no Wi-Fi, a cut download)
            .put("noModel", Ears.enabled(context) && runCatching { !io.github.emmanuelquintana.capri.ears2.Ears2.ready(context) && !WakeWord.Models.installed(context, java.util.Locale.getDefault().language) && WakeWord.Models.busy.isEmpty() && !io.github.emmanuelquintana.capri.ears2.Ears2.busy() }.getOrDefault(false))
            .put("volume", if (max > 0) vol.toDouble() / max else 1.0)
            .put("online", online(context))
            .put("overlay", Settings.canDrawOverlays(context))
            .put("notify", Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
            .put("saver", power?.isPowerSaveMode == true)
            .put("unrestricted", power?.isIgnoringBatteryOptimizations(context.packageName) == true)
            .put("sdk", Build.VERSION.SDK_INT)
    }

    /** (1.17.0, «prueba mi configuración») the Fish / ElevenLabs key tried with one word: { state } (FishVoice.testKey). Not on the main thread. */
    fun fish(context: Context): JSONObject = JSONObject().put("state", FishVoice.testKey(context))

    /** The report the page sends back when the tests finish ("selftest:result"): the app's popup waits for it. */
    @Volatile var listener: ((JSONObject) -> Unit)? = null
    fun deliver(report: JSONObject) {
        val fn = listener ?: return
        listener = null
        android.os.Handler(android.os.Looper.getMainLooper()).post { fn(report) }
    }
    private const val TESTED = "selftestDone"
    fun tested(context: Context) = context.getSharedPreferences("app", Context.MODE_PRIVATE).getBoolean(TESTED, false)
    fun markTested(context: Context) = context.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putBoolean(TESTED, true).apply()

    private fun online(context: Context): Boolean {
        val cm = context.getSystemService(ConnectivityManager::class.java) ?: return true
        val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    /** One fix from the list; true when it did (or opened) what it says. */
    fun fix(context: Context, id: String): Boolean = when (id) {
        // the microphone can only be given from her app's own page in Android's Settings (a service can't ask for it)
        "mic" -> Vendor.open(context, Vendor.appPage(context))
        "voice_on" -> {
            // on already but stuck: off and on again starts her ears from scratch
            if (Ears.enabled(context)) Ears.setEnabled(context, false, "doctor restart")
            Ears.setEnabled(context, true, "doctor restart")
            true
        }
        "volume" -> {
            val audio = context.getSystemService(AudioManager::class.java)
            if (audio == null) false else {
                val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                audio.setStreamVolume(AudioManager.STREAM_MUSIC, maxOf(audio.getStreamVolume(AudioManager.STREAM_MUSIC), (max * 0.6).toInt().coerceAtLeast(1)), 0)
                true
            }
        }
        "overlay" -> Vendor.overlay(context)
        "notify" -> Vendor.open(context, Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName), Vendor.appPage(context))
        // no permission needed: it only opens the system list where she can be marked «sin restricciones»
        "battery" -> Vendor.keepAlive(context)
        "wifi" -> Vendor.open(context, Intent(Settings.ACTION_WIFI_SETTINGS), Intent(Settings.ACTION_WIRELESS_SETTINGS))
        else -> false
    }
}
