package io.github.emmanuelquintana.capri

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.graphics.Typeface
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo

/** Android 7 (API 24/25) fallbacks: each helper uses the newer API on 26+ and the older one below it. */
object Compat {
    /** Creates or updates a channel. Channels don't exist below Android 8: nothing to do there. */
    fun channel(nm: NotificationManager?, id: String, name: CharSequence, importance: Int,
                configure: (NotificationChannel.() -> Unit)? = null) {
        if (Build.VERSION.SDK_INT < 26 || nm == null) return
        nm.createNotificationChannel(NotificationChannel(id, name, importance).apply { configure?.invoke(this) })
    }

    /** Creates the channel only when it is missing (the callers' old check). */
    fun ensureChannel(nm: NotificationManager?, id: String, name: CharSequence, importance: Int,
                      configure: (NotificationChannel.() -> Unit)? = null) {
        if (Build.VERSION.SDK_INT < 26 || nm == null) return
        if (nm.getNotificationChannel(id) == null) channel(nm, id, name, importance, configure)
    }

    /** The importance of a channel, or null below Android 8. */
    fun channelImportance(nm: NotificationManager?, id: String): Int? =
        if (Build.VERSION.SDK_INT < 26 || nm == null) null else nm.getNotificationChannel(id)?.importance

    /** Notification.Builder on the channel (26+); below it the channel's importance becomes the priority. */
    @Suppress("DEPRECATION")
    fun builder(c: Context, channelId: String, importance: Int): Notification.Builder {
        if (Build.VERSION.SDK_INT >= 26) return Notification.Builder(c, channelId)
        val priority = when (importance) {
            NotificationManager.IMPORTANCE_MIN -> Notification.PRIORITY_MIN
            NotificationManager.IMPORTANCE_LOW -> Notification.PRIORITY_LOW
            NotificationManager.IMPORTANCE_HIGH -> Notification.PRIORITY_HIGH
            NotificationManager.IMPORTANCE_MAX -> Notification.PRIORITY_MAX
            else -> Notification.PRIORITY_DEFAULT
        }
        return Notification.Builder(c).setPriority(priority)
    }

    /** Starts a foreground service (26+); on 7.x a plain start, the service calls startForeground itself. */
    fun startForeground(c: Context, intent: Intent) {
        // (1.18.1, Play vitals: crashes up on Android 14-17) Android refuses this from the background
        // (ForegroundServiceStartNotAllowedException, or a plain start when the app is restricted): it must never take the app down.
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(intent) else c.startService(intent)
        } catch (e: Exception) {
            Diag.add("W", "service start refused: ${e.javaClass.simpleName} ${e.message}")
        }
    }

    /**
     * (1.18.1) The type a foreground service falls back to when the typed start is refused. Untyped startForeground() means
     * «every type of the manifest» (microphone, screen capture…), which Android refuses again without those permissions, and
     * then the service never goes foreground and the system kills the app («did not then call startForeground»).
     * Android 14+: special use only (the service's base type). Android 10-13: no type. Below: the plain call (-1 = none).
     */
    fun fallbackForegroundType(sdk: Int): Int = when {
        sdk >= 34 -> android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        sdk >= 29 -> 0
        else -> -1
    }

    /** A font from res/font (Resources.getFont is 26+; ResourcesCompat reads it on 7 too); the system face if it fails. */
    fun font(c: Context, id: Int, fallback: Typeface): Typeface =
        runCatching { androidx.core.content.res.ResourcesCompat.getFont(c, id) }.getOrNull() ?: fallback

    /** AccessibilityNodeInfo.isEditable (28+); below it an EditText counts. */
    fun isEditable(n: AccessibilityNodeInfo): Boolean =
        if (Build.VERSION.SDK_INT >= 28) n.isEditable else n.className?.contains("EditText") == true

    /** ValueAnimator.areAnimatorsEnabled (26+); on 7 the system's animator scale setting says the same. */
    fun animatorsEnabled(c: Context): Boolean =
        if (Build.VERSION.SDK_INT >= 26) android.animation.ValueAnimator.areAnimatorsEnabled()
        else android.provider.Settings.Global.getFloat(c.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) != 0f

    /** AccessibilityNodeInfo.getHintText (26+). */
    fun hintText(n: AccessibilityNodeInfo): CharSequence? = if (Build.VERSION.SDK_INT >= 26) n.hintText else null

    /** The window type of an overlay: the same «draw over apps» grant covers both. */
    @Suppress("DEPRECATION")
    fun overlayType(): Int =
        if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else WindowManager.LayoutParams.TYPE_PHONE

    /** Audio focus: an AudioFocusRequest on 26+, the older calls on 24/25. */
    class Focus(private val am: AudioManager, private val gain: Int, attributes: AudioAttributes?,
                handler: Handler?, private val listener: AudioManager.OnAudioFocusChangeListener) {
        private val req: AudioFocusRequest? = if (Build.VERSION.SDK_INT < 26) null else {
            val b = AudioFocusRequest.Builder(gain)
            if (attributes != null) b.setAudioAttributes(attributes)
            if (handler != null) b.setOnAudioFocusChangeListener(listener, handler) else b.setOnAudioFocusChangeListener(listener)
            b.build()
        }

        /** Returns the AudioManager result code (AUDIOFOCUS_REQUEST_*). */
        @Suppress("DEPRECATION")
        fun request(): Int {
            val r = req
            return if (r != null) requestOreo(r) else am.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, gain)
        }

        @Suppress("DEPRECATION")
        fun abandon() {
            val r = req
            if (r != null) abandonOreo(r) else am.abandonAudioFocus(listener)
        }

        // req is only ever non-null on 26+ (see above), so these two calls never run on 24/25
        @android.annotation.TargetApi(26)
        private fun requestOreo(r: AudioFocusRequest): Int = am.requestAudioFocus(r)

        @android.annotation.TargetApi(26)
        private fun abandonOreo(r: AudioFocusRequest) { am.abandonAudioFocusRequest(r) }
    }

    /** MediaPlayer.seekTo with SEEK_CLOSEST (26+); on 7.x the plain seekTo(ms) it has always had. */
    fun seekTo(p: android.media.MediaPlayer, ms: Long) {
        if (Build.VERSION.SDK_INT >= 26) p.seekTo(ms, android.media.MediaPlayer.SEEK_CLOSEST) else p.seekTo(ms.toInt())
    }
}
