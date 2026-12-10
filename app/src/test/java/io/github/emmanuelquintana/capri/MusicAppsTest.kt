package io.github.emmanuelquintana.capri

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MusicAppsTest {
    @Test fun packagesAndBack() {
        assertEquals("com.google.android.apps.youtube.music", MusicApps.pkgFor("ytmusic"))
        assertEquals("com.apple.android.music", MusicApps.pkgFor("applemusic"))
        assertEquals("com.spotify.music", MusicApps.pkgFor("spotify"))
        assertEquals("com.aspiro.tidal", MusicApps.pkgFor("tidal"))
        assertEquals("tidal", MusicApps.serviceForPkg("com.aspiro.tidal"))
        assertNull(MusicApps.pkgFor("nope"))
        assertEquals("applemusic", MusicApps.serviceForPkg("com.apple.android.music"))
        assertEquals("ytmusic", MusicApps.serviceForPkg("com.google.android.apps.youtube.music"))
        assertNull(MusicApps.serviceForPkg("com.google.android.youtube"))
    }

    @Test fun searchUrls() {
        assertEquals("https://music.youtube.com/search?q=Bad+Bunny", MusicApps.searchUrl("ytmusic", " Bad Bunny "))
        assertEquals("https://music.apple.com/search?term=Ang%C3%A8le", MusicApps.searchUrl("applemusic", "Angèle"))
        assertEquals("https://music.youtube.com/", MusicApps.searchUrl("ytmusic", ""))
        assertEquals("https://music.apple.com/", MusicApps.searchUrl("applemusic", "  "))
    }

    @Test fun labels() {
        assertEquals("YouTube Music", MusicApps.label("ytmusic"))
        assertEquals("Apple Music", MusicApps.label("applemusic"))
        assertEquals("Spotify", MusicApps.label("spotify"))
    }
}
