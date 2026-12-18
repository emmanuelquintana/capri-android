package io.github.emmanuelquintana.capri

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.provider.MediaStore.Audio.Media
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import java.util.UUID

object MusicLibrary {
    data class Track(val id: String, val title: String, val uri: String, val video: Boolean = false) {
        fun json() = JSONObject().put("id", id).put("title", title).put("video", video)
    }

    private const val LIMIT = 2000
    private fun prefs(c: Context) = c.getSharedPreferences("music", Context.MODE_PRIVATE)

    fun tracks(c: Context): List<Track> {
        val items = runCatching { JSONArray(prefs(c).getString("library", "[]")) }.getOrDefault(JSONArray())
        return (0 until items.length()).mapNotNull { index ->
            val item = items.optJSONObject(index) ?: return@mapNotNull null
            Track(item.optString("id"), item.optString("title"), item.optString("uri"), item.optBoolean("video", false))
                .takeIf { it.id.isNotEmpty() && it.uri.isNotEmpty() }
        }
    }

    private fun save(c: Context, tracks: List<Track>) {
        val items = JSONArray()
        tracks.forEach { items.put(it.json().put("uri", it.uri)) }
        prefs(c).edit().putString("library", items.toString()).apply()
    }

    @Synchronized
    fun add(c: Context, uris: List<Uri>): Int {
        val tracks = tracks(c).toMutableList()
        val before = tracks.size
        val resolver = c.contentResolver
        val seen = tracks.map { it.uri }.toMutableSet()
        for (uri in uris.take((LIMIT - before).coerceAtLeast(0))) {
            if (uri.scheme != "content" || !seen.add(uri.toString())) continue
            runCatching {
                val name = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
                    if (it.moveToFirst()) it.getString(0) else null
                } ?: return@runCatching
                val mime = resolver.getType(uri).orEmpty()
                val video = mime.startsWith("video/") || name.matches(Regex("(?i).+\\.(mp4|webm|mkv|avi|3gp|mov|m4v)"))
                if (!mime.startsWith("audio/") && !video && !name.matches(Regex("(?i).+\\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|wma|amr|mka|weba)"))) return@runCatching
                resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
                tracks += Track(UUID.randomUUID().toString(), name.substringBeforeLast('.').take(180), uri.toString(), video)
            }
        }
        save(c, tracks)
        if (tracks.size > before) setSource(c, "local")
        return tracks.size - before
    }

    /** Import an entire user-selected folder through SAF without requesting broad storage access. */
    @Synchronized
    fun addTree(c: Context, tree: Uri): Int {
        if (tree.scheme != "content") return 0
        val resolver = c.contentResolver
        runCatching { resolver.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
        val found = ArrayList<Uri>()
        fun walk(parent: Uri) {
            if (found.size >= LIMIT) return
            val id = runCatching { DocumentsContract.getDocumentId(parent) }.getOrNull() ?: return
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, id)
            resolver.query(children, arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_MIME_TYPE), null, null, null)?.use { cursor ->
                val idCol = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
                val mimeCol = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE)
                while (cursor.moveToNext() && found.size < LIMIT) {
                    val childId = cursor.getString(idCol)
                    val mime = cursor.getString(mimeCol).orEmpty()
                    val child = DocumentsContract.buildDocumentUriUsingTree(tree, childId)
                    if (mime == DocumentsContract.Document.MIME_TYPE_DIR) walk(child)
                    else if (mime.startsWith("audio/") || mime.startsWith("video/") || mime == "application/octet-stream") found += child
                }
            }
        }
        walk(tree)
        return add(c, found)
    }

    /** User-authorized import; MediaStore URIs remain valid while the audio permission is granted. */
    @Synchronized
    fun importDownloads(c: Context): Int {
        val existing = tracks(c).toMutableList()
        val seen = existing.map { it.uri }.toMutableSet()
        val before = existing.size
        val projection = arrayOf(Media._ID, Media.TITLE, Media.ARTIST, Media.DISPLAY_NAME)
        c.contentResolver.query(Media.EXTERNAL_CONTENT_URI, projection, "${Media.IS_MUSIC} != 0", null,
            "${Media.DATE_ADDED} DESC")?.use { cursor ->
            while (existing.size < LIMIT && cursor.moveToNext()) {
                val uri = android.content.ContentUris.withAppendedId(Media.EXTERNAL_CONTENT_URI, cursor.getLong(0)).toString()
                if (!seen.add(uri)) continue
                val title = cursor.getString(1)?.trim().orEmpty().ifEmpty { cursor.getString(3)?.substringBeforeLast('.') ?: "" }
                if (title.isBlank()) continue
                val artist = cursor.getString(2)?.trim().orEmpty().takeUnless { it.equals("<unknown>", true) }.orEmpty()
                val name = if (artist.isBlank()) title else "$artist - $title"
                existing += Track(UUID.randomUUID().toString(), name.take(180), uri)
            }
        }
        save(c, existing)
        if (existing.size > before) setSource(c, "local")
        return existing.size - before
    }

    @Synchronized
    private fun remove(c: Context, id: String) {
        val tracks = tracks(c)
        val track = tracks.firstOrNull { it.id == id } ?: return
        if (MusicService.now().optString("id") == id) MusicService.send(c, "stop")
        save(c, tracks.filterNot { it.id == id })
        runCatching {
            c.contentResolver.releasePersistableUriPermission(Uri.parse(track.uri), Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    private val SERVICES = setOf("local", "spotify", "tidal", "ytmusic", "applemusic", "amazon")
    private val STREAMS = setOf("tidal", "ytmusic", "applemusic", "amazon")

    fun source(c: Context) = prefs(c).getString("source", null)
    fun setSource(c: Context, source: String) {
        if (source in SERVICES) { prefs(c).edit().putString("source", source).apply(); Account.changed(c) }
    }

    private fun key(s: String) = Normalizer.normalize(s.lowercase(), Normalizer.Form.NFD)
        .replace(Regex("\\p{M}+"), "").replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim()

    internal fun matches(title: String, query: String): Boolean {
        val term = key(query)
        if (term.isEmpty()) return false
        val words = term.split(' ')
        val filtered = words.filterNot { it in setOf("de", "by", "por", "par", "von", "di", "cua") }
        val wanted = filtered.ifEmpty { words }
        val parts = key(title).split(' ')
        return wanted.all { word -> parts.any { it.startsWith(word) } }
    }

    fun perform(c: Context, query: String, play: Boolean): Boolean {
        val term = key(query)
        if (term.isEmpty()) return false
        if (play) {
            val list = tracks(c)
            val candidates = list.filter { matches(it.title, query) }.filter { track ->
                // A removed file or revoked permission must not block the external fallback.
                runCatching { c.contentResolver.openFileDescriptor(Uri.parse(track.uri), "r")?.use { true } ?: false }.getOrDefault(false)
            }
            val exact = candidates.filter { key(it.title) == term }
            val found = exact.ifEmpty { candidates }
            if (found.size == 1) {
                if (source(c) == "spotify" && Spotify.connected(c)) runCatching { Spotify.control(c, "pause") }
                if (MusicService.send(c, "play", found.single().id)) {
                    setSource(c, "local")
                    return true
                }
            }
            if (found.size > 1) { setSource(c, "local"); MainActivity.openMusic(c, query); return true }
        }
        // (1.13.0) a song that isn't downloaded goes to Spotify when it's connected, whichever source was last on
        if (Spotify.connected(c) && (source(c) == "spotify" || play)) {
            if (play && runCatching {
                val id = Spotify.search(c, query).optJSONObject(0)?.optString("id") ?: return@runCatching false
                Spotify.control(c, "play", id)
                MusicService.send(c, "stop")
                true
            }.getOrDefault(false)) return true
            if (play) return false
            MainActivity.openMusic(c, query)
            return true
        }
        if (play) return false // allow the caller to try the selected external service
        MainActivity.openMusic(c, query)
        return true
    }

    fun command(c: Context, action: String): Boolean {
        if (!MusicService.now().optBoolean("playing") && CapriNotifications.instance?.controlMusicService(action) == true) return true
        if (source(c) == "spotify" && Spotify.connected(c) && action in setOf("play", "pause", "toggle", "next", "previous", "rewind")) {
            Spotify.control(c, action)
            return true
        }
        // (1.14.0) Tidal, YouTube Music, Apple Music, Amazon Music: their own app's media session
        source(c)?.takeIf { it in STREAMS }?.let { svc ->
            if (!MusicService.now().optBoolean("playing") && MusicSession.control(c, svc, action)) return true
        }
        if (MusicService.now().optString("id").isEmpty()) return false
        return MusicService.send(c, action)
    }

    fun call(c: Context, op: String, args: JSONObject): Any = when (op) {
        "source" -> {
            setSource(c, args.optString("source"))
            JSONObject().put("source", source(c) ?: "local")
        }
        "list" -> JSONArray(tracks(c).map { it.json() })
        "state" -> MusicService.now()
        "collections-load" -> runCatching { JSONObject(prefs(c).getString("collections", "{}") ?: "{}") }.getOrDefault(JSONObject())
        "collections-save" -> {
            val json = args.toString()
            require(json.length <= 100_000)
            check(prefs(c).edit().putString("collections", json).commit())
            true
        }
        "play" -> {
            require(tracks(c).any { it.id == args.optString("id") })
            setSource(c, "local")
            val available = tracks(c).map { it.id }.toSet()
            val requested = args.optJSONArray("queue")
            val queue = requested?.let { a -> (0 until minOf(a.length(), LIMIT)).mapNotNull { i ->
                a.optString(i).takeIf { it in available }
            }.distinct() }?.takeIf { args.optString("id") in it }
            check(MusicService.send(c, "play", args.optString("id"), queue = queue, repeat = args.optString("repeat").takeIf { it in setOf("none", "one", "all") }))
        }
        "queue" -> {
            val available = tracks(c).map { it.id }.toSet()
            val requested = args.optJSONArray("queue")
            val queue = requested?.let { a -> (0 until minOf(a.length(), LIMIT)).mapNotNull { i -> a.optString(i).takeIf { it in available } }.distinct() }
            check(MusicService.send(c, "queue", args.optString("id"), queue = queue, repeat = args.optString("repeat").takeIf { it in setOf("none", "one", "all") }))
        }
        "control" -> check(MusicService.send(c, args.optString("action"), ms = args.optLong("ms")))
        "remove" -> remove(c, args.optString("id"))
        "svc-status" -> svcStatus(c, args.optString("service"))
        "svc-connect" -> {
            when (args.optString("service")) {
                "tidal" -> Tidal.connect(c, args.optString("client"))
                "ytmusic" -> YtMusic.connect(c, args.optString("client"), args.optString("secret"))
                else -> error("service")
            }
            true
        }
        "svc-disconnect" -> {
            when (args.optString("service")) { "tidal" -> Tidal.disconnect(c); "ytmusic" -> YtMusic.disconnect(c) }
            true
        }
        "svc-search" -> args.optString("query").let { q ->
            when (args.optString("service")) {
                "tidal" -> Tidal.search(c, q); "ytmusic" -> YtMusic.search(c, q)
                "applemusic" -> AppleMusic.search(c, q); "amazon" -> AmazonMusic.search(c, q)
                else -> error("service")
            }
        }
        "svc-playlists" -> when (args.optString("service")) {
            "tidal" -> Tidal.playlists(c); "ytmusic" -> YtMusic.playlists(c); "applemusic" -> AppleMusic.playlists(c)
            else -> JSONArray()
        }
        "svc-tracks" -> args.optString("list").let { l ->
            when (args.optString("service")) {
                "tidal" -> Tidal.listTracks(c, l); "ytmusic" -> YtMusic.listTracks(c, l); "applemusic" -> AppleMusic.listTracks(c, l)
                else -> JSONArray()
            }
        }
        "svc-play" -> {
            val id = args.optString("id"); val list = args.optString("list")
            when (args.optString("service")) {
                "tidal" -> Tidal.play(c, id, list); "ytmusic" -> YtMusic.play(c, id, list, args.optString("title"), args.optString("artist"))
                "applemusic" -> AppleMusic.play(c, id, args.optString("url"))
                else -> error("service")
            }
            MusicService.send(c, "stop")
            runCatching { if (Spotify.connected(c)) Spotify.control(c, "pause") }
            setSource(c, args.optString("service"))
        }
        "svc-state" -> MusicSession.state(c, args.optString("service"))
        "svc-control" -> MusicSession.control(c, args.optString("service"), args.optString("action"), args.optLong("ms"))
        "svc-save" -> { AppleMusic.save(c, args); true }
        "svc-unsave" -> { AppleMusic.unsave(c, args.optString("id")); true }
        "svc-listener" -> { MusicSession.openListenerSettings(c); true }
        "spotify-status" -> Spotify.status(c)
        "spotify-connect" -> Spotify.connect(c, args.optString("client"))
        "spotify-disconnect" -> Spotify.disconnect(c)
        "spotify-search" -> Spotify.search(c, args.optString("query"))
        "spotify-state" -> Spotify.state(c)
        "spotify-play" -> {
            Spotify.playTrack(c, args.optString("id"), args.optString("list"))
            MusicService.send(c, "stop")
            setSource(c, "spotify")
        }
        "spotify-devices" -> Spotify.devices(c)
        "spotify-transfer" -> { Spotify.transfer(c, args.optString("id")); true }
        "spotify-playlists" -> Spotify.playlists(c)
        "spotify-tracks" -> Spotify.listTracks(c, args.optString("list"))
        // (1.13.0) the music tab has only the player: its setup is in Ajustes › Reproductor
        "settings" -> { MainActivity.openPlayerSettings(c); true }
        "spotify-control" -> Spotify.control(c, args.optString("action"), ms = args.optLong("ms"))
        "copy" -> {
            val clipboard = c.getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
            clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Spotify redirect URI", Spotify.REDIRECT))
            true
        }
        "open" -> {
            val url = Uri.parse(args.optString("url"))
            require(url.scheme == "https" && url.host in setOf("listen.tidal.com", "tidal.com", "www.deezer.com", "open.spotify.com", "developer.spotify.com", "music.youtube.com", "music.apple.com", "music.amazon.com"))
            Actions(c, Store(c)).openUrl(url.toString())
        }
        else -> error("unsupported music command")
    }

    private fun svcStatus(c: Context, service: String): JSONObject = when (service) {
        "tidal" -> Tidal.status(c)
        "ytmusic" -> YtMusic.status(c)
        "applemusic" -> AppleMusic.status(c)
        "amazon" -> AmazonMusic.status(c)
        else -> error("service")
    }.put("installed", MusicSession.installed(c, service)).put("access", MusicSession.listening(c))
}
