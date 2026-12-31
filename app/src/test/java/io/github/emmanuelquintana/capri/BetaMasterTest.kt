package io.github.emmanuelquintana.capri

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** (1.18) «Acceso maestro»: only a version with "-beta.N" counts as a beta; the public and Play versions never do. */
class BetaMasterTest {
    @Test fun betaVersionsAreBetas() {
        assertTrue(Beta.isBetaVersion("1.18.0-beta.237"))
    }

    @Test fun publicVersionsAreNot() {
        assertFalse(Beta.isBetaVersion("1.18.0"))
        assertFalse(Beta.isBetaVersion("1.17.2"))
        assertFalse(Beta.isBetaVersion("1.18.0-beta")) // a name without its number is not a build of the channel
        assertFalse(Beta.isBetaVersion(""))
    }
}
