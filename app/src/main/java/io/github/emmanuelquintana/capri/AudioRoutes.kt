package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaPlayer
import android.media.MediaRecorder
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

    // (1.17, Emma: "que funcione seleccionar micrófono") one concrete microphone from the list of connected ones. Saved as
    // "dev:<type>|<name>" (Android's device ids change on every reconnect). If it isn't connected now, she listens as in "auto".
    fun deviceKey(d: AudioDeviceInfo): String = "dev:${d.type}|${d.productName}"
    /** The microphones Android shows right now (one per type and name), the phone's own first. */
    fun connectedInputs(c: Context): List<AudioDeviceInfo> {
        val audio = c.getSystemService(AudioManager::class.java) ?: return emptyList()
        return runCatching { audio.getDevices(AudioManager.GET_DEVICES_INPUTS).filter { it.isSource } }.getOrDefault(emptyList())
            .distinctBy { deviceKey(it) }.sortedBy { if (it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC) 0 else 1 }
    }
    private fun chosen(c: Context, inputs: List<AudioDeviceInfo>): AudioDeviceInfo? {
        val r = route(c)
        return if (r.startsWith("dev:")) inputs.firstOrNull { deviceKey(it) == r } else null
    }
    private fun wantsBluetoothLink(c: Context): Boolean {
        val r = route(c)
        if (r == "headset") return true
        val t = r.removePrefix("dev:").substringBefore('|').toIntOrNull() ?: return false
        return r.startsWith("dev:") && (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == AudioDeviceInfo.TYPE_BLE_HEADSET)
    }

    /**
     * (1.16, community: "el micrófono de los audífonos casi no se oye, el del teléfono sí") the source her passive ears record
     * from. A call-type source only in a conversation. If the usual one only ever gave silence (some Redmi/MIUI updates do that
     * with VOICE_RECOGNITION), [noteSilence] moves her to the plain microphone source for two weeks.
     */
    fun source(c: Context, cleaning: Boolean): Int = when {
        cleaning -> MediaRecorder.AudioSource.VOICE_COMMUNICATION
        usingPlainSource(c) -> MediaRecorder.AudioSource.MIC
        else -> MediaRecorder.AudioSource.VOICE_RECOGNITION
    }
    fun usingPlainSource(c: Context): Boolean {
        val at = prefs(c).getLong("plainSourceAt", 0L)
        return at > 0 && System.currentTimeMillis() - at < 14L * 24 * 3600 * 1000
    }
    /** Eight seconds of pure silence from the mic: true when the other source is tried now (the caller restarts her ears). */
    fun noteSilence(c: Context, cleaning: Boolean): Boolean {
        if (cleaning) return false
        return if (usingPlainSource(c)) {
            prefs(c).edit().remove("plainSourceAt").apply() // the plain one is silent too: back to the usual next time
            false
        } else {
            prefs(c).edit().putLong("plainSourceAt", System.currentTimeMillis()).apply()
            true
        }
    }

    private var scoOn = false
    private var commSet = false

    /**
     * (1.16) "Solo los audífonos" with a Bluetooth headset: Android only exposes its microphone while the link for it is open,
     * and nobody opened it, so her ears silently stayed on the phone's mic or got nothing. Opened here (only when the way is
     * "headset", it lowers the headset's music quality while listening) and closed with [closeHeadsetLink].
     */
    fun openHeadsetLink(context: Context) {
        if (!wantsBluetoothLink(context)) return
        val audio = context.getSystemService(AudioManager::class.java) ?: return
        runCatching {
            if (route(context) == "headset" && audio.getDevices(AudioManager.GET_DEVICES_INPUTS).any { it.isSource && priority(it.type) > 0 }) return
            val bluetooth = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any {
                it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == AudioDeviceInfo.TYPE_BLE_HEADSET
            }
            if (!bluetooth) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val d = audio.availableCommunicationDevices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO }
                    ?: audio.availableCommunicationDevices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BLE_HEADSET }
                if (d != null && audio.setCommunicationDevice(d)) commSet = true
            } else if (audio.isBluetoothScoAvailableOffCall) {
                @Suppress("DEPRECATION") audio.startBluetoothSco()
                scoOn = true
            }
            if (commSet || scoOn) MicGuard.noteOwnCapture() // (1.17.3) opening the link can switch the audio mode: hers
            // the link takes a moment: up to 2 s for the headset's microphone to show up
            var waited = 0
            while (waited < 2000 && audio.getDevices(AudioManager.GET_DEVICES_INPUTS).none { it.isSource && it.type != AudioDeviceInfo.TYPE_BUILTIN_MIC && priority(it.type) > 0 }) {
                Thread.sleep(100); waited += 100
            }
            Diag.add("I", "ears: headset link opened (${waited} ms)")
        }.onFailure { Diag.add("W", "ears: headset link ${it.javaClass.simpleName}") }
    }

    fun closeHeadsetLink(context: Context) {
        if (!scoOn && !commSet) return
        val audio = context.getSystemService(AudioManager::class.java) ?: return
        runCatching {
            if (commSet && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) audio.clearCommunicationDevice()
            if (scoOn) @Suppress("DEPRECATION") audio.stopBluetoothSco()
        }
        scoOn = false
        commSet = false
    }

    fun preferHeadset(context: Context, mic: AudioRecord) {
        val audio = context.getSystemService(AudioManager::class.java) ?: return
        val way = route(context)
        openHeadsetLink(context)
        runCatching {
            val inputs = audio.getDevices(AudioManager.GET_DEVICES_INPUTS).filter { it.isSource }
            if (way.startsWith("dev:")) {
                val pick = chosen(context, inputs)
                if (pick != null) {
                    if (!mic.setPreferredDevice(pick)) Diag.add("W", "ears: chosen microphone unavailable; using system route")
                    else Diag.add("I", "ears: chosen microphone type ${pick.type}")
                    return
                }
                Diag.add("W", "ears: chosen microphone not connected; automatic")
            }
            if (way == "phone") {
                val own = inputs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC } ?: return
                if (!mic.setPreferredDevice(own)) Diag.add("W", "ears: phone microphone unavailable; using system route")
                return
            }
            val input = inputs.filter { priority(it.type) > 0 }
                .maxByOrNull { priority(it.type) }
            if (input == null) {
                if (way == "headset") Diag.add("W", "ears: no headset microphone found; using system route")
                return
            }
            if (!mic.setPreferredDevice(input)) Diag.add("W", "ears: headset input unavailable; using system route")
            else Diag.add("I", "ears: microphone route type ${input.type} (way $way)")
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
    /** Output types that count as headphones: shared by the headset route and AudioWatch (headphone connect/disconnect). */
    internal val HEADPHONES = setOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET,
        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET)

    /** Her streamed voice (Fish, ElevenLabs, local neural) goes where it was asked to; "auto" leaves it to Android. */
    fun preferOutput(track: AudioTrack) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return
        val d = runCatching { outputDevice() }.getOrNull() ?: return
        if (!runCatching { track.setPreferredDevice(d) }.getOrDefault(false)) Diag.add("W", "voice: output device unavailable; using system route")
    }
    fun preferOutput(player: MediaPlayer) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return
        val d = runCatching { outputDevice() }.getOrNull() ?: return
        runCatching { player.setPreferredDevice(d) }
    }
}
