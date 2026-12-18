package io.github.emmanuelquintana.capri

import android.app.SearchManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.media.session.MediaController
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.provider.Settings
import android.view.KeyEvent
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

    /**
     * (1.16, Emma: "siempre abre las apps") wakes [service]'s player without showing it: a «play» media key sent only
     * to that app, like a headphone button (its playback service starts in the background). False when it can't be sent.
     */
    fun wake(c: Context, service: String): Boolean {
        val name = pkg(service) ?: return false
        if (!installed(c, service)) return false
        return runCatching {
            for (action in intArrayOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP)) {
                c.sendBroadcast(Intent(Intent.ACTION_MEDIA_BUTTON).setPackage(name)
                    .putExtra(Intent.EXTRA_KEY_EVENT, KeyEvent(action, KeyEvent.KEYCODE_MEDIA_PLAY)))
            }
            true
        }.getOrDefault(false)
    }

    /**
     * (1.16) plays a song in [service]'s app through its media session, without opening the app: [uri] when the app
     * takes links, else a search for [query] («title artist»). A sleeping app is woken first. True only once its
     * session shows that song ([title]); false and nothing opened otherwise. Blocks a few seconds: worker threads only.
     */
    fun playQuiet(c: Context, service: String, uri: String, query: String, title: String): Boolean {
        val name = pkg(service) ?: return false
        val n = CapriNotifications.instance ?: return false
        if (!installed(c, service)) return false
        var controller: MediaController? = n.controllerFor(name)
        if (controller == null) {
            if (!wake(c, service)) return false
            for (i in 0 until 15) {
                Thread.sleep(300)
                controller = n.controllerFor(name)
                if (controller != null) break
            }
            if (controller == null) return false
        }
        val actions = controller.playbackState?.actions ?: 0L
        val tries = mutableListOf<(MediaController.TransportControls) -> Unit>()
        if (uri.startsWith("https://") && actions and PlaybackState.ACTION_PLAY_FROM_URI != 0L) tries += { it.playFromUri(Uri.parse(uri), null) }
        // some apps take a search without saying so in their actions: tried anyway
        if (query.isNotBlank()) tries += { t ->
            t.playFromSearch(query, Bundle().apply {
                putString(MediaStore.EXTRA_MEDIA_FOCUS, MediaStore.Audio.Media.ENTRY_CONTENT_TYPE)
                if (title.isNotBlank()) putString(MediaStore.EXTRA_MEDIA_TITLE, title)
            })
        }
        for (play in tries) {
            val controls = n.controllerFor(name)?.transportControls ?: return false
            if (runCatching { play(controls) }.isFailure) continue
            for (i in 0 until 12) {
                Thread.sleep(300)
                if (sameSong(n.stateFor(name), title)) return true
            }
        }
        return false
    }

    /** Is the session's song [title] (loosely: case, accents and «(feat…)» parts ignored)? */
    private fun sameSong(state: JSONObject, title: String): Boolean {
        val now = loose(state.optString("title"))
        val want = loose(title)
        if (now.isEmpty() || want.isEmpty()) return false
        return now.contains(want) || want.contains(now)
    }

    private fun loose(s: String): String = java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").replace(Regex("[(\\[].*?[)\\]]"), " ").replace(Regex("[^a-z0-9]+"), " ").trim()

    /**
     * (1.16, Emma: "YouTube Music no reproduce") opens [service]'s app already playing: «play from search» for
     * [query] (what Android's assistant uses, it starts the song), else the [url] link in the app.
     */
    fun playInApp(c: Context, service: String, query: String, url: String): Boolean {
        val name = pkg(service)
        if (name != null && installed(c, service) && query.isNotBlank()) {
            val ok = runCatching {
                c.startActivity(Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).setPackage(name)
                    .putExtra(SearchManager.QUERY, query.take(200))
                    .putExtra(MediaStore.EXTRA_MEDIA_FOCUS, MediaStore.Audio.Media.ENTRY_CONTENT_TYPE)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }.isSuccess
            if (ok) return true
        }
        return open(c, service, url)
    }

    /** Android's screen where Capri gets notification access. */
    fun openListenerSettings(c: Context) {
        runCatching {
            c.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
