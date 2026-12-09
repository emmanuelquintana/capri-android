package io.github.emmanuelquintana.capri

import org.junit.Assert.*
import org.junit.Test
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class CloudEarCancellationTest {
    private class Connection : HttpURLConnection(URL("https://example.invalid")) {
        val disconnected = CountDownLatch(1)
        override fun connect() = Unit
        override fun usingProxy() = false
        override fun disconnect() { disconnected.countDown() }
    }

    @Test fun cancellationBeforeConnectionPreventsAttachingIt() {
        val request = CloudEar.Request()
        request.cancel()
        assertTrue(request.cancelled())
        assertFalse(request.attach(Connection()))
        val future = FutureTask { "never runs" }
        request.attach(future)
        assertTrue(future.isCancelled)
    }

    @Test fun cancellationDisconnectsAnAlreadyAttachedConnection() {
        val request = CloudEar.Request()
        val connection = Connection()
        val future = FutureTask { "never runs" }
        request.attach(future)
        assertTrue(request.attach(connection))
        request.cancel()
        assertTrue(future.isCancelled)
        assertTrue(connection.disconnected.await(2, TimeUnit.SECONDS))
        request.cancel() // idempotent
    }

    @Test fun racingCancellationCannotLeaveAnAttachedConnectionRunning() {
        repeat(40) {
            val request = CloudEar.Request()
            val connection = Connection()
            val started = CountDownLatch(1)
            val attached = AtomicBoolean(false)
            val binder = Thread {
                started.await()
                attached.set(request.attach(connection))
            }
            binder.start()
            started.countDown()
            request.cancel()
            binder.join()
            if (attached.get()) assertTrue(connection.disconnected.await(2, TimeUnit.SECONDS))
            assertTrue(request.cancelled())
        }
    }
}
