package io.github.emmanuelquintana.capri

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject

/**
 * Your notifications and your music, for her (assets/android/notes.js): what plays now (title,
 * artist, the app, playing or not) and each new notice (the app, its title, never its text). She
 * gets a card for each to jump on, as she sits on your windows on the desktop.
 *
 * Optional: Android only lets this run once you turn on "notification access" for Capri (the
 * app's screen has the step). Nothing is kept or sent anywhere; it only goes to her page.
 */
class CapriNotifications : NotificationListenerService() {
    private val main = Handler(Looper.getMainLooper())
    private var sessions: MediaSessionManager? = null
    private val controllers = mutableListOf<MediaController>()
    /** Guards [controllers]: the main thread writes it, worker threads read a copy (see [snapshot]). */
    private val lock = Any()
    private var lastMedia = ""

    private val changed = MediaSessionManager.OnActiveSessionsChangedListener { list -> watch(list ?: emptyList()) }

    private val callback = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) = publishMedia()
        override fun onMetadataChanged(metadata: MediaMetadata?) = publishMedia()
        override fun onSessionDestroyed() = publishMedia()
    }

    override fun onListenerConnected() {
        instance = this
        val manager = getSystemService(MediaSessionManager::class.java) ?: return
        sessions = manager
        val me = ComponentName(this, CapriNotifications::class.java)
        try {
            manager.addOnActiveSessionsChangedListener(changed, me, main)
            watch(manager.getActiveSessions(me))
        } catch (e: SecurityException) {
            Diag.add("W", "media sessions: ${e.message}")
        }
    }

    override fun onListenerDisconnected() {
        clearMissed()
        clearMailBox()
        CarMode.clearInbox()
        sessions?.removeOnActiveSessionsChangedListener(changed)
        synchronized(lock) {
            controllers.forEach { it.unregisterCallback(callback) }
            controllers.clear()
        }
        if (instance === this) instance = null
    }

    private fun watch(list: List<MediaController>) {
        synchronized(lock) {
            controllers.forEach { it.unregisterCallback(callback) }
            controllers.clear()
            list.forEach { it.registerCallback(callback, main); controllers.add(it) }
        }
        publishMedia()
    }

    /** The controller that plays now, else the first one there is (paused). */
    private fun current(): MediaController? =
        controllers.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: controllers.firstOrNull()

    private fun publishMedia() {
        val c = current()
        val meta = c?.metadata
        val json = JSONObject()
        if (c != null && meta != null) {
            val title = meta.getString(MediaMetadata.METADATA_KEY_TITLE) ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
            json.put("title", title ?: "")
                .put("artist", meta.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE) ?: "")
                .put("app", label(c.packageName))
                .put("pkg", c.packageName)
                .put("playing", c.playbackState?.state == PlaybackState.STATE_PLAYING)
        }
        val text = json.toString()
        if (text == lastMedia) return
        lastMedia = text
        CapriService.current?.overlay?.emit("media:update", text)
    }

    /** What the page has now (it asks when it starts). */
    fun media(): JSONObject = JSONObject(lastMedia.ifEmpty { "{}" })

    fun controlMusicService(action: String): Boolean {
        val c = current() ?: return false
        if (c.packageName !in setOf("com.aspiro.tidal", "deezer.android.app")) return false
        return control(action)
    }

    fun control(action: String): Boolean {
        val t = current()?.transportControls ?: return false
        when (action) {
            "play" -> t.play()
            "pause" -> t.pause()
            "toggle" -> if (current()?.playbackState?.state == PlaybackState.STATE_PLAYING) t.pause() else t.play()
            "next" -> t.skipToNext()
            "previous" -> t.skipToPrevious()
            "rewind" -> {
                val state = current()?.playbackState ?: return false
                if ((state.actions and PlaybackState.ACTION_SEEK_TO) == 0L) return false
                t.seekTo((state.position - 10_000).coerceAtLeast(0))
            }
            else -> return false
        }
        return true
    }

    /** The app that plays, in front. */
    fun openPlayer(): Boolean {
        val c = current() ?: return false
        c.sessionActivity?.let { runCatching { it.send() }.onSuccess { return true } }
        val intent = packageManager.getLaunchIntentForPackage(c.packageName) ?: return false
        startActivity(intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }

    // ---- Any music app's MediaSession, by package (used by MusicSession.kt). Safe to call from worker threads. ----

    /** A copy of the controllers at this moment, safe from any thread. */
    private fun snapshot(): List<MediaController> = synchronized(lock) { controllers.toList() }

    /** The session of [pkg]: the one that plays now, else the first one of that app; null when it has none. */
    fun controllerFor(pkg: String): MediaController? {
        val mine = snapshot().filter { it.packageName == pkg }
        return mine.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: mine.firstOrNull()
    }

    /** What [pkg] plays now as { id, title, artist, duration, position, playing, image, canSeek }; {} when no session. */
    fun stateFor(pkg: String): JSONObject {
        val c = controllerFor(pkg) ?: return JSONObject()
        val meta = c.metadata
        val state = c.playbackState
        val title = meta?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE) ?: ""
        val artist = meta?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE) ?: ""
        val mediaId = meta?.getString(MediaMetadata.METADATA_KEY_MEDIA_ID)
        // METADATA_KEY_DURATION is 0 when the app does not say
        val duration = meta?.getLong(MediaMetadata.METADATA_KEY_DURATION)?.coerceAtLeast(0L) ?: 0L
        val playing = state?.state == PlaybackState.STATE_PLAYING || state?.state == PlaybackState.STATE_BUFFERING
        val canSeek = state != null && (state.actions and PlaybackState.ACTION_SEEK_TO) != 0L
        return JSONObject()
            .put("id", mediaId?.takeIf { it.isNotBlank() } ?: "$title|$artist")
            .put("title", title)
            .put("artist", artist)
            .put("duration", duration)
            .put("position", positionNow(state, duration))
            .put("playing", playing)
            .put("image", "")
            .put("canSeek", canSeek)
    }

    /**
     * The position right now: the last reported one, moved on by the time since it was reported while playing
     * (at the playback speed), never past the duration when it is known, never below 0.
     */
    private fun positionNow(state: PlaybackState?, duration: Long): Long {
        if (state == null) return 0L
        var position = state.position
        if (state.state == PlaybackState.STATE_PLAYING && state.playbackSpeed > 0f && state.lastPositionUpdateTime > 0L) {
            val elapsed = android.os.SystemClock.elapsedRealtime() - state.lastPositionUpdateTime
            position += (elapsed * state.playbackSpeed).toLong()
        }
        if (duration > 0L) position = position.coerceAtMost(duration)
        return position.coerceAtLeast(0L)
    }

    /**
     * Sends [action] to [pkg]'s session: play, pause, toggle, next, previous, stop, seek (to [ms]) or rewind (10 s back).
     * Seek and rewind need the app to allow seeking. Returns false when it could not be sent.
     */
    fun controlFor(pkg: String, action: String, ms: Long): Boolean {
        val c = controllerFor(pkg) ?: return false
        val t = c.transportControls ?: return false
        val state = c.playbackState
        val canSeek = state != null && (state.actions and PlaybackState.ACTION_SEEK_TO) != 0L
        when (action) {
            "play" -> t.play()
            "pause" -> t.pause()
            "toggle" -> if (state?.state == PlaybackState.STATE_PLAYING) t.pause() else t.play()
            "next" -> t.skipToNext()
            "previous" -> t.skipToPrevious()
            "stop" -> t.stop()
            "seek" -> {
                if (!canSeek) return false
                t.seekTo(ms.coerceAtLeast(0L))
            }
            "rewind" -> {
                if (!canSeek) return false
                t.seekTo((positionNow(state, 0L) - 10_000L).coerceAtLeast(0L))
            }
            else -> return false
        }
        return true
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val n = sbn.notification
        if (sbn.packageName == packageName) return
        // (1.17, «Capri te avisa cuando te llaman») an incoming call is ringing: said once (it is ongoing, so it's checked first)
        if (CallAlert.isIncoming(n.category, n.extras.getInt(CallAlert.EXTRA_CALL_TYPE, -1), Build.VERSION.SDK_INT,
                n.fullScreenIntent != null, sbn.isOngoing, n.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER))) {
            onIncomingCall(sbn)
            return
        }
        if (sbn.isOngoing || n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        if (n.extras.containsKey(Notification.EXTRA_MEDIA_SESSION)) return // the music: its own card
        if (n.category in QUIET) return
        // only what would make a sound or pop up: no silent ones, no updates of the same notice
        val ranking = Ranking()
        if (currentRanking?.getRanking(sbn.key, ranking) == true && ranking.importance < android.app.NotificationManager.IMPORTANCE_DEFAULT) return
        if (n.flags and Notification.FLAG_ONLY_ALERT_ONCE != 0 && sbn.key in seen) return
        seen.add(sbn.key)
        if (seen.size > 200) seen.remove(seen.first())
        posted[sbn.key] = sbn
        if (posted.size > 100) posted.remove(posted.keys.first())
        keepForMissed(sbn)
        keepForParcels(sbn)
        if (mailAlert(sbn)) return
        // (1.18, «Modo coche») in the car a new message is kept, read aloud, and the mic stays open for the answer
        if (carMessage(sbn)) return
        // (1.18, «Personas importantes») with people chosen: a message from one of them is announced (even from an app that is not
        // selected, never in quiet), a message from anyone else is held for «qué me perdí» and said nothing
        when (importantDecision(sbn)) {
            ImportantRules.Decision.HOLD -> {
                ImportantPeople.held++
                keepForMissed(sbn, force = true)
                return
            }
            ImportantRules.Decision.ANNOUNCE -> if (!NoticePolicy(this).quiet) {
                announceImportant(sbn)
                return
            }
            ImportantRules.Decision.PASS -> {}
        }
        // Do not forward the title or trigger a spoken line for filtered notifications.
        // Retaining the notification above keeps an explicitly requested reply working.
        if (!NoticePolicy(this).permits(sbn.packageName)) return
        val title = n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: n.extras.getCharSequence(Notification.EXTRA_TITLE)
        val json = JSONObject()
            .put("key", sbn.key)
            .put("app", label(sbn.packageName))
            .put("pkg", sbn.packageName)
            .put("title", title?.toString()?.take(80) ?: "")
            .put("category", n.category ?: "")
        CapriService.current?.overlay?.emit("note:posted", json.toString())
        speak(sbn, label(sbn.packageName), title?.toString().orEmpty())
    }

    // ---- (1.17, «Capri, ¿qué me perdí?») what came in, for a summary you ask for. Only in memory, only if you turned it on ----

    private val missedLog = ArrayList<JSONObject>()

    /**
     * Keeps one notice for the summary: never a bank's, never one that hides its content, text cut short.
     * [force]: kept even when «¿qué me perdí?» is off (a held message of «Personas importantes»).
     */
    private fun keepForMissed(sbn: StatusBarNotification, force: Boolean = false) {
        if (!force && !NoticePolicy(this).missed) return
        if (GameWatch.looksLikeBank(this, sbn.packageName)) return
        val n = sbn.notification
        val hidden = n.visibility == Notification.VISIBILITY_SECRET
        val title = (n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: n.extras.getCharSequence(Notification.EXTRA_TITLE))?.toString().orEmpty()
        val text = if (hidden) "" else n.extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.replace(Regex("\\s+"), " ")?.take(200).orEmpty()
        val item = JSONObject()
            .put("key", sbn.key)
            .put("app", label(sbn.packageName))
            .put("pkg", sbn.packageName)
            .put("title", if (hidden) "" else title.take(80))
            .put("text", text)
            .put("category", n.category ?: "")
            .put("at", System.currentTimeMillis())
        synchronized(missedLog) {
            missedLog.removeAll { it.optString("key") == sbn.key }
            missedLog.add(item)
            while (missedLog.size > 80) missedLog.removeAt(0)
        }
    }

    /** What was kept after [since] (ms since 1970), oldest first. */
    fun missed(since: Long): org.json.JSONArray {
        val out = org.json.JSONArray()
        synchronized(missedLog) { missedLog.filter { it.optLong("at") >= since }.forEach { out.put(it) } }
        return out
    }

    fun clearMissed() = synchronized(missedLog) { missedLog.clear() }

    // ---- (1.18, «Seguir mis paquetes») the shipping notices, so she can say what arrives today. Nothing is kept here: the page decides and keeps a status list ----

    /** Hands one notice that may be about a parcel to the page (parcels.js). Never a bank's, never one that hides its content. */
    private fun keepForParcels(sbn: StatusBarNotification) {
        if (!NoticePolicy(this).parcels) return
        if (sbn.packageName == packageName) return
        if (GameWatch.looksLikeBank(this, sbn.packageName)) return
        val n = sbn.notification
        if (n.visibility == Notification.VISIBILITY_SECRET) return
        val title = (n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: n.extras.getCharSequence(Notification.EXTRA_TITLE))?.toString().orEmpty().take(80)
        val text = n.extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.replace(Regex("\\s+"), " ")?.take(200).orEmpty()
        if (!ParcelApps.mayBeParcel(sbn.packageName, "$title $text")) return
        val json = JSONObject()
            .put("app", label(sbn.packageName))
            .put("pkg", sbn.packageName)
            .put("title", title)
            .put("text", text)
            .put("category", n.category ?: "")
            .put("at", System.currentTimeMillis())
        CapriService.current?.overlay?.emit("parcel:notice", json.toString())
    }

    // ---- (1.17, «Responder correos») the last mail notices, so she can draft a reply you ask for. Only in memory, 5 at most, gone after 6 hours ----

    private val mailLog = ArrayList<JSONObject>()

    /** Keeps one mail notice for a reply: never a bank's, and no text when the phone hides it on the lock screen. */
    private fun keepForMailReply(sbn: StatusBarNotification, sender: String, subject: String) {
        val policy = NoticePolicy(this)
        if (!policy.mail || !policy.mailReply) return
        if (GameWatch.looksLikeBank(this, sbn.packageName) || MailImportance.looksBanky(sender, subject)) return
        val n = sbn.notification
        val hidden = n.visibility == Notification.VISIBILITY_SECRET
        val preview = (n.extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: n.extras.getCharSequence(Notification.EXTRA_TEXT))
            ?.toString()?.replace(Regex("\\s+"), " ")?.take(300).orEmpty()
        val item = JSONObject()
            .put("key", sbn.key)
            .put("app", label(sbn.packageName))
            .put("pkg", sbn.packageName)
            .put("sender", sender)
            .put("subject", subject)
            .put("text", if (hidden) "" else preview)
            .put("at", System.currentTimeMillis())
        synchronized(mailLog) {
            mailLog.removeAll { it.optString("key") == sbn.key }
            mailLog.add(item)
            while (mailLog.size > MAIL_MAX) mailLog.removeAt(0)
        }
    }

    /** The mail notices kept for a reply (oldest first), those from the last 6 hours only; [] when the setting is off. */
    fun mailBox(): org.json.JSONArray {
        val out = org.json.JSONArray()
        val policy = NoticePolicy(this)
        val since = System.currentTimeMillis() - MAIL_TTL
        synchronized(mailLog) {
            if (!policy.mail || !policy.mailReply) mailLog.clear()
            mailLog.removeAll { it.optLong("at") < since }
            mailLog.forEach { out.put(it) }
        }
        return out
    }

    fun clearMailBox() = synchronized(mailLog) { mailLog.clear() }

    /**
     * (1.18, «Modo coche») with car mode on (CarMode.active): a message (a messaging app's, never a bank's) is kept for «léeme los
     * mensajes», said aloud by her page («car:message»), and the mic stays open ~30 s for the answer. Nothing is said by the
     * generic reader after it. Returns true when it took the notice.
     */
    private fun carMessage(sbn: StatusBarNotification): Boolean {
        if (!CarModeRules.readsMessages(CarMode.active, CarMode.anywhere(this))) return false
        val n = sbn.notification
        val hasReply = n.actions?.any { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true } == true
        val isMessage = CarModeRules.isMessage(
            n.category, hasReply, GameWatch.looksLikeBank(this, sbn.packageName), sbn.isOngoing,
            n.flags and Notification.FLAG_GROUP_SUMMARY != 0, n.extras.containsKey(Notification.EXTRA_MEDIA_SESSION),
            sbn.packageName, packageName,
        )
        if (!isMessage) return false
        val hidden = n.visibility == Notification.VISIBILITY_SECRET
        val who = (n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: n.extras.getCharSequence(Notification.EXTRA_TITLE))
            ?.toString()?.replace(Regex("\\s+"), " ")?.trim()?.take(60).orEmpty()
        val text = if (hidden || !CarMode.full(this)) ""
        else n.extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.replace(Regex("\\s+"), " ")?.trim()?.take(300).orEmpty()
        val item = JSONObject()
            .put("key", sbn.key)
            .put("who", who)
            .put("app", label(sbn.packageName))
            .put("pkg", sbn.packageName)
            .put("text", text)
            .put("canReply", hasReply)
            .put("at", System.currentTimeMillis())
        CarMode.keep(item)
        // not said when she is quiet (Do not disturb of Capri, or this app is not one she announces): kept only
        if (!NoticePolicy(this).permits(sbn.packageName)) return true
        CapriService.current?.overlay?.emit("car:message", item.toString())
        CarMode.listenFor(this, 30_000L)
        return true
    }

    /**
     * (1.18, «Personas importantes») what to do with a notice, by the chosen people: only a message (never an email, a bank's,
     * a call or media) from someone of the list is announced; the rest of the messages are held. Nothing without a chosen person.
     */
    private fun importantDecision(sbn: StatusBarNotification): ImportantRules.Decision {
        if (!ImportantPeople.active(this)) return ImportantRules.Decision.PASS
        val n = sbn.notification
        val hasReply = n.actions?.any { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true } == true
        val isMessage = n.category != "email" && CarModeRules.isMessage(
            n.category, hasReply, GameWatch.looksLikeBank(this, sbn.packageName), sbn.isOngoing,
            n.flags and Notification.FLAG_GROUP_SUMMARY != 0, n.extras.containsKey(Notification.EXTRA_MEDIA_SESSION),
            sbn.packageName, packageName,
        )
        return ImportantRules.decide(true, isMessage, importantWho(sbn), ImportantPeople.names(this))
    }

    /** The names a message may be sent by: the conversation's (or the title), and each sender of a chat's messages. Never logged. */
    private fun importantWho(sbn: StatusBarNotification): List<String> {
        val n = sbn.notification
        val out = mutableListOf<String>()
        (n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: n.extras.getCharSequence(Notification.EXTRA_TITLE))
            ?.toString()?.replace(Regex("\\s+"), " ")?.trim()?.take(60)?.takeIf { it.isNotEmpty() }?.let { out.add(it) }
        runCatching {
            n.extras.getParcelableArray(Notification.EXTRA_MESSAGES)?.forEach { m ->
                (m as? android.os.Bundle)?.getCharSequence("sender")?.toString()?.trim()?.take(60)?.takeIf { it.isNotEmpty() }?.let { out.add(it) }
            }
        }
        return out
    }

    /** A message from a chosen person: the card (marked «vip»), and the line («{who} te escribió por {app}.», or the text when you chose «completo»). */
    private fun announceImportant(sbn: StatusBarNotification) {
        val n = sbn.notification
        val app = label(sbn.packageName)
        val title = (n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: n.extras.getCharSequence(Notification.EXTRA_TITLE))
            ?.toString().orEmpty()
        val json = JSONObject()
            .put("key", sbn.key)
            .put("app", app)
            .put("pkg", sbn.packageName)
            .put("title", title.take(80))
            .put("category", n.category ?: "")
            .put("vip", true)
        CapriService.current?.overlay?.emit("note:posted", json.toString())
        if (NoticePolicy(this).read == "full") speak(sbn, app, title) else speakVip(title, app)
    }

    /** The short line for a chosen person's message (read «off» or «who»: who wrote, never the text). Same 6 s spacing as speak(). */
    private fun speakVip(who: String, app: String) {
        val now = android.os.SystemClock.elapsedRealtime()
        if (now - spokeAt < 6000) return
        spokeAt = now
        val line = if (who.isBlank()) getString(R.string.notice_read_app, app) else getString(R.string.notice_vip, who, app)
        CapriService.current?.ears?.say(line, Lang.current(this), JSONObject().put("id", "vip-$now").put("kind", "answer"))
    }

    private var spokeAt = 0L
    private var mailAt = 0L

    /**
     * (1.17, Emma: "que Capri avise de los correos importantes") With "Avisos de correo" on (off by default): a notice from
     * a mail app (Gmail…) whose sender or subject sounds important is announced, not more than one every 20 s, never in
     * Do not disturb. Reads only the notice (no Google permission, no mailbox access, nothing sent); never sends or answers mail.
     * Returns true when it took the notice.
     */
    private fun mailAlert(sbn: StatusBarNotification): Boolean {
        val policy = NoticePolicy(this)
        if (!policy.mail || sbn.packageName !in MailImportance.MAIL_APPS) return false
        val n = sbn.notification
        val sender = (n.extras.getCharSequence(Notification.EXTRA_TITLE) ?: "").toString().take(80)
        val subject = (n.extras.getCharSequence(Notification.EXTRA_TEXT) ?: "").toString().replace(Regex("\\s+"), " ").take(120)
        // (1.17, «Responder correos») kept before the importance check, so any mail that came in can be answered
        keepForMailReply(sbn, sender, subject)
        if (policy.quiet || !MailImportance.isImportant(sender, subject)) return false
        val now = android.os.SystemClock.elapsedRealtime()
        if (now - mailAt < 20_000) return true
        mailAt = now
        val line = if (n.visibility == Notification.VISIBILITY_SECRET || subject.isBlank())
            getString(R.string.mail_alert_who, sender.ifBlank { label(sbn.packageName) })
        else getString(R.string.mail_alert_full, sender.ifBlank { label(sbn.packageName) }, subject)
        CapriService.current?.ears?.say(line, Lang.current(this), JSONObject().put("id", "mail-$now").put("kind", "answer"))
        return true
    }

    /**
     * (1.13.0, Emma: "que Capri lea tus notificaciones") with "Leer en voz alta" on (Ajustes): she says who it is from
     * (and, only if you chose "completo", the message), not more often than every 6 s, never a hidden-on-lock-screen one.
     */
    private fun speak(sbn: StatusBarNotification, app: String, title: String) {
        val mode = NoticePolicy(this).read
        if (mode == "off") return
        val now = android.os.SystemClock.elapsedRealtime()
        if (now - spokeAt < 6000) return
        val n = sbn.notification
        val text = if (mode == "full" && n.visibility != Notification.VISIBILITY_SECRET)
            n.extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.replace(Regex("\\s+"), " ")?.take(160).orEmpty() else ""
        val line = when {
            title.isNotBlank() && text.isNotBlank() -> getString(R.string.notice_read_full, app, title, text)
            title.isNotBlank() -> getString(R.string.notice_read_who, app, title)
            else -> getString(R.string.notice_read_app, app)
        }
        spokeAt = now
        CapriService.current?.ears?.say(line, Lang.current(this), JSONObject().put("id", "note-$now").put("kind", "answer"))
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        posted.remove(sbn.key)
        CapriService.current?.overlay?.emit("note:removed", JSONObject().put("key", sbn.key).toString())
        // (1.17) the call is over (answered, missed or declined): she stops counting it as ringing
        if (calls.remove(sbn.key) != null) CapriService.current?.overlay?.emit("call:ended", JSONObject().put("key", sbn.key).toString())
    }

    // ---- (1.17, «Capri te avisa cuando te llaman») an incoming call: one line from her call pack (or the phone's voice when
    // the pack has none), the name said after it when you want. Once per call, at most twice (the second, 12 s later, short).
    // Nothing is asked beyond the notification access; never in Do not disturb, asleep, hidden, or in focus. ----

    /** Calls alerted, by their notice's key: how many times she said it (2 at most). 20 at most, oldest out first. */
    private val calls = LinkedHashMap<String, Int>()

    private fun onIncomingCall(sbn: StatusBarNotification) {
        val key = sbn.key
        if (calls.containsKey(key)) return
        calls[key] = 0
        if (calls.size > 20) calls.remove(calls.keys.first())
        val n = sbn.notification
        val title = n.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val secret = n.visibility == Notification.VISIBILITY_SECRET
        val who = CallAlert.callWho(title, secret)
        // her page knows the call is ringing (call-alert-core.js, voicelines.js) whatever the settings say
        CapriService.current?.overlay?.emit("call:incoming", JSONObject().put("key", key).put("name", who).toString())
        val policy = NoticePolicy(this)
        if (policy.callPc) sendCallToPc(who)
        if (!policy.call || callQuiet()) return
        sayCall(key, title, secret, withName = policy.callName)
        main.postDelayed({ repeatCall(key) }, 12_000L)
    }

    /** No alert now: Do not disturb, asleep, in focus, or she is hidden (or not running). */
    private fun callQuiet(): Boolean {
        val nm = getSystemService(android.app.NotificationManager::class.java)
        // (1.18) in car mode the calls ignore Do not disturb (Android's «driving» one would mute them)
        val dnd = nm != null && nm.currentInterruptionFilter != android.app.NotificationManager.INTERRUPTION_FILTER_ALL && !CarMode.active
        val c = CapriService.current
        return dnd || Sleep.on(this) || Agenda.focusing(this) || c == null || c.ears == null || !c.onScreen
    }

    /** Her recorded call lines that are on this phone's pack for [lang] (text → clip), in order. */
    private fun packLines(lang: String): List<Pair<String, Long>> {
        val lines = CallAlert.PACK[lang] ?: return emptyList()
        return lines.mapNotNull { t ->
            runCatching { CapriVoice.clipFor(this, lang, "", t) }.getOrNull()?.let { t to it.second.durationMs.toLong() }
        }
    }

    private var lastCallLine = ""

    private fun sayCall(key: String, title: String, secret: Boolean, withName: Boolean) {
        val ears = CapriService.current?.ears ?: return
        val lang = Lang.current(this)
        val playable = packLines(lang)
        val said = calls[key] ?: 0
        calls[key] = said + 1
        val who = CallAlert.callWho(title, secret)
        if (playable.isNotEmpty()) {
            // her recorded line (kind "event": Ears plays it by its words, or says nothing); the name after it, once it ends
            val line = CallAlert.pickCallLine(playable.map { it.first }, lastCallLine)
            lastCallLine = line
            val ms = playable.firstOrNull { it.first == line }?.second ?: 2_000L
            ears.say(line, lang, JSONObject().put("id", "call-$said-${key.hashCode()}").put("kind", "event"))
            if (withName && said == 0) {
                val name = CallAlert.nameSpeech(title, secret) { CapriVoice.nameClip(this, lang, it) != null }
                if (name != null && name.recorded) {
                    // (1.17.x) her recorded clip of the name, only the name, right after her line (a short breath after its end);
                    // the clip's own id goes along so the phrase is found by it (the name is never logged)
                    val clip = CapriVoice.nameClip(this, lang, name.word)
                    if (clip != null) main.postDelayed({ ears.say(name.word, lang, JSONObject().put("id", "call-name-${key.hashCode()}").put("kind", "event").put("clip", clip.id)) }, ms + 120L)
                } else if (who.isNotEmpty()) {
                    // no clip for this name: the phone's voice says «Es …» with the whole name, as before
                    main.postDelayed({ ears.say(getString(R.string.call_who, who), lang, JSONObject().put("id", "call-name-${key.hashCode()}").put("kind", "answer")) }, ms + 400L)
                }
            }
            return
        }
        // no pack for this language (or it isn't on the phone): her short line in the phone's voice, the name in the same breath
        val fallback = listOf(R.string.call_incoming_1, R.string.call_incoming_2, R.string.call_incoming_3, R.string.call_incoming_4).map { getString(it) }
        val line = CallAlert.pickCallLine(fallback, lastCallLine)
        lastCallLine = line
        val text = if (withName && who.isNotEmpty() && said == 0) "$line ${getString(R.string.call_who, who)}" else line
        ears.say(text, lang, JSONObject().put("id", "call-$said-${key.hashCode()}").put("kind", "answer"))
    }

    /** The second time, 12 s later, if the call still rings: the short line only, never twice more. */
    private fun repeatCall(key: String) {
        val said = calls[key] ?: return
        if (!CallAlert.shouldRepeat(said, isRinging(key)) || callQuiet()) return
        sayCall(key, "", secret = true, withName = false)
    }

    private fun isRinging(key: String): Boolean = runCatching { activeNotifications?.any { it.key == key } == true }.getOrDefault(false)

    /**
     * (1.17, «Avisar también en la PC», off unless you choose) the call goes to your PC over the link you already made.
     * Protocol: kind "call", the name as the name (blank when hidden), the data the name too, or "-" when it's blank.
     * Nothing comes back from the PC for it; the phone ignores a "call" it receives (Link.kt).
     */
    private fun sendCallToPc(who: String) {
        if (!Link.paired(this)) return
        val app = applicationContext
        Thread { runCatching { Link.send(app, "call", who, who.ifEmpty { "-" }.toByteArray()) } }.start()
    }

    /**
     * (1.12.0, community: "que pueda mandar un mensaje por WhatsApp sin entrar a la app, si tú se lo dices") "Capri,
     * contesta a Ana que ya voy": the reply box of that chat's notification (WhatsApp, Telegram, Messenger… any app
     * that has one), filled and sent, as if you'd answered from the shade. Only to a chat whose message is still
     * in your notifications. [who] blank: the newest one. Returns who it went to, or null.
     */
    fun reply(who: String, text: String): String? {
        if (text.isBlank()) return null
        val plain = { t: CharSequence? -> java.text.Normalizer.normalize(t?.toString().orEmpty().lowercase(), java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "") }
        val want = plain(who).trim()
        for (sbn in posted.values.reversed()) {
            val n = sbn.notification
            val title = n.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) ?: n.extras.getCharSequence(Notification.EXTRA_TITLE)
            if (want.isNotEmpty() && !plain(title).contains(want)) continue
            val action = n.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true } ?: continue
            val inputs = action.remoteInputs ?: continue
            return runCatching {
                val intent = android.content.Intent()
                val results = android.os.Bundle()
                for (input in inputs) results.putCharSequence(input.resultKey, text)
                android.app.RemoteInput.addResultsToIntent(inputs, intent, results)
                action.actionIntent.send(this, 0, intent)
                Diag.add("I", "reply: sent to ${label(sbn.packageName)}")
                title?.toString() ?: label(sbn.packageName)
            }.onFailure { Diag.add("W", "reply: ${it.message}") }.getOrNull()
        }
        return null
    }

    /** Recently observed apps, including notification senders without a launcher activity. */
    fun noticeApps(): List<Pair<String, String>> = posted.values.map { it.packageName }.distinct().map { it to label(it) }

    /** A notice tapped on her card: what tapping it in the shade would do. */
    fun open(key: String): Boolean {
        val sbn = posted[key] ?: return false
        val intent = sbn.notification.contentIntent ?: return false
        runCatching { intent.send() }.onFailure { return false }
        if (sbn.notification.flags and Notification.FLAG_AUTO_CANCEL != 0) runCatching { cancelNotification(key) }
        return true
    }

    private val seen = LinkedHashSet<String>()
    private val posted = LinkedHashMap<String, StatusBarNotification>()

    private fun label(pkg: String): String = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
    } catch (_: Exception) {
        pkg
    }

    companion object {
        @Volatile
        var instance: CapriNotifications? = null
            private set

        private val QUIET = setOf(
            Notification.CATEGORY_SERVICE, Notification.CATEGORY_PROGRESS, Notification.CATEGORY_SYSTEM,
            Notification.CATEGORY_STATUS, Notification.CATEGORY_TRANSPORT,
        )

        /** (1.17, «Responder correos») how many mail notices are kept, and for how long (6 hours). */
        private const val MAIL_MAX = 5
        private const val MAIL_TTL = 6L * 60 * 60 * 1000

        /** Has Capri been given notification access (Settings › Notification access)? */
        fun allowed(context: Context): Boolean {
            val flat = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
            val me = ComponentName(context, CapriNotifications::class.java)
            return flat.split(':').any { ComponentName.unflattenFromString(it) == me }
        }
    }
}
