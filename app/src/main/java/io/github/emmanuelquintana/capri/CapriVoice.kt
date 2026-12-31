package io.github.emmanuelquintana.capri

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import io.github.emmanuelquintana.voice.VoiceClip
import io.github.emmanuelquintana.voice.VoiceClipLibrary
import io.github.emmanuelquintana.voice.VoicePackManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * (1.11.0) Capri Voice V8: her own recorded voice, phrase by phrase, offline. The packs (100 phrases in
 * Spanish with SIGNATURE V7.2 already in them, 102 in English) are optional and live in the app's own
 * folder; nothing ships inside the APK and no model is loaded to play one. The pack files are checked
 * against the V8 catalog's SHA-256 before anything is unpacked, installed in one move (VoicePackManager)
 * and every phrase is checked again before it plays.
 *
 * Since 2026-11-21 (Emma confirmed the permission of the people responsible) the packs are on Capri's public
 * voice channel [CHANNEL], a pre-release of this app's GitHub repo that the updater and the web ignore: the
 * app downloads one when you ask (and offers it once after the update). A pack from your files works too.
 * No token, no private repository.
 *
 * Her new answers (Gemini, Grok, any other) are never swapped for a phrase that says something else:
 * a phrase plays only for the exact event it was made for, or when the answer is word for word one of them.
 */
object CapriVoice {
    data class Pack(val lang: String, val id: String, val file: String, val bytes: Long, val sha: String, val clips: Int, val version: String)

    // clip-pack-catalog.json of Capri Voice V8 8.0.0 (capri-voice-packs 207cc6747e40ff007c2b3ef70b2f1ea3661eb5e1):
    // names, sizes and fingerprints only, no audio
    val PACKS = listOf(
        // (1.12.0, Emma: "pregraba las frases con la voz nueva") 9.0.0: the same phrases and ids, in her Fish Audio voice
        // (1.12.1, "No se pudo: size": the 9.0.0 files were recorded again after 1.12.0 and no longer matched)
        // 9.0.1, its own channel that never changes: a short breath before each phrase (some phones ate the
        // first syllable) and the 13 that sounded wrong recorded again, checked word by word
        // 9.2.0 (1.13.0): 100 new phrases per language on top of 9.1.0's 100 (25 + 30 of them Christmas, xmas.*): 300/302
        // 9.4.0 (1.16.0): 60 more per language: her reactions to what she sees (look.*), focus timer (focus.*) and more of the usual
        // 9.13.0 (1.17.0): 16 more names recorded again (all but Itziar and Hal are now clear) and 8 fixed lines (say.*)
        // 9.12.0 (1.17.0): the 35 names that were not clear in 9.11.0 recorded again (kept on hold, NAME_HOLD, until approved) and 16 fixed lines of dictation
        // 9.11.0 (1.17.0): 583 more per language: 500 first names and family/contact words (name.*), greetings that end in a comma (hi.*), more variants, fixed lines of call mode and «revísate»
        // 9.10.0 (1.17.0): 56 more per language: call.* (incoming call), more spontaneous/company/pet/greeting/chat/task lines
        // 9.9.0 (1.17.0): fixed lines that used the phone's voice: voice commands (cmd.*), streaming mode (stream.*), sleep mode (sleepmode.*): 43 more per language
        // 9.8.0 (1.17.0): guide.* (guides, welcome, keys: 38 more per language)
        // 9.7.0 (1.17.0): setup.s1 … s6, the startup popup and the voice download phrases
        // 9.3.0 (1.15.7): 3 more per language, news.new.* («Emmanuel lanzó novedades, revísalas en la app»)
        Pack("es-MX", "capri-clips-es-MX-private-production", "capri-clips-es-MX.zip", 15_722_886,
            "da9239e0b1c333f271dbcdf5aa4543c16c459cd52f58f7698fe343f46aa13125", 1141, "9.13.0"),
        Pack("en-US", "capri-clips-en-US-private-production", "capri-clips-en-US.zip", 14_385_458,
            "18cd7aa031af812562fa650258b1129af4adad86f779e4b7acce9f2629b20e99", 1143, "9.13.0"),
    )

