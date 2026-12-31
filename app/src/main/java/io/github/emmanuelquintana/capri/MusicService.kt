package io.github.emmanuelquintana.capri

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.MediaPlayer
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import org.json.JSONObject

/** One player for the panel, voice commands and Android's media controls. */
class MusicService : Service() {
    private var player: MediaPlayer? = null
    private var track: MusicLibrary.Track? = null
    private var queue: List<String>? = null
    private var repeatMode = "none"
    private var prepared = false
    private var resumeOnFocus = false
    private var playing = false
    private var error = ""
    private lateinit var session: MediaSession
    private val audio by lazy { getSystemService(AudioManager::class.java)!! }
    private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
    private val focus by lazy {
        Compat.Focus(audio, AudioManager.AUDIOFOCUS_GAIN, attributes, null, AudioManager.OnAudioFocusChangeListener { change ->
            when (change) {
                AudioManager.AUDIOFOCUS_GAIN -> if (resumeOnFocus) { resumeOnFocus = false; resume() }
                AudioManager.AUDIOFOCUS_LOSS_TRANSIENT, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                    resumeOnFocus = playing
                    pause(keepFocus = true)
                }
                AudioManager.AUDIOFOCUS_LOSS -> pause()
            }
        })
    }
    private val noisy = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) pause()
        }
    }
    private val ticker = android.os.Handler(android.os.Looper.getMainLooper())
    private val progress = object : Runnable {
        override fun run() {
            snapshot()
            if (playing) ticker.postDelayed(this, 1000)
        }
    }

    override fun onCreate() {
        super.onCreate()
        live = this
        val manager = getSystemService(NotificationManager::class.java)!!
        Compat.channel(manager, CHANNEL, getString(R.string.tab_music), NotificationManager.IMPORTANCE_LOW)
        session = MediaSession(this, "Capri").apply {
            setSessionActivity(open())
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() = resume()
                override fun onPause() = pause()
                override fun onSkipToNext() = skip(1)
                override fun onSkipToPrevious() = skip(-1)
                override fun onSeekTo(pos: Long) = seek(pos)
                override fun onStop() = stopSelf()
            })
            isActive = true
        }
        val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, RECEIVER_NOT_EXPORTED)
        else @Suppress("DEPRECATION") registerReceiver(noisy, filter)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // (1.18.1) a refused foreground start (Android 12+ from the background, 14+ types) must not crash the app
        try {
            startForeground(NOTIFICATION, notification())
        } catch (e: Exception) {
            Diag.add("W", "music: foreground refused ${e.javaClass.simpleName}")
            stopSelf()
            return START_NOT_STICKY
        }
        when (intent?.action) {
            "play" -> intent.getStringExtra("id")?.let { id ->
                val ids = intent.getStringArrayListExtra("queue")
                queue = ids?.takeIf { id in it }?.distinct()
                repeatMode = intent.getStringExtra("repeat")?.takeIf { it in setOf("none", "one", "all") } ?: repeatMode
                MusicLibrary.tracks(this).firstOrNull { it.id == id }?.let { load(it) } ?: stopSelf()
            } ?: resume()
            // (1.14) shuffle or repeat changed while a song plays: the next ones change, this one keeps playing
            "queue" -> {
                val ids = intent.getStringArrayListExtra("queue")
                if (ids != null && track?.id in ids) queue = ids.distinct()
                repeatMode = intent.getStringExtra("repeat")?.takeIf { it in setOf("none", "one", "all") } ?: repeatMode
            }
            "pause" -> pause()
            "toggle" -> if (playing) pause() else resume()
            "next" -> skip(1)
            "previous" -> skip(-1)
            "rewind" -> seek((snapshot.optLong("position") - 10_000).coerceAtLeast(0))
            "seek" -> seek(intent.getLongExtra("ms", 0))
            "stop" -> stopSelf()
            else -> if (track == null) stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun load(next: MusicLibrary.Track) {
        player?.release()
        playing = false
        prepared = false
        error = ""
        track = next
        resumeOnFocus = false
        val p = MediaPlayer()
        player = p
        runCatching {
            p.setAudioAttributes(attributes)
            p.setDataSource(this, Uri.parse(next.uri))
            p.setOnPreparedListener { ready ->
                if (player === ready) {
                    prepared = true
                    resume()
                }
            }
            p.setOnCompletionListener { if (player === it) skip(1, stopAtEnd = true) }
            p.setOnErrorListener { failed, _, _ ->
                if (player === failed) fail()
                true
            }
            p.prepareAsync()
            update()
        }.onFailure { fail() }
    }

    private fun fail() {
        prepared = false
        playing = false
        error = "audio"
        player?.release()
        player = null
        focus.abandon()
        update()
    }

    private fun resume() {
        val p = player
        if (p == null) {
            track?.let { load(it) } ?: stopSelf()
            return
        }
        if (!prepared || playing) return
        if (focus.request() != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            error = "focus"
            return update()
        }
        runCatching { p.start(); playing = true; error = ""; update() }.onFailure { fail() }
    }

    private fun pause(keepFocus: Boolean = false) {
        if (playing && prepared) runCatching { player?.pause() }
        playing = false
        if (!keepFocus) {
            resumeOnFocus = false
            focus.abandon()
        }
        update()
    }

    private fun skip(step: Int, stopAtEnd: Boolean = false) {
        if (step < 0 && snapshot.optLong("position") > 3000) return seek(0)
        if (stopAtEnd && repeatMode == "one") {
            track?.let { load(it) }
            return
        }
        val next = MusicQueue.next(MusicLibrary.tracks(this), queue, track?.id, step)
        if (next == null && stopAtEnd && repeatMode == "all") {
            queue?.firstOrNull()?.let { id -> MusicLibrary.tracks(this).firstOrNull { it.id == id }?.let(::load) }
            return
        }
        if (next == null && stopAtEnd) return pause()
        if (next != null) load(next) else if (step < 0) seek(0)
    }

    private fun seek(ms: Long) {
        if (!prepared) return
        val p = player ?: return
        runCatching { Compat.seekTo(p, ms.coerceIn(0, p.duration.toLong())) }
        snapshot()
    }

    private fun snapshot() {
        val p = player
        snapshot = JSONObject().put("app", "Capri")
            .put("id", track?.id.orEmpty()).put("title", track?.title.orEmpty())
            .put("playing", playing).put("error", error).put("loading", track != null && !prepared && error.isEmpty())
            .put("position", if (prepared) runCatching { p?.currentPosition }.getOrNull() ?: 0 else 0)
            .put("duration", if (prepared) runCatching { p?.duration }.getOrNull() ?: 0 else 0)
    }

    private fun update() {
        snapshot()
        ticker.removeCallbacks(progress)
        if (playing) ticker.postDelayed(progress, 1000)
        val state = if (playing) PlaybackState.STATE_PLAYING else if (!prepared && error.isEmpty()) PlaybackState.STATE_BUFFERING else PlaybackState.STATE_PAUSED
        session.setPlaybackState(PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or
                PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO or PlaybackState.ACTION_STOP)
            .setState(state, snapshot.optLong("position"), if (playing) 1f else 0f, SystemClock.elapsedRealtime()).build())
        session.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, track?.title.orEmpty())
            .putLong(MediaMetadata.METADATA_KEY_DURATION, snapshot.optLong("duration")).build())
        getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION, notification())
        CapriService.current?.overlay?.emit("media:update", snapshot.toString())
    }

    private fun open() = PendingIntent.getActivity(this, 47, Intent(this, MainActivity::class.java)
        .putExtra(MainActivity.EXTRA_TAB, MainActivity.TAB_MUSIC), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    private fun action(name: String, title: Int, code: Int) =
        Notification.Action.Builder(null, getString(title), PendingIntent.getService(this, code,
            Intent(this, MusicService::class.java).setAction(name), PendingIntent.FLAG_IMMUTABLE)).build()

    private fun notification() = Compat.builder(this, CHANNEL, NotificationManager.IMPORTANCE_LOW)
        .setContentTitle(track?.title ?: getString(R.string.tab_music))
        .setSmallIcon(R.drawable.ic_notify).setContentIntent(open()).setOnlyAlertOnce(true)
        .setOngoing(playing).setVisibility(Notification.VISIBILITY_PUBLIC)
        .addAction(action("previous", R.string.music_previous, 48))
        .addAction(action("toggle", if (playing) R.string.music_pause else R.string.music_resume, 49))
        .addAction(action("next", R.string.music_next, 50))
        .addAction(action("stop", R.string.music_stop, 51))
        .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
        .build()

    override fun onDestroy() {
        ticker.removeCallbacksAndMessages(null)
        unregisterReceiver(noisy)
        player?.release()
        focus.abandon()
        session.release()
        snapshot = JSONObject()
        if (live === this) live = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        CapriService.current?.overlay?.emit("media:update", "{}")
        super.onDestroy()
    }

    companion object {
        private const val CHANNEL = "capri_music"
        private const val NOTIFICATION = 47
        @Volatile private var live: MusicService? = null
        @Volatile private var snapshot = JSONObject()

        fun now() = snapshot

        fun send(c: Context, action: String, id: String? = null, ms: Long = 0, queue: List<String>? = null, repeat: String? = null): Boolean {
            if (action !in setOf("play", "queue", "pause", "toggle", "next", "previous", "rewind", "seek", "stop")) return false
            if (id == null && live == null) return false
            return runCatching {
                val intent = Intent(c, MusicService::class.java).setAction(action).putExtra("id", id).putExtra("ms", ms)
                if (queue != null) intent.putStringArrayListExtra("queue", ArrayList(queue))
                if (repeat != null) intent.putExtra("repeat", repeat)
                Compat.startForeground(c, intent)
            }.isSuccess
        }
    }
}
