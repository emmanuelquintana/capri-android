package io.github.emmanuelquintana.capri.ears2

import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference

class SessionManagerTest {

    /** Motor de prueba: devuelve [text] tras [delayMs], o lanza si [fails]; si [gate] existe, espera a que se abra. */
    private class FakeEngine(
        override val id: String,
        private val text: String = "hola",
        private val delayMs: Long = 0,
        private val gate: CountDownLatch? = null,
        private val fails: Boolean = false,
    ) : AsrEngine {
        override fun isReady() = true

        override fun transcribe(pcm: ShortArray, rate: Int, lang: String, cancelled: () -> Boolean): AsrResult {
            gate?.await(2, TimeUnit.SECONDS)
            if (delayMs > 0) Thread.sleep(delayMs)
            if (fails) throw IllegalStateException("fallo simulado")
            return AsrResult(text, 0.9f, id, delayMs)
        }
    }

    /** Recoge la única entrega de [SessionManager.recognize]. */
    private class Outcome {
        val latch = CountDownLatch(1)
        val calls = AtomicInteger(0)
        val result = AtomicReference<AsrResult?>(null)
        val callback: (Long, AsrResult?) -> Unit = { _, r ->
            calls.incrementAndGet()
            result.set(r)
            latch.countDown()
        }
    }

    private val pcm = ShortArray(160)

    @Test fun lateResultForCancelledSessionIsDiscarded() {
        val gate = CountDownLatch(1)
        val manager = SessionManager(listOf(FakeEngine("lento", gate = gate)))
        val out = Outcome()
        val id = manager.begin()
        manager.recognize(id, pcm, 16000, "es", out.callback)
        manager.cancel()
        gate.countDown()
        assertFalse("no debe llegar resultado de una sesión cancelada", out.latch.await(500, TimeUnit.MILLISECONDS))
        assertEquals(0, out.calls.get())
    }

    @Test fun beginInvalidatesThePreviousSession() {
        val gate = CountDownLatch(1)
        val manager = SessionManager(listOf(FakeEngine("lento", gate = gate)))
        val out = Outcome()
        val first = manager.begin()
        manager.recognize(first, pcm, 16000, "es", out.callback)
        val second = manager.begin()
        assertFalse(manager.isCurrent(first))
        assertTrue(manager.isCurrent(second))
        gate.countDown()
        assertFalse(out.latch.await(500, TimeUnit.MILLISECONDS))
        assertEquals(0, out.calls.get())
    }

    @Test fun blankEngineIsSkippedAndUsableOneIsDelivered() {
        val manager = SessionManager(listOf(FakeEngine("a", text = "   "), FakeEngine("b", text = "enciende la luz")))
        val out = Outcome()
        val id = manager.begin()
        manager.recognize(id, pcm, 16000, "es", out.callback)
        assertTrue(out.latch.await(2, TimeUnit.SECONDS))
        assertEquals("b", out.result.get()!!.engineId)
        assertEquals("enciende la luz", out.result.get()!!.text)
    }

    @Test fun allBlankDeliversNull() {
        val manager = SessionManager(listOf(FakeEngine("a", text = ""), FakeEngine("b", text = " ")))
        val out = Outcome()
        val id = manager.begin()
        manager.recognize(id, pcm, 16000, "es", out.callback)
        assertTrue(out.latch.await(2, TimeUnit.SECONDS))
        assertNull(out.result.get())
        assertEquals(1, out.calls.get())
    }

    @Test fun engineExceptionIsTolerated() {
        val manager = SessionManager(listOf(FakeEngine("roto", fails = true), FakeEngine("ok", text = "sí")))
        val out = Outcome()
        val id = manager.begin()
        manager.recognize(id, pcm, 16000, "es", out.callback)
        assertTrue(out.latch.await(2, TimeUnit.SECONDS))
        assertEquals("ok", out.result.get()!!.engineId)
    }

    @Test fun allEnginesFailingDeliversNull() {
        val manager = SessionManager(listOf(FakeEngine("roto1", fails = true), FakeEngine("roto2", fails = true)))
        val out = Outcome()
        val id = manager.begin()
        manager.recognize(id, pcm, 16000, "es", out.callback)
        assertTrue(out.latch.await(2, TimeUnit.SECONDS))
        assertNull(out.result.get())
    }

    @Test fun higherPriorityWinsWhenItArrivesWithinGrace() {
        val manager = SessionManager(listOf(FakeEngine("prioritario", delayMs = 100), FakeEngine("rapido", delayMs = 0)))
        val out = Outcome()
        val id = manager.begin()
        manager.recognize(id, pcm, 16000, "es", out.callback)
        assertTrue(out.latch.await(2, TimeUnit.SECONDS))
        assertEquals("prioritario", out.result.get()!!.engineId)
    }

    @Test fun lowerPriorityWinsWhenHigherPriorityIsLateBeyondGrace() {
        val manager = SessionManager(listOf(FakeEngine("prioritario", delayMs = 1000), FakeEngine("rapido", delayMs = 0)))
        val out = Outcome()
        val id = manager.begin()
        manager.recognize(id, pcm, 16000, "es", out.callback)
        assertTrue(out.latch.await(2, TimeUnit.SECONDS))
        assertEquals("rapido", out.result.get()!!.engineId)
    }
}
