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

    fun preferHeadset(context: Context, mic: AudioRecord) {
        val audio = context.getSystemService(AudioManager::class.java) ?: return
        runCatching {
            val input = audio.getDevices(AudioManager.GET_DEVICES_INPUTS)
                .filter { it.isSource && priority(it.type) > 0 }
                .maxByOrNull { priority(it.type) } ?: return
            if (!mic.setPreferredDevice(input)) Diag.add("W", "ears: headset input unavailable; using system route")
        }.onFailure { Diag.add("W", "ears: headset route ${it.javaClass.simpleName}") }
    }
}
