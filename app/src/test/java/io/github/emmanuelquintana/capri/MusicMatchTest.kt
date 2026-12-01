package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MusicMatchTest {
    @Test fun findsTitleAndArtistInAnyOrder() {
        assertTrue(MusicLibrary.matches("Café Tacvba - Eres", "eres de cafe tacvba"))
        assertTrue(MusicLibrary.matches("Radiohead - Creep", "creep by radiohead"))
        assertFalse(MusicLibrary.matches("Radiohead - Creep", "creep de otro"))
        assertFalse(MusicLibrary.matches("Radiohead - Creep", ""))
    }
}
