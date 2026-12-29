package io.github.emmanuelquintana.capri

import android.app.UiModeManager
import android.content.Context
import android.content.res.Configuration
import android.media.AudioManager

/**
 * (1.13.4, community: in Android Auto and during calls the other person heard double or heard themselves) Whether the
 * phone's microphone is somebody else's right now: a phone or VoIP call, a screened call, the car (Android Auto).
 * While it is, her ears let go of the mic at once (no recording, no speech recognizer, no audio mode of her own) and
 * come back by themselves after the call. Nothing here touches the audio: it only looks.
 */
object MicGuard {
    /** "call", "car" or "" (free). */
    fun reason(context: Context): String {
        val audio = context.getSystemService(AudioManager::class.java)
        if (audio != null && blockingMode(audio.mode)) return "call"
        val ui = context.getSystemService(UiModeManager::class.java)
        if (ui != null && ui.currentModeType == Configuration.UI_MODE_TYPE_CAR) return "car"
        return ""
    }

    /** True for the audio modes that mean a call is going on. */
    fun blockingMode(mode: Int): Boolean =
        mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION || mode == AudioManager.MODE_RINGTONE ||
            (android.os.Build.VERSION.SDK_INT >= 29 && mode == AudioManager.MODE_CALL_SCREENING)

    fun busy(context: Context) = reason(context).isNotEmpty()

    /** How long after her own call-type capture opens a switch to «communication» is read as hers, not as somebody's call. */
    const val OWN_GRACE_MS = 4000L

    /** When her ears (or the headset link) last opened a capture of their own (SystemClock.elapsedRealtime), 0 = never. */
    @Volatile var ownOpenedAt = 0L

    fun noteOwnCapture() { ownOpenedAt = android.os.SystemClock.elapsedRealtime() }

    /**
     * (1.17.3, community: «hablar por llamada o usar el micrófono funciona un milisegundo») Whether an audio-mode change is
     * a call that is NOT hers. Some phones switch to MODE_IN_COMMUNICATION by themselves when her ears open the
     * call-type source (the live conversation) or the Bluetooth link: that used to read as «a call started», she let go of
     * the mic, the mode went back to normal, she reopened it: again and again. A real phone call (IN_CALL, ringtone,
     * screening) is always foreign; «communication» is hers only in the moments right after she opened her own capture.
     */
    fun foreignCall(mode: Int, ownOpenedAt: Long, now: Long, graceMs: Long = OWN_GRACE_MS): Boolean {
        if (!blockingMode(mode)) return false
        if (mode == AudioManager.MODE_IN_COMMUNICATION && ownOpenedAt > 0 && now - ownOpenedAt in 0..graceMs) return false
        return true
    }
}
