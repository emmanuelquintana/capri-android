package io.github.emmanuelquintana.capri

import io.github.emmanuelquintana.capri.WatchNodes.Node
import io.github.emmanuelquintana.capri.WatchNodes.State
import org.junit.Assert.assertEquals
import org.junit.Test

class WatchNodesTest {
    private val watch = Node("n1", "Galaxy Watch")
    private val other = Node("n2", "Pixel Watch")

    @Test fun noNodesMeansNoWatch() {
        assertEquals(State.NoWatch, WatchNodes.choose(emptyList(), emptySet()))
        assertEquals(State.NoWatch, WatchNodes.choose(emptyList(), setOf("n1")))
    }

    @Test fun nodeWithoutCapabilityIsWatchWithoutApp() {
        assertEquals(State.WithoutApp("n1", "Galaxy Watch"), WatchNodes.choose(listOf(watch), emptySet()))
    }

    @Test fun nodeWithCapabilityIsReady() {
        assertEquals(State.Ready("n1", "Galaxy Watch"), WatchNodes.choose(listOf(watch), setOf("n1")))
    }

    @Test fun capableNodeWinsOverTheFirstOne() {
        assertEquals(State.Ready("n2", "Pixel Watch"), WatchNodes.choose(listOf(watch, other), setOf("n2")))
    }

    @Test fun capabilityOfAnUnknownNodeIsIgnored() {
        assertEquals(State.WithoutApp("n1", "Galaxy Watch"), WatchNodes.choose(listOf(watch), setOf("zzz")))
    }
}
