package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import org.json.JSONObject

/**
 * Headphones plugged in or taken out, told to her page as "audio:headphones" (a JSON string with
 * connected, kind = wired | usb | bluetooth, and name). Needs no permission: AudioManager lists the
 * output devices and AudioDeviceInfo.productName is readable without one.
 *
 * Only changes of state are told: none to some, or some to none. Devices already connected when she
 * starts are recorded, not announced. A change is held for 1.5 s before it counts, so a Bluetooth
 * profile switch (A2DP to SCO and back, which Ears can cause) shows up as nothing, unless it is still
 * different once things settle.
 */
class AudioWatch(private val context: Context, private val emit: (String) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private val audio: AudioManager? = context.getSystemService(AudioManager::class.java)
    private var connected = false   // the state last told (or recorded at start)
    private var lastKind = ""
    private var lastName = ""
    private val settled = Runnable { onSettled() }
    private val callback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) = changed()
        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) = changed()
    }

    /** Records what is connected now and starts listening. Nothing is emitted here. */
    fun start() {
        val now = headphones() ?: return
        connected = now.isNotEmpty()
        now.firstOrNull()?.let { lastKind = kindOf(it); lastName = nameOf(it) }
        runCatching { audio?.registerAudioDeviceCallback(callback, main) }
            .onFailure { Diag.add("W", "audio: headphone watch unavailable (${it.javaClass.simpleName})") }
    }

    fun stop() {
        main.removeCallbacks(settled)
        runCatching { audio?.unregisterAudioDeviceCallback(callback) }
    }

    /** Every change restarts the wait: only the state that holds for DEBOUNCE_MS counts. */
    private fun changed() {
        main.removeCallbacks(settled)
        main.postDelayed(settled, DEBOUNCE_MS)
    }

    private fun onSettled() {
        val now = headphones() ?: return
        val on = now.isNotEmpty()
        // remembered while they are there, so the disconnect names the last one
        now.firstOrNull()?.let { lastKind = kindOf(it); lastName = nameOf(it) }
        if (on == connected) return
        connected = on
        val json = JSONObject().put("connected", on).put("kind", lastKind).put("name", lastName).toString()
        Diag.add("I", "headphones ${if (on) "connected" else "disconnected"}: $lastKind${if (lastName.isEmpty()) "" else " ($lastName)"}")
        emit(json)
    }

    /** The headphone outputs now, or null when Android refuses the list (then nothing is decided). */
    private fun headphones(): List<AudioDeviceInfo>? = runCatching {
        audio?.getDevices(AudioManager.GET_DEVICES_OUTPUTS)?.filter { it.type in AudioRoutes.HEADPHONES } ?: emptyList()
    }.getOrNull()

    private fun kindOf(d: AudioDeviceInfo): String = when (d.type) {
        AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES -> "wired"
        AudioDeviceInfo.TYPE_USB_HEADSET -> "usb"
        else -> "bluetooth"
    }

    private fun nameOf(d: AudioDeviceInfo): String = d.productName?.toString()?.trim().orEmpty()

    companion object {
        private const val DEBOUNCE_MS = 1500L
        private val BLUETOOTH = setOf(
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET)

        /**
         * Names of the Bluetooth outputs connected right now (A2DP, SCO and BLE headsets), for car mode
         * and similar. Reads AudioManager only, so no permission is needed. A device with no product name
         * gives "". Returns an empty list when none are connected or Android refuses the lookup.
         * Not cached: each call asks Android again.
         */
        fun bluetoothOutputNames(context: Context): List<String> = runCatching {
            context.getSystemService(AudioManager::class.java)
                ?.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                ?.filter { it.type in BLUETOOTH }
                ?.map { it.productName?.toString()?.trim().orEmpty() }
                ?: emptyList()
        }.getOrDefault(emptyList())
    }
}
