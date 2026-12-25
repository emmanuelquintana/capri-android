package io.github.emmanuelquintana.capri

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import io.github.emmanuelquintana.capri.ears2.EngineCache
import io.github.emmanuelquintana.capri.ears2.Ears2
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

private const val MAX_QUEUED = 4 // windows waiting to be written down; more than that, the newest is skipped (RAM bound)
private const val CHUNK = 1600 // 100 ms of 16 kHz mono
private const val WRITE_WAIT_MS = 90_000L // at the end, the last window is still written down (up to this long)
private val EMPTY = ShortArray(0) // the end of the sound, for the writer

/**
 * (1.18, «toma notas de la clase / de la reunión») Capri writes down a class or a meeting while you know it is on.
 *
 * The rules that matter here: the sound never reaches a file, a cache or the network. It lives in RAM as windows of at most
 * 25 s, cut at the quietest moment of the last 3 s (the same cut as VoiceNote), written down with the offline ears
 * (EngineCache.neural) and then set to zero. The text stays in RAM until her page takes it (meeting:stop / meeting:take).
 * Without the offline ears it never starts (noears). While it runs, a permanent notification says so, with a Stop button.
 *
 * Two threads: the capture thread reads the mic and cuts windows (never waits for a model, so no sound is lost while a
 * window is being written down); the writer thread turns each window into text. The mic is lent to this session
 * (Ears.reserveMic), so her «Oye Capri» steps aside and comes back when the session ends, whatever the way it ends.
 */
class MeetingRecorder : Service() {

    @Volatile private var mine: Session? = null

    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> begin()
            ACTION_STOP -> if (session != null) requestStop("user") else stopSelf() // the notification's «Parar»
            else -> Unit
        }
        return START_NOT_STICKY
    }

    /** Runs in onStartCommand, on the main thread: her foreground notice must be up within seconds. */
    private fun begin() {
        val s = session?.takeIf { !it.ended } ?: run { stopSelf(); return }
        mine = s
        val ok = foreground(s)
        s.launchOk = ok
        s.launched.countDown()
        if (!ok) { stopSelf(); return }
        Thread({ s.capture(this@MeetingRecorder) }, "capri-meeting").start()
    }

    private fun foreground(s: Session): Boolean = try {
        val n = notification(this, s.paused, s.startedWall)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        } else {
            startForeground(NOTIFICATION_ID, n)
        }
        true
    } catch (e: Exception) {
        // (Android 12+) a start from the background is refused; (Android 14+) so is a microphone one without the app in view
        Diag.add("W", "meeting: foreground refused ${e.javaClass.simpleName}")
        false
    }

    override fun onDestroy() {
        // her service died in the middle: the session ends with it (never a recording nobody can stop)
        mine?.end("mic")
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "capri.MEETING_START"
        const val ACTION_STOP = "capri.MEETING_STOP"
        private const val CHANNEL = "meetings"
        private const val NOTIFICATION_ID = 4712
        private const val LAUNCH_WAIT_S = 3L
        private const val STOP_WAIT_S = 100L // at least as long as the writer's wait at the end (WRITE_WAIT_MS)

        @Volatile private var session: Session? = null

        private fun fail(code: String) = JSONObject().put("ok", false).put("code", code)

        /**
         * `meeting:start`. Every rule is checked here, before anything is heard, and the answer says which one stopped it:
         * busy (a session is on, or the mic is lent to a song), locked (the app lock), call (a phone or live call),
         * nomic (no microphone permission), noears (no offline ears downloaded for her language), background (Android refused
         * the foreground start). The language is her app's (es or en): the offline ears are those two.
         */
        fun start(service: CapriService): JSONObject {
            val app = service.applicationContext
            if (session?.ended == false) return fail("busy")
            if (AppLock.isLocked(app)) return fail("locked")
            if (Ears.conversation || MicGuard.busy(app)) return fail("call")
            if (!Ears.allowed(app)) return fail("nomic")
            val lang = Ears2.appLang(app) ?: return fail("noears")
            if (!EngineCache.neural(app).isReady()) return fail("noears")
            val ears = service.ears ?: return fail("background")
            if (!ears.reserveMic()) return fail("busy")
            val s = Session(app, ears, lang)
            session = s
            try {
                Compat.startForeground(app, Intent(app, MeetingRecorder::class.java).setAction(ACTION_START))
            } catch (e: Exception) {
                Diag.add("W", "meeting: start refused ${e.javaClass.simpleName}")
                return abort(app, s, "background")
            }
            if (!s.launched.await(LAUNCH_WAIT_S, TimeUnit.SECONDS) || !s.launchOk) return abort(app, s, "background")
            return JSONObject().put("ok", true)
        }

        private fun abort(app: Context, s: Session, code: String): JSONObject {
            s.ears.returnMic()
            s.markEnded()
            session = null
            app.stopService(Intent(app, MeetingRecorder::class.java))
            return fail(code)
        }

        /** `meeting:pause {on}`. Paused, the mic is let go (nothing is heard); the notice says so. */
        fun pause(on: Boolean): JSONObject {
            val s = session?.takeIf { !it.ended } ?: return fail("none")
            s.paused = on
            refreshNotice(s.app, on, s.startedWall)
            return JSONObject().put("ok", true).put("paused", on)
        }

        /** `meeting:stop`: ends the session, waits for its last window, and hands over the whole text (then it is gone from RAM). */
        fun stop(): JSONObject {
            val s = session ?: return JSONObject().put("ok", true).put("seconds", 0L).put("text", "")
            s.end("user")
            s.awaitDone(STOP_WAIT_S)
            session = null
            return JSONObject().put("ok", true).put("seconds", s.seconds()).put("text", s.takeText())
        }

        /** `meeting:take`: the text so far, without ending anything (her page reloaded). */
        fun take(): JSONObject = session?.snapshot() ?: JSONObject().put("text", "").put("seq", 0)

        /** `meeting:state`. */
        fun state(): JSONObject {
            val s = session?.takeIf { !it.ended }
            return JSONObject().put("active", s != null).put("paused", s?.paused == true)
                .put("seconds", s?.seconds() ?: 0L).put("chars", s?.chars() ?: 0)
        }

        /** Asked by the notification's Stop button (and by anything else that ends the session on purpose). */
        fun requestStop(why: String) {
            session?.end(why)
        }

        private fun refreshNotice(c: Context, paused: Boolean, whenMs: Long) = runCatching {
            c.getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, notification(c, paused, whenMs))
        }

        private fun notification(c: Context, paused: Boolean, whenMs: Long): Notification {
            c.getSystemService(NotificationManager::class.java)?.let {
                Compat.ensureChannel(it, CHANNEL, c.getString(R.string.meeting_channel), NotificationManager.IMPORTANCE_LOW)
            }
            val stop = PendingIntent.getService(c, 2, Intent(c, MeetingRecorder::class.java).setAction(ACTION_STOP),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val open = PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            return Compat.builder(c, CHANNEL, NotificationManager.IMPORTANCE_LOW)
                .setSmallIcon(R.drawable.ic_notify)
                .setColor(Hud.RED)
                .setContentTitle(c.getString(R.string.meeting_notify_title))
                .setContentText(c.getString(if (paused) R.string.meeting_notify_paused else R.string.meeting_notify_text))
                .setContentIntent(open)
                .setWhen(whenMs)
                .setUsesChronometer(true)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC) // the words say nothing private: it is seen on the lock screen too
                .addAction(Notification.Action.Builder(null, c.getString(R.string.meeting_notify_stop), stop).build())
                .build()
        }
    }
}

