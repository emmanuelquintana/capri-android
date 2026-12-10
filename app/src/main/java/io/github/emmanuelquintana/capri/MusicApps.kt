package io.github.emmanuelquintana.capri

import java.net.URLEncoder

/**
 * (1.14.0, community: "YouTube Music y Apple Music") the music services she can aim a song at. No official API for
 * either: the app takes "play from search" (MediaStore), else its search page opens in it, else in the web.
 */
object MusicApps {
    private const val YT_MUSIC = "com.google.android.apps.youtube.music"
    private const val APPLE_MUSIC = "com.apple.android.music"
    private const val SPOTIFY = "com.spotify.music"
    private const val TIDAL = "com.aspiro.tidal"
    private const val AMAZON = "com.amazon.mp3"

    /** The services other than Spotify that a song can be aimed at by name. */
    val EXTERNAL = setOf("ytmusic", "applemusic", "tidal", "amazon")

    /** The app's package for a service id ('ytmusic', 'applemusic', 'spotify'), else null. */
    fun pkgFor(service: String): String? = when (service) {
        "ytmusic" -> YT_MUSIC
        "applemusic" -> APPLE_MUSIC
        "tidal" -> TIDAL
        "amazon" -> AMAZON
        "spotify" -> SPOTIFY
        else -> null
    }

    /** The service id of an app's package (the reverse of pkgFor), else null. */
    fun serviceForPkg(pkg: String): String? = when (pkg) {
        YT_MUSIC -> "ytmusic"
        APPLE_MUSIC -> "applemusic"
        TIDAL -> "tidal"
        AMAZON -> "amazon"
        SPOTIFY -> "spotify"
        else -> null
    }

    /** The service's own search page for the query (its front page when the query is empty). */
    fun searchUrl(service: String, query: String): String {
        val term = URLEncoder.encode(query.trim().take(200), "UTF-8")
        return when (service) {
            "ytmusic" -> if (term.isEmpty()) "https://music.youtube.com/" else "https://music.youtube.com/search?q=$term"
            "applemusic" -> if (term.isEmpty()) "https://music.apple.com/" else "https://music.apple.com/search?term=$term"
            "tidal" -> if (term.isEmpty()) "https://listen.tidal.com/" else "https://listen.tidal.com/search?q=$term"
            "amazon" -> if (term.isEmpty()) "https://music.amazon.com/" else "https://music.amazon.com/search/${term.replace("+", "%20")}"
            else -> ""
        }
    }

    /** The name she says for a service. */
    fun label(service: String): String = when (service) {
        "ytmusic" -> "YouTube Music"
        "applemusic" -> "Apple Music"
        "tidal" -> "TIDAL"
        "amazon" -> "Amazon Music"
        "spotify" -> "Spotify"
        else -> service
    }
}