    /** Where her packs and profiles are downloaded from (`<CHANNEL>/<file>`): a public GitHub pre-release. */
    const val CHANNEL = "https://github.com/emmanuelquintana/capri-android/releases/download/capri-voz-9.13.0"

    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor(Threads.factory)
    @Volatile private var libs: Map<String, VoiceClipLibrary> = emptyMap()
    @Volatile private var byText: Map<String, Map<String, VoiceClip>> = emptyMap()
    // (1.17.x) her names (name.*, «Ana.») and her greetings (hi.*, «Hola,») by their words, per language
    @Volatile private var nameText: Map<String, Map<String, VoiceClip>> = emptyMap()
    @Volatile private var hiText: Map<String, Map<String, VoiceClip>> = emptyMap()
    @Volatile private var loaded = false
    @Volatile var busy = ""          // what the packs' worker is doing, for the app's screen
        private set
    @Volatile var progress = -1f     // a download, 0..1
        private set
    @Volatile var lastError = ""
        private set
    private val cancel = AtomicBoolean(false)
    private val upgraded = java.util.Collections.synchronizedSet(HashSet<String>()) // (once per run: offline isn't a loop)

    fun root(context: Context) = File(context.filesDir, "capri-v8")
    private fun archives(context: Context) = File(root(context), "archives")
    private fun manager(context: Context) = VoicePackManager(root(context), allowPrivate = true)

    /** Her phrases for that language of hers (es → es-MX, en → en-US), null for the others. */
    fun voiceLang(lang: String): String? = when (lang.substringBefore('-').lowercase()) {
        "es" -> "es-MX"
        "en" -> "en-US"
        else -> null
    }

    fun clipsOn(context: Context) = Store(context).configFlag("voiceClips", true)

    /** What says her new answers: "system" (the phone's voice, as before), "text" (in writing only) or
     *  "qwen-mobile" (V8.5: her neural voice on the phone, experimental, CapriNeural.kt). */
    fun engine(context: Context): String = Store(context).configString("voiceEngine")?.takeIf { it in ENGINES } ?: "system"

    /**
     * (1.11.0) The voice her new answers use now, by mode (Emma: "que responda con la voz de Capri, todo"):
     * automatic and balanced use her neural voice when it's installed and fits this phone, else the phone's;
     * fidelity uses only her own voice (neural or, without it, writing); light the phone's; custom what you
     * picked. The neural voice is her approved identity (the same ICL prompt as PC), so no mode swaps her
     * identity: without it she only falls back to the phone's voice, as before.
     */
    fun answerEngine(context: Context, lang: String): String {
        val tag = voiceLang(lang)
        val neural = tag != null && CapriNeural.status(context, tag).let { it == "ready" || it == "loaded" }
        val mode = Store(context).configString("voiceMode") ?: "automatic"
        // (1.12.0) her voice in the cloud (Fish Audio, your key): first whenever it's set up and online, except in
        // "light" (the phone's) or a custom pick of another engine
        // (Emma, beta: "puse mi clave de fish y no pareciera que tomara la clave") Custom with her own neural voice
        // picked is still her voice: the cloud one comes first there too; only the phone's voice or writing, picked
        // on purpose, keep it out
        val picked = engine(context)
        // (Emma: "un switch … VOZ LOCAL O EN LA NUBE") local: never the cloud one, whatever the rest says
        val cloud = Store(context).configFlag("voiceCloud", true)
        val fishOk = cloud && mode != "light" && !(mode == "custom" && (picked == "system" || picked == "text"))
        if (fishOk && FishVoice.usable(context, lang)) return FishVoice.ID.also { said(it, "") }
        val eng = when (mode) {
            "custom" -> picked.let { if (it == FishVoice.ID) (if (neural) CapriNeural.ID else "system") else it }
            "light" -> "system"
            "fidelity" -> if (neural) CapriNeural.ID else "text"
            else -> if (neural) CapriNeural.ID else "system"
        }
        said(eng, if (!FishVoice.hasKey(context)) "" else if (!cloud) "local chosen" else if (!fishOk) "mode $mode/$picked" else FishVoice.whyNot(context, lang))
        return eng
    }

