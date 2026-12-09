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
}
