package io.github.emmanuelquintana.capri

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import org.json.JSONObject

/**
 * (1.18, «Modo coche») the Bluetooth devices that play sound, as the audio system sees them: no permission asked (no
 * BLUETOOTH_CONNECT, no location). Only the devices connected now can be listed; the names seen before are remembered
 * (prefs «capri_bt», 30 at most). Every change goes to her page as «bt:changed» ({key, name, connected}), and to the listeners.
 * Shared with the voice automations: they use [addListener] / [removeListener] or the page's «bt:changed».
 */
object BluetoothWatch {
    private const val PREF = "capri_bt"
    private const val SEEN = "seen"
    private const val SEEN_MAX = 30
    private const val PREFIX = "bt:"

    // AudioDeviceInfo.TYPE_* as numbers, so the pure helper runs on the JVM. The Android 12 ones (26, 27) never show on older phones.
    private const val TYPE_BLUETOOTH_SCO = 7
    private const val TYPE_BLUETOOTH_A2DP = 8
    private const val TYPE_BLE_HEADSET = 26
    private const val TYPE_BLE_SPEAKER = 27

    // Nothing Android is made when this object loads: the helpers above are tested on the JVM
    private val main by lazy { Handler(Looper.getMainLooper()) }
    private val listeners = LinkedHashMap<String, (key: String, name: String, connected: Boolean) -> Unit>()
    private val raw = LinkedHashMap<String, () -> Unit>() // (1.18) the headphones watch (AudioWatch.kt) shares this one callback: told of any device change
    private var callback: AudioDeviceCallback? = null
    private var appCtx: Context? = null

    /** A Bluetooth audio type (A2DP, SCO, BLE headset or speaker). */
    fun isBluetoothType(type: Int): Boolean =
        type == TYPE_BLUETOOTH_SCO || type == TYPE_BLUETOOTH_A2DP || type == TYPE_BLE_HEADSET || type == TYPE_BLE_SPEAKER

    private fun nameOf(d: AudioDeviceInfo): String = d.productName?.toString()?.trim().orEmpty()

    /** "bt:" + the device's product name, or null when it is not Bluetooth. */
    fun key(d: AudioDeviceInfo): String? = if (isBluetoothType(d.type)) PREFIX + nameOf(d) else null

    private fun entry(d: AudioDeviceInfo): Pair<String, String>? {
        val k = key(d) ?: return null
        val name = nameOf(d)
        return if (name.isEmpty()) null else k to name
    }

    /** The Bluetooth outputs connected now, as (key, name), distinct by key. */
    fun connected(ctx: Context): List<Pair<String, String>> {
        val audio = ctx.applicationContext.getSystemService(AudioManager::class.java) ?: return emptyList()
        return audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            .mapNotNull { entry(it) }
            .distinctBy { it.first }
    }

    /** The names seen connected before, as (key, name), by name; at most 30. */
    fun seen(ctx: Context): List<Pair<String, String>> =
        ctx.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE).getStringSet(SEEN, null).orEmpty()
            .filter { it.startsWith(PREFIX) }
            .map { it to it.removePrefix(PREFIX) }
            .filter { it.second.isNotBlank() }
            .sortedBy { it.second.lowercase() }

    /** Starts watching for the service ([onChange] is the service's listener, id "service"). Cheap: one callback for all. */
    fun start(ctx: Context, onChange: (key: String, name: String, connected: Boolean) -> Unit) {
        val app = ctx.applicationContext
        appCtx = app
        addListener("service", onChange)
        connected(app).forEach { remember(app, it.first) }
    }

    /** The service's listener goes; the callback goes when no listener is left. */
    fun stop(ctx: Context) {
        appCtx = ctx.applicationContext
        removeListener("service")
    }

    /** Told of every change, by [id] (a second [id] replaces the first). Several are allowed. */
    fun addListener(id: String, fn: (key: String, name: String, connected: Boolean) -> Unit) {
        synchronized(listeners) { listeners[id] = fn }
        appCtx?.let { ensureRegistered(it) }
    }

    fun removeListener(id: String) {
        val none = synchronized(listeners) {
            listeners.remove(id)
            listeners.isEmpty() && raw.isEmpty()
        }
        if (none) unregister()
    }

    /** (1.18) Told of ANY audio device change (wired, USB, Bluetooth), with no key: the single callback is shared, not a second one. */
    fun addRawListener(ctx: Context, id: String, fn: () -> Unit) {
        val app = ctx.applicationContext
        appCtx = app
        synchronized(listeners) { raw[id] = fn }
        ensureRegistered(app)
    }

    fun removeRawListener(id: String) {
        val none = synchronized(listeners) {
            raw.remove(id)
            listeners.isEmpty() && raw.isEmpty()
        }
        if (none) unregister()
    }

    private fun ensureRegistered(app: Context) {
        if (callback != null) return
        val audio = app.getSystemService(AudioManager::class.java) ?: return
        val cb = object : AudioDeviceCallback() {
            override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>) { fireRaw(); changed(addedDevices, true) }
            override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>) { fireRaw(); changed(removedDevices, false) }
        }
        if (runCatching { audio.registerAudioDeviceCallback(cb, main) }.isSuccess) callback = cb
    }

    private fun unregister() {
        val cb = callback ?: return
        callback = null
        val audio = appCtx?.getSystemService(AudioManager::class.java) ?: return
        runCatching { audio.unregisterAudioDeviceCallback(cb) }
    }

    private fun fireRaw() {
        val fns = synchronized(listeners) { raw.values.toList() }
        for (fn in fns) runCatching { fn() }
    }

    private fun changed(devices: Array<out AudioDeviceInfo>, connected: Boolean) {
        val app = appCtx
        for (d in devices) {
            if (!d.isSink) continue // a headset's microphone is not the car's speaker
            val k = key(d) ?: continue
            val name = nameOf(d)
            if (name.isEmpty()) continue
            if (connected && app != null) remember(app, k)
            CapriService.current?.overlay?.emit(
                "bt:changed",
                JSONObject().put("key", k).put("name", name).put("connected", connected).toString(),
            )
            val fns = synchronized(listeners) { listeners.values.toList() }
            for (fn in fns) runCatching { fn(k, name, connected) }
        }
    }

    private fun remember(ctx: Context, k: String) {
        val prefs = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
        val old = prefs.getStringSet(SEEN, null)?.toSet().orEmpty()
        if (k in old) return
        val next = old + k
        val kept = if (next.size > SEEN_MAX) next.toList().takeLast(SEEN_MAX).toSet() else next
        prefs.edit().putStringSet(SEEN, kept).apply()
    }
}