    // (1.12.0) in her log, which voice answers and, if your cloud voice is set up, why it isn't that one (once per change)
    @Volatile private var lastSaid = ""
    private fun said(engine: String, whyNotFish: String) {
        val line = if (whyNotFish.isEmpty()) engine else "$engine (cloud voice: $whyNotFish)"
        if (line == lastSaid) return
        lastSaid = line
        Diag.add("I", "voice: answers with $line")
    }
    val ENGINES = setOf("system", "text", CapriNeural.ID, FishVoice.ID)

    fun installed(lang: String): VoiceClipLibrary? = libs[lang]

    /** The phrase to play: the one asked for by id, else one whose words are exactly [text]. */
    fun clipFor(context: Context, lang: String, id: String, text: String): Pair<VoiceClipLibrary, VoiceClip>? {
        if (!loaded) reload(context)
        if (!clipsOn(context)) return null
        val tag = voiceLang(lang) ?: return null
        val lib = libs[tag] ?: return null
        val clip = if (id.isNotEmpty()) lib.listClips().firstOrNull { it.id == id }?.takeIf { same(it.text, text) || text.isBlank() }
        else byText[tag]?.get(plain(text))
        return clip?.let { lib to it }
    }

    /** Her phrases as her page needs them (voicelines.js): per language, id, event, feeling, words, length. */
    fun catalog(context: Context): JSONObject {
        if (!loaded) reload(context)
        val out = JSONObject()
        if (!clipsOn(context)) return out
        for ((lang, lib) in libs) {
            // (1.17.x) the names are left out: there are 500 per language and only «is there a clip for this name» is asked (voice:hasName)
            out.put(lang, JSONArray().apply {
                for (c in lib.listClips()) if (!isName(c)) put(JSONObject().put("id", c.id).put("eventId", c.eventId).put("emotion", c.emotion)
                    .put("text", c.text).put("ms", c.durationMs).put("hint", c.animationHint))
            })
        }
        return out
    }

    /**
     * (1.16.1) Tu recap's phrases (recap.*) are missing from the pack this phone has (none yet, or an older one): the
     * current pack comes once per run, in the background, as the newer phrases do in [reload]. Never when the pack is
     * the current one already (that would only repeat), and never while another job runs (it tries again next time).
     */
    fun ensureRecap(context: Context, tag: String) {
        if (!clipsOn(context)) return
        if (!loaded) reload(context)
        val lib = libs[tag]
        if (lib?.listClips()?.any { it.eventId.startsWith("recap.") } == true) return
        val pack = PACKS.firstOrNull { it.lang == tag } ?: return
        if (lib?.version == pack.version) { Diag.add("W", "voice: her $tag pack ${pack.version} has no recap phrases"); return }
        if (busy.isNotEmpty() || !upgraded.add(tag)) return
        Diag.add("I", "voice: her $tag pack has no recap phrases (installed: ${if (lib == null) "none" else lib.version}), getting ${pack.version}")
        download(context, tag) { err -> Diag.add("I", "voice: her $tag phrases ${err ?: "updated to ${pack.version}"}") }
    }

    @Volatile private var lastTry = 0L

