package io.github.emmanuelquintana.capri

/** A snapshot of the chosen list: skip removed tracks without leaving that list. */
internal object MusicQueue {
    fun next(library: List<MusicLibrary.Track>, queue: List<String>?, current: String?, step: Int): MusicLibrary.Track? {
        val byId = library.associateBy { it.id }
        val ordered = queue?.mapNotNull { byId[it] } ?: library
        val at = ordered.indexOfFirst { it.id == current }
        return if (at < 0) null else ordered.getOrNull(at + step)
    }
}
