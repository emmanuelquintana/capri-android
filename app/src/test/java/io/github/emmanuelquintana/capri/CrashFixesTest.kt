package io.github.emmanuelquintana.capri

import io.github.emmanuelquintana.capri.ears2.OffMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/** 1.18.1: one test per crash fixed from Play vitals. */
class CrashFixesTest {
    // «Pegar» in a field with a length limit keeps less text than was pasted: the cursor must not go past it (IndexOutOfBounds)
    @Test fun pasteCursorStaysInsideTheField() {
        assertEquals(10, clampCursor(40, 10))
        assertEquals(5, clampCursor(5, 10))
        assertEquals(0, clampCursor(7, 0))
        assertEquals(0, clampCursor(-3, 4))
    }

    // onTrimMemory runs on the main thread: releasing the engines there froze the app (ANR); it goes to another thread
    @Test fun releaseFromTheMainThreadRunsElsewhere() {
        val caller = Thread.currentThread()
        var ran: Thread? = null
        val latch = java.util.concurrent.CountDownLatch(1)
        OffMain.run(true, "test-release") { ran = Thread.currentThread(); latch.countDown() }
        latch.await(2, java.util.concurrent.TimeUnit.SECONDS)
        assertNotEquals(caller, ran)
    }

    @Test fun releaseFromAWorkerRunsRightAway() {
        var ran: Thread? = null
        OffMain.run(false, "test-release") { ran = Thread.currentThread() }
        assertEquals(Thread.currentThread(), ran)
    }
}