/**
 * One session. The mic is lent to it by her ears for as long as it runs; nothing here writes a file.
 * Only the fields the other threads read are volatile or synchronized.
 */
internal class Session(val app: Context, val ears: Ears, val lang: String) {
    val startedWall = System.currentTimeMillis()
    private val started = SystemClock.elapsedRealtime()
    val launched = CountDownLatch(1)
    @Volatile var launchOk = false
    @Volatile var paused = false
    @Volatile var ended = false
    @Volatile private var endedAt = 0L
    @Volatile var endWith: String? = null
    @Volatile private var lastVoice = started
    private val done = CountDownLatch(1)
    private val windows = ArrayBlockingQueue<ShortArray>(MAX_QUEUED)
    private val text = StringBuilder()
    private var seq = 0

    /** The first reason wins. The capture thread ends the session at its next turn. */
    @Synchronized fun end(why: String) {
        if (endWith == null) endWith = why
    }

    fun markEnded() {
        endedAt = SystemClock.elapsedRealtime()
        ended = true
        done.countDown()
    }

    fun awaitDone(seconds: Long) {
        done.await(seconds, TimeUnit.SECONDS)
    }

    fun seconds(): Long = ((if (ended) endedAt else SystemClock.elapsedRealtime()) - started) / 1000

    @Synchronized private fun add(said: String): Int {
        seq += 1
        text.append(said).append(' ')
        return seq
    }

    @Synchronized fun takeText(): String {
        val all = text.toString().trim()
        text.setLength(0)
        return all
    }

    @Synchronized fun chars(): Int = text.length

    @Synchronized fun snapshot(): JSONObject = JSONObject().put("text", text.toString().trim()).put("seq", seq)

