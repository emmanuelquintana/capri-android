package io.github.emmanuelquintana.capri

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import org.json.JSONObject

/**
 * The player tab's view of any music app (Spotify, Tidal, YouTube Music, Apple Music, Amazon Music): what plays in
 * that app and its controls, read from the app's MediaSession through the notification access Capri already has
 * (CapriNotifications.kt). Services are named by id: spotify, tidal, ytmusic, applemusic, amazon.
 */
object MusicSession {
    private val packages = mapOf(
        "spotify" to "com.spotify.music",
        "tidal" to "com.aspiro.tidal",
        "ytmusic" to "com.google.android.apps.youtube.music",
        "applemusic" to "com.apple.android.music",
        "amazon" to "com.amazon.mp3",
    )

    /** The Android package of a service id, or null for an unknown id. */
    fun pkg(service: String): String? = packages[service]

    /** Is the service's app installed on this phone? (needs the <queries> entry in AndroidManifest.xml on Android 11+) */
    fun installed(c: Context, service: String): Boolean {
        val name = pkg(service) ?: return false
        return try {
            c.packageManager.getPackageInfo(name, 0)
            true
        } catch (_: Exception) {
            false
        }
    }

    /** Has Capri been given notification access (Android's "enabled_notification_listeners" lists it)? */
    fun listening(c: Context): Boolean {
        val flat = Settings.Secure.getString(c.contentResolver, "enabled_notification_listeners") ?: return false
        return flat.contains(c.packageName)
    }

    /** What the service's app plays now (see CapriNotifications.stateFor); {} when nothing does or no access. */
    fun state(c: Context, service: String): JSONObject {
        val name = pkg(service) ?: return JSONObject()
        return CapriNotifications.instance?.stateFor(name) ?: JSONObject()
    }

    /**
     * Sends [action] (play, pause, toggle, next, previous, stop, seek, rewind) to the service's app; [ms] is the
     * position for seek. False when the app has no session, the action is unknown, or it cannot be sent.
     */
    fun control(c: Context, service: String, action: String, ms: Long = 0): Boolean {
        val name = pkg(service) ?: return false
        val notifications = CapriNotifications.instance ?: return false
        return notifications.controlFor(name, action, ms)
    }

    /**
     * Opens an https [url] in the service's app when it is installed (else in whatever app handles the link).
     * False for any other scheme, or when nothing can open it.
     */
    fun open(c: Context, service: String, url: String): Boolean {
        val uri = Uri.parse(url)
        if (uri.scheme != "https" || uri.host.isNullOrEmpty()) return false
        return try {
            val intent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (installed(c, service)) pkg(service)?.let { intent.setPackage(it) }
            c.startActivity(intent)
            true
        } catch (_: ActivityNotFoundException) {
            false
        } catch (_: Exception) {
            false
        }
    }

    /** Android's screen where Capri gets notification access. */
    fun openListenerSettings(c: Context) {
        runCatching {
            c.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
