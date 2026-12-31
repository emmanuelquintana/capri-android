package io.github.emmanuelquintana.capri

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject

/**
 * (1.18, «Modo coche») the pure part of car mode: when it starts, which notice is a message to read aloud, and how the kept
 * messages are trimmed. No Android objects in here (JVM test: CarModeTest.kt).
 */
internal object CarModeRules {
    const val CATEGORY_MESSAGE = "msg"
    const val TWO_HOURS_MS = 2L * 60 * 60 * 1000

    /**
     * Messages are read aloud and answered by voice when car mode is on, or when «Contestar hablando» (anywhere) is on. The second
     * is off by default and needs no Bluetooth.
     */
    fun readsMessages(carActive: Boolean, anywhere: Boolean): Boolean = carActive || anywhere

    /** Car mode is on when it is enabled and one of the chosen devices is connected now. No devices chosen: never by itself. */
    fun shouldStart(enabled: Boolean, selected: Set<String>, connectedKeys: Set<String>): Boolean =
        enabled && selected.isNotEmpty() && selected.any { it in connectedKeys }

    /**
     * A message a person wrote: a messaging category or a notice with a free-form reply. Never a bank's, an ongoing one, a group
     * summary, media, or Capri's own.
     */
    fun isMessage(
        category: String?, hasReply: Boolean, isBank: Boolean, ongoing: Boolean, groupSummary: Boolean, media: Boolean,
        pkg: String, own: String,
    ): Boolean {
        if (isBank || ongoing || groupSummary || media || pkg == own) return false
        return category == CATEGORY_MESSAGE || hasReply
    }

    /**
     * Which kept items stay, by index (the list is oldest first): not older than [ttlMs], and at most the [max] newest.
     * Returned in the same order.
     */
    fun trimInbox(items: List<Long>, now: Long, max: Int = 10, ttlMs: Long = TWO_HOURS_MS): List<Int> {
        val fresh = items.indices.filter { now - items[it] <= ttlMs }
        return fresh.takeLast(max)
    }
}

/**
 * (1.18, «Modo coche») Emma turns it on in Ajustes and picks the Bluetooth device of her car. When one of them connects, Capri
 * reads her new messages aloud and keeps the mic open for an answer; when it disconnects (after 20 s, Bluetooth flaps), it ends.
 * What it keeps is in memory only (10 at most, 2 hours): gone when car mode ends or the notification access does.
 * Her page is told through «car:state» and «car:message»; Ears keeps the conversation open while she is answering.
 */
internal object CarMode {
    private const val PREF = "capri_car"
    private const val GRACE_MS = 20_000L
    private const val LISTEN_MAX_MS = 60_000L

    private val main by lazy { Handler(Looper.getMainLooper()) }

    /** On now: a chosen device is connected (or «probar ahora» is on). Changed on the main thread only. */
    @Volatile var active = false
        private set

    /** «Probar / activar ahora» (Ajustes, car:set now): on until it is switched off again; never stored. */
    @Volatile private var manualOn = false
    val manual: Boolean get() = manualOn

    private var appCtx: Context? = null
    private var offPending = false
    private var ownedConversation = false

    /** The kept messages, oldest first, with their time. Guarded by itself. */
    private val box = ArrayList<Pair<Long, JSONObject>>()

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    fun enabled(ctx: Context): Boolean = prefs(ctx).getBoolean("enabled", false)

    fun setEnabled(ctx: Context, on: Boolean) {
        prefs(ctx).edit().putBoolean("enabled", on).apply()
        refresh(ctx)
    }

    fun devices(ctx: Context): Set<String> = prefs(ctx).getStringSet("devices", null)?.toSet().orEmpty()

    fun setDevices(ctx: Context, keys: Set<String>) {
        prefs(ctx).edit().putStringSet("devices", keys.toSet()).apply()
        refresh(ctx)
    }

    /** Read the whole message aloud (on by default); off = only who wrote. */
    fun full(ctx: Context): Boolean = prefs(ctx).getBoolean("full", true)

    fun setFull(ctx: Context, on: Boolean) {
        prefs(ctx).edit().putBoolean("full", on).apply()
    }

    /** «Contestar hablando» (1.18): read new messages and answer by voice at any time, not only in the car. Off by default. */
    fun anywhere(ctx: Context): Boolean = prefs(ctx).getBoolean("anywhere", false)

    fun setAnywhere(ctx: Context, on: Boolean) {
        prefs(ctx).edit().putBoolean("anywhere", on).apply()
        if (!on) {
            // nothing kept for the car stays when the switch goes off outside the car
            if (!active) clearInbox()
            release(ctx)
        }
    }

    fun setManual(ctx: Context, on: Boolean) {
        manualOn = on
        refresh(ctx)
    }

    fun attach(ctx: Context) = refresh(ctx)

