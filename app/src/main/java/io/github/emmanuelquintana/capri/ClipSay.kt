package io.github.emmanuelquintana.capri

import android.content.Context
import io.github.emmanuelquintana.voice.CapriVoiceClipPlayer
import io.github.emmanuelquintana.voice.ClipPlaybackResult
import io.github.emmanuelquintana.voice.VoiceClip
import io.github.emmanuelquintana.voice.VoiceClipLibrary

/**
 * (1.17) A phrase of her pack out loud, with her recorded voice only: never the phone's voice. Same rules as
 * MainActivity.clipSay: nothing plays without her clips for the app's language, with «Hablar» off or with her voice
 * switched off. [has] tells a page whether there is a clip, so its 🔊 shows only then; stop() silences it.
 */
class ClipSay(private val host: Context) {
    private var preview: CapriVoiceClipPlayer? = null

    /** Her pack for the app's language, when it is installed and her voice is on. */
    private fun library(): Pair<String, VoiceClipLibrary>? {
        if (!CapriVoice.clipsOn(host) || !Store(host).configFlag("speak", true)) return null
        val lang = CapriVoice.voiceLang(Lang.current(host)) ?: return null
        val lib = CapriVoice.installed(lang) ?: return null
        return lang to lib
    }

    /** "guide.ob.s1" matches exactly that event (and "guide.ob.s1.x"), never "guide.ob.s10". */
    private fun clipOf(lib: VoiceClipLibrary, prefix: String): VoiceClip? =
        lib.listClips().filter { it.eventId == prefix || it.eventId.startsWith("$prefix.") }.randomOrNull()

    /** True when [prefix] has a clip to say now. False when her pack or the clip is missing: then there is only the text. */
    fun has(prefix: String): Boolean {
        if (prefix.isEmpty()) return false
        val (_, lib) = library() ?: return false
        return clipOf(lib, prefix) != null
    }

    /** Says [prefix] now with her voice, replacing what she was saying. [onDone] runs when that clip ends by itself. */
    fun say(prefix: String, id: String, onDone: () -> Unit = {}): Boolean {
        stop()
        if (prefix.isEmpty()) return false
        val (_, lib) = library() ?: return false
        val clip = clipOf(lib, prefix) ?: return false
        val store = Store(host)
        val player = CapriVoiceClipPlayer(lib)
        preview = player
        val result = runCatching {
            player.playEvent(id, clip.eventId, clip.language, clip.emotion,
                volume = store.configNumber("voiceClipVolume", 1.0).toFloat().coerceIn(0f, 1f),
                speed = store.configNumber("voiceClipSpeed", 1.0).toFloat().coerceIn(0.75f, 1.25f)) { ev ->
                if (ev.state.name in setOf("VOICE_FINISHED", "VOICE_CANCELLED", "VOICE_ERROR") && preview === player) {
                    preview = null
                    onDone()
                }
            }
        }.getOrNull()
        if (result != ClipPlaybackResult.QUEUED) { stop(); return false }
        return true
    }

    /** Silences her voice now. The old clip's end is not reported: its player is already forgotten. */
    fun stop() {
        val old = preview ?: return
        preview = null
        runCatching { old.stop() }
    }
}
