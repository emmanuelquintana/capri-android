package io.github.emmanuelquintana.capri.wear

/**
 * (1.18, the face) Which drawable shows each of Capri's faces on the watch. The phone sends a face name in its reply
 * (smug, aside, wide, ...); a name the watch has no picture for falls back to the default grin. Pure Kotlin on purpose
 * (no Android imports), so it can be unit tested on the JVM.
 */
object FaceMap {
    /** The idle face (capri-face.png). */
    const val DEFAULT = "grin"

    private val known = setOf(
        "grin", "smug", "aside", "wide", "thinking", "sad", "love", "laugh",
        "wink", "surprised", "sleepy", "look", "calm",
    )

    /** The drawable's resource name for a face name: "face_smug", "face_grin" for anything unknown or null. */
    fun resName(face: String?): String {
        val key = face?.trim()?.lowercase().orEmpty()
        return "face_" + (if (key in known) key else DEFAULT)
    }
}