    /** Car mode ends with the service: the mic it held goes, the kept messages too. */
    fun detach(ctx: Context) {
        val app = ctx.applicationContext
        appCtx = app
        onMain {
            main.removeCallbacks(offLater)
            offPending = false
            turnOff(app)
        }
    }

    /** Recomputes on, off from the devices now connected and the settings. Safe from any thread. */
    fun refresh(ctx: Context) {
        val app = ctx.applicationContext
        appCtx = app
        onMain { recompute(app) }
    }

    private fun wanted(app: Context): Boolean {
        val keys = BluetoothWatch.connected(app).map { it.first }.toSet()
        return manualOn || CarModeRules.shouldStart(enabled(app), devices(app), keys)
    }

    private fun deviceName(app: Context): String {
        val selected = devices(app)
        return BluetoothWatch.connected(app).firstOrNull { it.first in selected }?.second.orEmpty()
    }

    private fun recompute(app: Context) {
        if (wanted(app)) {
            // back in the car within the grace time: the same ride goes on
            if (offPending) {
                main.removeCallbacks(offLater)
                offPending = false
            }
            if (!active) {
                active = true
                emitState(true, deviceName(app))
            }
        } else if (active && !offPending) {
            offPending = true
            main.postDelayed(offLater, GRACE_MS)
        }
    }

    /** The grace time is over and nothing brought her back: the car mode ends. */
    private val offLater = Runnable {
        offPending = false
        val app = appCtx ?: return@Runnable
        if (!wanted(app)) turnOff(app)
    }

    private fun turnOff(app: Context) {
        releaseNow(app)
        synchronized(box) { box.clear() }
        if (active) {
            active = false
            emitState(false, "")
        }
    }

    private fun emitState(on: Boolean, device: String) {
        CapriService.current?.overlay?.emit("car:state", JSONObject().put("on", on).put("device", device).toString())
    }

    /** What her page shows of car mode (car:status). */
    fun status(ctx: Context): JSONObject {
        val app = ctx.applicationContext
        val connected = BluetoothWatch.connected(app)
        val selected = devices(app)
        return JSONObject()
            .put("enabled", enabled(app))
            .put("on", active)
            .put("manual", manualOn)
            .put("device", connected.firstOrNull { it.first in selected }?.second.orEmpty())
            .put("full", full(app))
            .put("anywhere", anywhere(app))
            .put("selected", JSONArray(selected.sorted()))
            .put("connected", pairs(connected))
            .put("seen", pairs(BluetoothWatch.seen(app)))
    }

    private fun pairs(list: List<Pair<String, String>>): JSONArray {
        val out = JSONArray()
        list.forEach { out.put(JSONObject().put("key", it.first).put("name", it.second)) }
        return out
    }

    // ---- the mic: open for a while after a message, so she can answer without «Oye Capri» ----

    private val releaseLater = Runnable { appCtx?.let { releaseNow(it) } }

    /** Keeps the conversation open for [ms] (0 = let it go now). It never takes over a conversation you started yourself. */
    fun listenFor(ctx: Context, ms: Long) {
        val app = ctx.applicationContext
        appCtx = app
        onMain {
            if (ms <= 0L) {
                releaseNow(app)
            } else {
                if (!Ears.conversation) {
                    Ears.setConversation(app, true)
                    ownedConversation = Ears.conversation
                }
                main.removeCallbacks(releaseLater)
                main.postDelayed(releaseLater, ms.coerceAtMost(LISTEN_MAX_MS))
            }
        }
    }

    fun release(ctx: Context) = listenFor(ctx, 0L)

    private fun releaseNow(app: Context) {
        main.removeCallbacks(releaseLater)
        if (ownedConversation) {
            ownedConversation = false
            Ears.setConversation(app, false)
        }
    }

    // ---- the inbox: the messages kept for «léeme los mensajes», in memory only ----

    /** Keeps one message (its «at» is its time). Only the newest 10 within 2 hours stay. */
    fun keep(item: JSONObject) {
        val now = System.currentTimeMillis()
        synchronized(box) {
            box.add(item.optLong("at", now) to item)
            val kept = CarModeRules.trimInbox(box.map { it.first }, now).map { box[it] }
            box.clear()
            box.addAll(kept)
        }
    }

    /** The kept messages, oldest first, and they are cleared (car:inbox). */
    fun inbox(ctx: Context): JSONArray {
        val now = System.currentTimeMillis()
        val out = JSONArray()
        synchronized(box) {
            CarModeRules.trimInbox(box.map { it.first }, now).forEach { out.put(box[it].second) }
            box.clear()
        }
        return out
    }

    /** The notification access is gone: nothing kept stays. */
    fun clearInbox() = synchronized(box) { box.clear() }

    private fun onMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) block() else main.post { block() }
    }
}
