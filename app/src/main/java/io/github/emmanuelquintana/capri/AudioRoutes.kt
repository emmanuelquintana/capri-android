package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaPlayer
import android.os.Build

/** Prefer an attached headset microphone when Android exposes one; otherwise keep its default. */
internal object AudioRoutes {
    fun priority(type: Int): Int = when (type) {
        AudioDeviceInfo.TYPE_WIRED_HEADSET -> 3
        AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_DEVICE -> 2
        AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET -> 1
        else -> 0
    }

    // (1.13.0, community: "que se pueda conectar a dispositivos y cambiar entre ellos") her ears' microphone by hand:
    // auto (a headset if one is on), the phone's own, or the headset only
    private fun prefs(c: Context) = c.getSharedPreferences("capri_audio", Context.MODE_PRIVATE)
    fun route(c: Context): String = prefs(c).getString("micRoute", "auto") ?: "auto"
    fun setRoute(c: Context, value: String) { prefs(c).edit().putString("micRoute", value).apply() }

    fun preferHeadset(context: Context, mic: AudioRecord) {
        val audio = context.getSystemService(AudioManager::class.java) ?: return
        val way = route(context)
        runCatching {
            val inputs = audio.getDevices(AudioManager.GET_DEVICES_INPUTS).filter { it.isSource }
            if (way == "phone") {
                val own = inputs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC } ?: return
                if (!mic.setPreferredDevice(own)) Diag.add("W", "ears: phone microphone unavailable; using system route")
                return
            }
            val input = inputs.filter { priority(it.type) > 0 }
                .maxByOrNull { priority(it.type) } ?: return
            if (!mic.setPreferredDevice(input)) Diag.add("W", "ears: headset input unavailable; using system route")
        }.onFailure { Diag.add("W", "ears: headset route ${it.javaClass.simpleName}") }
    }

    // (1.13.0, Emma: "la salida también") where her voice comes out: auto (what Android decides), the phone's speaker, or the headphones
    @Volatile private var out = "auto"
    @Volatile private var audio: AudioManager? = null
    fun outRoute(c: Context): String = prefs(c).getString("outRoute", "auto") ?: "auto"
    fun setOutRoute(c: Context, value: String) { prefs(c).edit().putString("outRoute", value).apply(); loadOut(c) }
    fun loadOut(c: Context) { audio = c.applicationContext.getSystemService(AudioManager::class.java); out = outRoute(c) }

    private fun outputDevice(): AudioDeviceInfo? {
        val a = audio ?: return null
        val outs = a.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        return when (out) {
            "phone" -> outs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
            "headset" -> outs.filter { it.type in HEADPHONES }.maxByOrNull { if (it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET || it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES) 2 else 1 }
            else -> null
        }
    }
    private val HEADPHONES = setOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET,
        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET)

    /** Her streamed voice (Fish, ElevenLabs, local neural) goes where it was asked to; "auto" leaves it to Android. */
    fun preferOutput(track: AudioTrack) {
        val d = runCatching { outputDevice() }.getOrNull() ?: return
        if (!runCatching { track.setPreferredDevice(d) }.getOrDefault(false)) Diag.add("W", "voice: output device unavailable; using system route")
    }
    fun preferOutput(player: MediaPlayer) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return
        val d = runCatching { outputDevice() }.getOrNull() ?: return
        runCatching { player.setPreferredDevice(d) }
    }
}