    /**
     * (1.17, Emma: «que las voces se descarguen con la actualización, que dejen de ser opcionales… en segundo plano, que sea
     * lo primero que se revise») her phrases are part of the app now: the pack of the app's language (about 7 MB) is
     * downloaded when it is missing and brought up to date when it comes from an older recording, with nobody touching anything,
     * on any connection (Wi-Fi or data) unless Android's Data Saver is on, and only if the phone has room. It is the first thing
     * the app and her service check. Offline or short of room: it tries again on the next opening, no sooner than every 5 minutes.
     * The big neural models are NOT touched here: those stay your choice. Nothing ships inside the APK.
     */
    fun keepFresh(context: Context) {
        val app = context.applicationContext
        if (!clipsOn(app)) return
        if (!loaded) reload(app)
        val lang = voiceLang(Lang.current(app)) ?: return
        val pack = PACKS.firstOrNull { it.lang == lang } ?: return
        if (libs[lang]?.version == pack.version) return // current
        if (busy.isNotEmpty()) return
        val now = System.currentTimeMillis()
        if (now - lastTry < 5 * 60_000L) return
        why(app)?.let { lastTry = now; if (it != lastWhy) { lastWhy = it; Diag.add("W", "voice: her $lang phrases wait: $it") }; return }
        lastTry = now
        upgraded.add(lang)
        Diag.add("I", "voice: her $lang phrases ${if (libs[lang] == null) "are not on this phone" else "are from an older recording"}, getting ${pack.version} in the background")
        download(app, lang) { err -> Diag.add("I", "voice: her $lang phrases ${err ?: "ready (${pack.version})"}") }
    }

    @Volatile private var lastWhy = ""

