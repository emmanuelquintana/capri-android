package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.AudioRecord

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
}