    /** Capture thread: reads the mic, cuts windows, lets the writer have the ones that have speech. Always ends the same way. */
    fun capture(svc: MeetingRecorder) {
        val writer = Thread({ write() }, "capri-meeting-text")
        writer.start()
        val buf = ShortArray(MeetingCore.WINDOW)
        val chunk = ShortArray(CHUNK)
        var n = 0
        var rec: AudioRecord? = null
        var lastCheck = 0L
        try {
            if (!ears.awaitMic()) end("mic")
            while (endWith == null) {
                val now = SystemClock.elapsedRealtime()
                if (now - lastCheck >= 1000) {
                    lastCheck = now
                    watch()?.let { end(it) }
                }
                if (endWith != null) break
                if (paused) {
                    // a pause is a cut: what was heard so far is written down, then the mic is let go
                    if (n > 0) { push(buf, n); n = 0 }
                    rec?.let { closeRec(it) }
                    rec = null
                    lastVoice = now
                    Thread.sleep(200)
                    continue
                }
                val mic = rec ?: openRec()?.also { rec = it }
                if (mic == null) { end("mic"); break }
                val r = mic.read(chunk, 0, chunk.size)
                if (r < 0) { end("mic"); break }
                var i = 0
                while (i < r) {
                    val k = minOf(r - i, MeetingCore.WINDOW - n)
                    System.arraycopy(chunk, i, buf, n, k)
                    n += k
                    i += k
                    if (n == MeetingCore.WINDOW) {
                        val cut = MeetingCore.cutAt(buf, n)
                        push(buf, cut)
                        System.arraycopy(buf, cut, buf, 0, n - cut)
                        buf.fill(0, n - cut, n)
                        n -= cut
                    }
                }
            }
        } catch (e: Exception) {
            Diag.add("W", "meeting: capture ${e.javaClass.simpleName} ${e.message}")
            end("mic")
        } finally {
            if (n > 0) push(buf, n)
            buf.fill(0)
            rec?.let { closeRec(it) }
            ears.returnMic() // her «Oye Capri» comes back, whatever the way it ended
            windows.put(EMPTY)
            writer.join(WRITE_WAIT_MS)
            val reason = endWith ?: "mic"
            CapriService.current?.overlay?.emit("meeting:end", JSONObject().put("reason", reason).toString())
            markEnded()
            svc.stopForeground(Service.STOP_FOREGROUND_REMOVE)
            svc.stopSelf()
        }
    }

    /** Why the session must end now, or null. Looked at about once a second. */
    private fun watch(): String? {
        if (AppLock.isLocked(app)) return "locked"
        if (Ears.conversation || MicGuard.busy(app)) return "call"
        if (CapriService.current == null) return "mic" // her service is gone: nobody could stop it from her page
        val battery = CapriService.current?.batteryPercent ?: -1
        return MeetingCore.endReason(seconds(), (SystemClock.elapsedRealtime() - lastVoice) / 1000, battery)
    }

    /** Copies [len] samples out of [src] into a window of its own (only if someone spoke in it), then zeroes [src]'s part. */
    private fun push(src: ShortArray, len: Int) {
        val piece = src.copyOf(len)
        src.fill(0, 0, len)
        if (len < MeetingCore.MIN_PIECE) { piece.fill(0); return }
        val bytes = toBytes(piece)
        val voiced = CloudEar.hasSpeech(bytes)
        bytes.fill(0)
        if (!voiced) { piece.fill(0); return } // silence is not written down, and it counts toward the 15 minutes
        lastVoice = SystemClock.elapsedRealtime()
        if (!windows.offer(piece)) {
            piece.fill(0)
            Diag.add("W", "meeting: the text is behind, a piece was skipped")
        }
    }

    /** Writer thread: one window at a time, then zeroed. Ends at the empty window the capture thread sends last. */
    private fun write() {
        while (true) {
            val piece = windows.take()
            if (piece.isEmpty()) break
            try {
                val engine = EngineCache.neural(app)
                if (!engine.isReady()) {
                    end("mic")
                } else {
                    val said = engine.transcribe(piece, MeetingCore.RATE, lang) { false }.text.trim()
                    if (said.isNotEmpty()) {
                        val n = add(said)
                        val t = ((SystemClock.elapsedRealtime() - started) / 1000).toInt()
                        CapriService.current?.overlay?.emit("meeting:text",
                            JSONObject().put("seq", n).put("t", t).put("text", said).toString())
                    }
                }
            } catch (e: Exception) {
                Diag.add("W", "meeting: text ${e.javaClass.simpleName}")
            } finally {
                piece.fill(0)
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun openRec(): AudioRecord? {
        val min = AudioRecord.getMinBufferSize(MeetingCore.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val mic = AudioRecord(AudioRoutes.source(app, false), MeetingCore.RATE, AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT, maxOf(min, MeetingCore.RATE))
        if (mic.state != AudioRecord.STATE_INITIALIZED) { mic.release(); return null }
        AudioRoutes.preferHeadset(app, mic) // the microphone chosen in Ajustes, as her ears use it
        mic.startRecording()
        return mic
    }

    private fun closeRec(mic: AudioRecord) {
        runCatching { mic.stop() }
        runCatching { mic.release() }
        AudioRoutes.closeHeadsetLink(app)
    }

    private fun toBytes(pcm: ShortArray): ByteArray {
        val out = ByteArray(pcm.size * 2)
        ByteBuffer.wrap(out).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().put(pcm)
        return out
    }
}