    /** Why the background download can't start now (null: it can). */
    private fun why(app: Context): String? {
        val cm = app.getSystemService(Context.CONNECTIVITY_SERVICE) as? android.net.ConnectivityManager
        val online = cm?.activeNetwork?.let { cm.getNetworkCapabilities(it)?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET) } ?: false
        if (!online) return "offline"
        if (cm != null && cm.isActiveNetworkMetered && cm.restrictBackgroundStatus == android.net.ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED) return "data saver"
        if (app.filesDir.usableSpace < 60L * 1024 * 1024) return "low space"
        return null
    }

    /** What stops her phrases from arriving on their own right now: "offline", "data saver", "low space" or "" (nothing). */
    fun waiting(context: Context): String = if (!clipsOn(context)) "" else why(context.applicationContext) ?: ""

    /** Reads what's installed again (on the packs' worker when called from the main thread). */
    fun reload(context: Context) {
        val app = context.applicationContext
        val read: () -> Unit = {
            val map = HashMap<String, VoiceClipLibrary>()
            runCatching { manager(app).listPacks() }.getOrDefault(emptyList()).forEach { id ->
                runCatching { VoiceClipLibrary(File(root(app), id), allowPrivate = true) }
                    .onSuccess { map[it.language] = it }
                    .onFailure { lastError = "$id: ${it.message}"; Diag.add("W", "voice pack $id: ${it.message}") }
            }
            libs = map
            // (1.12.0) her phrases from an older recording (8.0.0): the new ones come on their own, a pack at a time
            for (pack in PACKS) if (map[pack.lang]?.version.let { it != null && it != pack.version } && busy.isEmpty() && upgraded.add(pack.lang))
                main.post { download(app, pack.lang) { err -> Diag.add("I", "voice: her ${pack.lang} phrases ${err ?: "updated to ${pack.version}"}") } }
            // (1.17.x) a name clip is never played for a line of hers that only happens to be the same words: names have their own paths
            byText = map.mapValues { (_, lib) -> lib.listClips().filter { !isName(it) }.groupBy { plain(it.text) }.mapValues { it.value.first() } }
            nameText = map.mapValues { (tag, lib) -> lib.listClips().filter { isName(it) && plain(it.text) !in (NAME_HOLD[tag] ?: emptySet()) }.associateBy { plain(it.text) } }
            hiText = map.mapValues { (_, lib) -> lib.listClips().filter { it.eventId.startsWith("hi.") }.associateBy { plain(it.text) } }
            loaded = true
            CapriService.current?.overlay?.emit("voice:packs", catalog(app).toString())
        }
        if (Looper.myLooper() == Looper.getMainLooper() && !loaded) {
            // first time on the main thread: just the manifests (small), so a phrase isn't missed
            read()
        } else if (Looper.myLooper() == Looper.getMainLooper()) worker.execute { read() } else read()
    }

    /** A pack from your phone's files: it must be one of V8's, byte for byte. */
    fun installFrom(context: Context, uri: Uri, done: (String?) -> Unit) = job(context, "install", done) { app ->
        val tmp = File(app.cacheDir, "capri-voice-pick.zip")
        try {
            app.contentResolver.openInputStream(uri).use { input ->
                requireNotNull(input) { "?" }
                tmp.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    var total = 0L
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        total += n
                        require(total <= 80L * 1024 * 1024) { "too big" }
                        out.write(buf, 0, n)
                    }
                }
            }
            val sha = sha(tmp)
            val pack = PACKS.firstOrNull { it.sha == sha && it.bytes == tmp.length() } ?: error("notV8")
            put(app, pack, tmp)
        } finally {
            tmp.delete()
        }
    }

    /** From the authorized channel, with progress; a cut download goes on where it stopped. */
    fun download(context: Context, lang: String, done: (String?) -> Unit) = job(context, "download", done) { app ->
        require(CHANNEL.startsWith("https://")) { "nochannel" }
        val pack = PACKS.first { it.lang == lang }
        // (1.12.1) the part is tied to this exact pack: a half download of an older recording never gets mixed in
        File(app.cacheDir, "${pack.file}.part").delete()
        val part = File(app.cacheDir, "${pack.file}.${pack.sha.take(12)}.part")
        cancel.set(false)
        // (1.12.0) a cut connection goes on from where it was, a few times, before it gives up
        var tries = 0
        var dropped = false
        while (true) {
            var have = if (part.length() <= pack.bytes) part.length() else 0L.also { part.delete() }
            // (1.17.1, «error 416»): a part that is already whole is not asked for again, it goes straight to the check
            if (ResumePlan.start(have, pack.bytes) == ResumePlan.Start.WHOLE) break
            try {
                val conn = (URL("$CHANNEL/${pack.file}").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 30000
                    if (have > 0) setRequestProperty("Range", "bytes=$have-")
                }
                try {
                    val code = conn.responseCode
                    when (ResumePlan.reply(code, have, pack.bytes, dropped)) {
                        ResumePlan.Reply.RESTART -> have = 0L
                        ResumePlan.Reply.APPEND -> {}
                        ResumePlan.Reply.WHOLE -> break
                        ResumePlan.Reply.DROP -> {
                            // the server no longer has that point (another pack size): start over once
                            Diag.add("I", "voice download: HTTP 416, part dropped and started again")
                            part.delete(); dropped = true; continue
                        }
                        ResumePlan.Reply.FAIL -> error("HTTP $code")
                    }
                    conn.inputStream.use { input ->
                        java.io.FileOutputStream(part, have > 0).use { out ->
                            val buf = ByteArray(64 * 1024)
                            while (true) {
                                if (cancel.get()) error("cancelled")
                                val n = input.read(buf)
                                if (n < 0) break
                                have += n
                                require(have <= pack.bytes) { "size" }
                                out.write(buf, 0, n)
                                progress = have.toFloat() / pack.bytes
                            }
                        }
                    }
                } finally {
                    conn.disconnect()
                }
                break
            } catch (e: java.io.IOException) {
                if (cancel.get() || ++tries > 6) throw e
                Diag.add("I", "voice download: ${e.message ?: e.javaClass.simpleName}, again in ${tries * 4} s")
                Thread.sleep(tries * 4000L)
            }
        }
        require(part.length() == pack.bytes && sha(part) == pack.sha) { part.delete(); "sha" }
        put(app, pack, part)
        part.delete()
    }

    fun cancelDownload() = cancel.set(true)

    /** Unpacked again from the pack kept when it was installed (still checked against its SHA-256). */
    fun repair(context: Context, lang: String, done: (String?) -> Unit) = job(context, "repair", done) { app ->
        val pack = PACKS.first { it.lang == lang }
        val kept = File(archives(app), pack.file)
        require(kept.isFile && sha(kept) == pack.sha) { "needFile" }
        manager(app).repair(kept, pack.sha)
    }

    fun remove(context: Context, lang: String, done: (String?) -> Unit) = job(context, "remove", done) { app ->
        val pack = PACKS.first { it.lang == lang }
        if (File(root(app), pack.id).exists()) manager(app).uninstall(pack.id)
        File(archives(app), pack.file).delete()
    }

    /** Every phrase of that pack checked against its fingerprint. */
    fun verify(context: Context, lang: String, done: (String?) -> Unit) = job(context, "verify", done) { app ->
        manager(app).verify(PACKS.first { it.lang == lang }.id)
    }

    private fun put(app: Context, pack: Pack, file: File) {
        val m = manager(app)
        if (File(root(app), pack.id).exists()) m.repair(file, pack.sha) else m.install(file, pack.sha)
        archives(app).mkdirs()
        val kept = File(archives(app), pack.file)
        if (kept.absolutePath != file.absolutePath) file.copyTo(kept, overwrite = true)
    }

    private fun job(context: Context, what: String, done: (String?) -> Unit, work: (Context) -> Unit) {
        val app = context.applicationContext
        if (busy.isNotEmpty()) return done("busy")
        busy = what
        worker.execute {
            val err = runCatching { work(app) }.exceptionOrNull()?.let { it.message ?: it.javaClass.simpleName }
            if (err != null) {
                lastError = err
                Diag.add("W", "voice $what: $err")
            }
            reload(app)
            busy = ""
            progress = -1f
            main.post { done(err) }
        }
    }

    /** How much room her voice takes on the phone. */
    fun bytes(context: Context): Long = root(context).walkBottomUp().filter { it.isFile }.sumOf { it.length() }

    private fun sha(file: File): String {
        val d = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(256 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                d.update(buf, 0, n)
            }
        }
        return d.digest().joinToString("") { "%02x".format(it) }
    }

    /** Words only: lower case, no accents, no punctuation or emoji ("¡Hola!" is "hola"). (VoiceCompose.kt, the pure part) */
    fun plain(s: String): String = VoiceCompose.plain(s)

    private fun isName(c: VoiceClip) = c.eventId.startsWith("name.")

    /**
     * Names whose recording still did not come out clearly in the 9.12.0 check (the other 17 were fixed there) (Whisper heard something else): her page and her calls
     * say them as before, with the usual voice, until Emma approves their recording. Per language tag, words as [plain] writes them.
     */
    private val NAME_HOLD = mapOf(
        "es-MX" to setOf("itziar"),
        "en-US" to setOf("hal"),
    )

    /** What the log may say about a phrase: a name's clip id carries the name, so only its kind is written. */
    fun logId(clip: VoiceClip): String = if (isName(clip)) "name" else clip.id

    /** (1.17.x) Her recorded clip for a name («Ana»), or null when the pack has none for it. Only the name, nothing else. */
    fun nameClip(context: Context, lang: String, name: String): VoiceClip? {
        if (!loaded) reload(context)
        if (!clipsOn(context)) return null
        val tag = voiceLang(lang) ?: return null
        return nameText[tag]?.get(plain(name))
    }

    /**
     * (1.17.x, «Hola, Ana.») her recorded greeting and her recorded name for the exact text [text], in that order (two pieces
     * at most), or null. The greeting is a hi.* clip (its words end in a comma), the rest a name clip. Ears.kt plays them.
     */
    fun compose(context: Context, lang: String, text: String): List<Pair<VoiceClipLibrary, VoiceClip>>? {
        if (!loaded) reload(context)
        if (!clipsOn(context)) return null
        val tag = voiceLang(lang) ?: return null
        val lib = libs[tag] ?: return null
        val hi = hiText[tag] ?: return null
        val names = nameText[tag] ?: return null
        val (prefix, name) = VoiceCompose.splitHi(plain(text), hi.keys) { names.containsKey(it) } ?: return null
        val greeting = hi[prefix] ?: return null
        val named = names[name] ?: return null
        return listOf(lib to greeting, lib to named)
    }

    private fun same(a: String, b: String) = plain(a) == plain(b)
}
