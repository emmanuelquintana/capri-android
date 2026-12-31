package io.github.emmanuelquintana.capri.wear

import org.junit.Assert.assertEquals
import org.junit.Test

class FaceMapTest {
    @Test
    fun knownFacesMapToTheirDrawable() {
        assertEquals("face_smug", FaceMap.resName("smug"))
        assertEquals("face_sleepy", FaceMap.resName("sleepy"))
        assertEquals("face_look", FaceMap.resName("look"))
        assertEquals("face_grin", FaceMap.resName("grin"))
    }

    @Test
    fun namesAreTrimmedAndCaseInsensitive() {
        assertEquals("face_love", FaceMap.resName("  Love "))
    }

    @Test
    fun unknownOrMissingFacesFallBackToGrin() {
        assertEquals("face_grin", FaceMap.resName(null))
        assertEquals("face_grin", FaceMap.resName(""))
        assertEquals("face_grin", FaceMap.resName("angry"))
        assertEquals("face_grin", FaceMap.resName("many"))
    }
}
