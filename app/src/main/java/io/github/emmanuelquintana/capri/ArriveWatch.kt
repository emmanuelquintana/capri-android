package io.github.emmanuelquintana.capri

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import org.json.JSONObject
import java.net.Inet4Address
import java.security.MessageDigest

/** The pure part of «Llegué bien»: runs on the JVM (ArriveWatchTest). */
internal object ArriveRules {
    /** Away at least this long before coming back counts as «arriving» (a Wi-Fi hiccup at home does not). */
    const val MIN_AWAY_MS = 20 * 60 * 1000L

    /** One offer per this long, whatever the Wi-Fi does. */
    const val QUIET_MS = 6 * 60 * 60 * 1000L

    /**
     * A short fingerprint of a home network from what the phone knows without any permission: the router's address,
     * the phone's own /24, and the DNS servers. Null when there is no router address (nothing to tell it apart by).
     * It is not unique in the world (many homes use 192.168.1.x), so it only ever makes Capri ASK, never act.
     */
    fun fingerprint(gateway: String?, address: String?, dns: List<String>): String? {
        val gw = gateway?.trim().orEmpty()
        if (gw.isEmpty()) return null
        val prefix = address?.trim().orEmpty().substringBeforeLast('.', "")
        val raw = "gw=$gw|net=$prefix|dns=${dns.map { it.trim() }.filter { it.isNotEmpty() }.sorted().joinToString(",")}"
        val sum = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray())
        return sum.take(8).joinToString("") { "%02x".format(it) }
    }

    /** Should Capri offer to tell [who] now? [awaySince] is 0 when the phone has not left the home Wi-Fi. */
    fun shouldOffer(enabled: Boolean, hasHome: Boolean, hasContact: Boolean, atHome: Boolean, awaySince: Long, lastOffer: Long, now: Long): Boolean {
        if (!enabled || !hasHome || !hasContact || !atHome) return false
        if (awaySince <= 0L || now - awaySince < MIN_AWAY_MS) return false
        if (lastOffer > 0L && now - lastOffer < QUIET_MS) return false
        return true
    }
}

/**
 * (1.18, «Llegué bien») when the phone joins the Wi-Fi you saved as home after being away, Capri OFFERS to tell the
 * person you chose that you arrived (the words, the question and the send live in arrive.js; she never sends alone).
 * No location, no background-location permission, no new permission at all: the home is recognised by its Wi-Fi's
 * router/DNS fingerprint (ArriveRules.fingerprint), which Android gives any app. Off until you turn it on and save the
 * Wi-Fi you are on. Nothing leaves the phone: the fingerprint is a hash, kept only in this app's private prefs.
 */
object ArriveWatch {
    private const val PREF = "capri_arrive"

    private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    fun enabled(ctx: Context): Boolean = prefs(ctx).getBoolean("enabled", false)
    fun hasHome(ctx: Context): Boolean = !prefs(ctx).getString("home", null).isNullOrEmpty()
    fun who(ctx: Context): String = prefs(ctx).getString("who", "").orEmpty()
    fun app(ctx: Context): String = prefs(ctx).getString("app", "whatsapp").orEmpty()

    fun setEnabled(ctx: Context, on: Boolean) {
        prefs(ctx).edit().putBoolean("enabled", on).apply()
        refresh(ctx)
    }

    fun setContact(ctx: Context, who: String, app: String) {
        prefs(ctx).edit().putString("who", who.trim().take(60)).putString("app", if (app == "sms") "sms" else "whatsapp").apply()
    }

    fun forgetHome(ctx: Context) {
        prefs(ctx).edit().remove("home").remove("awaySince").apply()
    }

    fun status(ctx: Context): JSONObject =
        JSONObject().put("enabled", enabled(ctx)).put("home", hasHome(ctx)).put("who", who(ctx)).put("app", app(ctx))

    private fun fingerprintOf(cm: ConnectivityManager, net: Network?): String? {
        net ?: return null
        val caps = cm.getNetworkCapabilities(net) ?: return null
        if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return null
        return fingerprintOf(cm.getLinkProperties(net))
    }

    private fun fingerprintOf(lp: LinkProperties?): String? {
        lp ?: return null
        val gateway = lp.routes.firstOrNull { it.isDefaultRoute && it.gateway != null }?.gateway?.hostAddress
        val mine = lp.linkAddresses.map { it.address }.filterIsInstance<Inet4Address>().firstOrNull()?.hostAddress
        return ArriveRules.fingerprint(gateway, mine, lp.dnsServers.mapNotNull { it.hostAddress })
    }

    /** «Esta es mi casa»: saves the Wi-Fi the phone is on. "ok", or "nowifi" when it is not on a Wi-Fi Capri can tell apart. */
    fun saveHome(ctx: Context): String {
        val cm = ctx.applicationContext.getSystemService(ConnectivityManager::class.java) ?: return "nowifi"
        val fp = fingerprintOf(cm, cm.activeNetwork) ?: return "nowifi"
        prefs(ctx).edit().putString("home", fp).remove("awaySince").apply()
        return "ok"
    }

    // ---- the watch itself: one Wi-Fi callback, only while it is on and a home is saved
    private var callback: ConnectivityManager.NetworkCallback? = null
    private var homeNetwork: Network? = null

    /** Called when the service starts and whenever the switch or the saved home changes. */
    fun refresh(ctx: Context) {
        val app = ctx.applicationContext
        val want = enabled(app) && hasHome(app)
        if (!want) return stop(app)
        if (callback != null) return
        val cm = app.getSystemService(ConnectivityManager::class.java) ?: return
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onLinkPropertiesChanged(network: Network, lp: LinkProperties) = seen(app, network, fingerprintOf(lp))
            override fun onLost(network: Network) {
                if (network == homeNetwork) {
                    homeNetwork = null
                    prefs(app).edit().putLong("awaySince", System.currentTimeMillis()).apply()
                }
            }
        }
        try {
            cm.registerNetworkCallback(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), cb)
            callback = cb
        } catch (e: Exception) {
            Diag.add("W", "arrive: ${e.message}")
        }
    }

    fun stop(ctx: Context) {
        val cb = callback ?: return
        callback = null
        homeNetwork = null
        runCatching { ctx.applicationContext.getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(cb) }
    }

    private fun seen(ctx: Context, network: Network, fp: String?) {
        val p = prefs(ctx)
        val home = p.getString("home", null)
        if (fp == null || home == null || fp != home) return
        if (network == homeNetwork) return // the same home connection reporting again
        homeNetwork = network
        val now = System.currentTimeMillis()
        val offer = ArriveRules.shouldOffer(enabled(ctx), true, who(ctx).isNotEmpty(), true, p.getLong("awaySince", 0L), p.getLong("lastOffer", 0L), now)
        val edit = p.edit().remove("awaySince")
        if (offer) edit.putLong("lastOffer", now)
        edit.apply()
        if (offer) CapriService.current?.overlay?.emit("arrive:home", status(ctx).toString())
    }
}
