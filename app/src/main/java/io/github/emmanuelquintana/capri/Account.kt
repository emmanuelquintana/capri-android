package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.Context
import android.os.CancellationSignal
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

/**
 * (1.12.0, community: "cuentas y que se guarde todo") Your Capri account: Google or email, and her
 * memory of you, your settings, your classes and your chat saved in the cloud, to come back on a new
 * phone or after reinstalling. Firebase through its plain web APIs (no SDK, so the app stays small and
 * email works on phones without Google too). Each account only reaches its own copy (Firestore rules:
 * users/{uid} and below). Your API keys never leave the phone: they're sealed to this phone's Keystore.
 */
object Account {
    private const val KEY = "AIzaSyApnCohQfyYjhqDBvXxg1TE34uH7DZe4MM" // Firebase web key: an id, not a secret
    private const val PROJECT = "project-capricorn-5d029"
    const val WEB_CLIENT = "446203109994-jqh152vt7bdvfe0nr2cie32ck1bvb62b.apps.googleusercontent.com"
    private const val PREFS = "account"
    private const val AUTH = "https://identitytoolkit.googleapis.com/v1/accounts"
    private const val DOC = "https://firestore.googleapis.com/v1/projects/$PROJECT/databases/(default)/documents/users"
    private const val CHATLOG_MAX = 1_500_000 // (gzipped it's a few hundred KB: a cloud copy holds up to 1 MB)
    private const val QUIET_MS = 900_000L // (1.17: 15 min; 1.16.2: 10 min): the free Firestore quota ran out with a save every 90 s
    private const val MIN_GAP_MS = 2 * 60 * 60_000L // (1.17) one save every 2 hours at most (12 a day): the free daily quota is shared by every user
    private const val QUOTA_RETRY_MS = 90L * 60_000L // (1.17: 90 min; 1.16.1: 30) the server's daily quota: try again later, the copy stays on the phone

    private val worker = Executors.newSingleThreadExecutor(Threads.factory)
    @Volatile private var pending = false

    /** Why something failed, as a string resource the screen shows. */
    class Failed(val why: Int) : Exception()

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun signedIn(c: Context) = prefs(c).getString("uid", null) != null
    fun email(c: Context): String = prefs(c).getString("email", "") ?: ""
    fun lastSaved(c: Context): Long = prefs(c).getLong("up", 0L)

    // ---------- signing in ----------

    /** Email and password; [create] makes the account first. Blocking: call it off the main thread. */
    fun withEmail(c: Context, email: String, password: String, create: Boolean) {
        val r = post("$AUTH:${if (create) "signUp" else "signInWithPassword"}?key=$KEY",
            JSONObject().put("email", email.trim()).put("password", password).put("returnSecureToken", true))
        keep(c, r)
    }

    /** "Olvidé mi contraseña": Firebase mails a link to set a new one. */
    fun resetPassword(email: String) {
        post("$AUTH:sendOobCode?key=$KEY", JSONObject().put("requestType", "PASSWORD_RESET").put("email", email.trim()))
    }

    /** Google's own account picker (Credential Manager); [done] gets null when it worked. */
    fun withGoogle(a: Activity, done: (Int?) -> Unit) {
        val cm = try {
            androidx.credentials.CredentialManager.create(a)
        } catch (_: Throwable) {
            done(R.string.account_err_google); return
        }
        val option = com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption.Builder(WEB_CLIENT).build()
        val request = androidx.credentials.GetCredentialRequest.Builder().addCredentialOption(option).build()
        cm.getCredentialAsync(a, request, CancellationSignal(), worker,
            object : androidx.credentials.CredentialManagerCallback<androidx.credentials.GetCredentialResponse, androidx.credentials.exceptions.GetCredentialException> {
                override fun onResult(result: androidx.credentials.GetCredentialResponse) {
                    val why = try {
                        val cred = result.credential
                        val token = if (cred is androidx.credentials.CustomCredential &&
                            cred.type == com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                        ) com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.createFrom(cred.data).idToken else null
                        if (token == null) R.string.account_err_google else {
                            keep(a, post("$AUTH:signInWithIdp?key=$KEY", JSONObject()
                                .put("postBody", "id_token=$token&providerId=google.com")
                                .put("requestUri", "http://localhost")
                                .put("returnSecureToken", true)))
                            null
                        }
                    } catch (f: Failed) {
                        f.why
                    } catch (e: Exception) {
                        Diag.add("W", "account: google ${e.javaClass.simpleName}")
                        R.string.account_err_net
                    }
                    a.runOnUiThread { done(why) }
                }

                override fun onError(e: androidx.credentials.exceptions.GetCredentialException) {
                    Diag.add("I", "account: google ${e.javaClass.simpleName} ${e.message?.take(80)}")
                    val cancelled = e is androidx.credentials.exceptions.GetCredentialCancellationException
                    a.runOnUiThread { done(if (cancelled) 0 else R.string.account_err_google) }
                }
            })
    }

    fun signOut(c: Context) {
        prefs(c).edit().clear().apply()
    }

    /** (Google Play: an account made in the app can be deleted from the app) Erases the cloud copy and the
     *  account itself, then signs out. Blocking. Google may ask to sign in again first (account_err_again). */
    fun delete(c: Context) {
        val id = token(c)
        val conn = URL(docUrl(c)).openConnection() as HttpURLConnection
        conn.setRequestProperty("Authorization", "Bearer $id")
        try {
            send(conn, "DELETE", null, null)
        } catch (f: Failed) {
            if (f.why != R.string.account_err_none) throw f
        }
        runCatching { vaultDrop(c) } // (1.17) the locked keys go with the account
        runCatching { // (1.17) and so does the private copy
            val k = URL(privUrl(c)).openConnection() as HttpURLConnection
            k.setRequestProperty("Authorization", "Bearer $id")
            send(k, "DELETE", null, null)
        }
        try {
            post("$AUTH:delete?key=$KEY", JSONObject().put("idToken", id))
        } catch (f: Failed) {
            // (Firebase wants a recent sign-in to delete: the copy is already gone, sign in again to finish)
            signOut(c); throw f
        }
        signOut(c)
        Diag.add("I", "account: deleted")
    }

    private fun keep(c: Context, r: JSONObject) {
        val uid = r.optString("localId").ifEmpty { throw Failed(R.string.account_err_other) }
        prefs(c).edit()
            .putString("uid", uid)
            .putString("email", r.optString("email"))
            .putString("refresh", Store(c).seal(r.optString("refreshToken")))
            .putString("id", r.optString("idToken"))
            .putLong("idUntil", System.currentTimeMillis() + (r.optString("expiresIn").toLongOrNull() ?: 3600L) * 1000 - 120_000)
            .apply()
        Diag.add("I", "account: signed in")
    }

    /** A fresh id token (they last an hour), from the saved refresh token. */
    private fun token(c: Context): String {
        val p = prefs(c)
        val id = p.getString("id", null)
        if (id != null && System.currentTimeMillis() < p.getLong("idUntil", 0)) return id
        val refresh = Store(c).open(p.getString("refresh", "") ?: "").ifEmpty { throw Failed(R.string.account_err_again) }
        val conn = URL("https://securetoken.googleapis.com/v1/token?key=$KEY").openConnection() as HttpURLConnection
        val r = send(conn, "POST", "application/x-www-form-urlencoded", "grant_type=refresh_token&refresh_token=$refresh")
        val fresh = r.optString("id_token").ifEmpty { throw Failed(R.string.account_err_again) }
        p.edit().putString("id", fresh)
            .putLong("idUntil", System.currentTimeMillis() + (r.optString("expires_in").toLongOrNull() ?: 3600L) * 1000 - 120_000)
            .apply()
        return fresh
    }

    // ---------- what's saved ----------

    /** Her memory, your settings (without your keys), classes, games and chat, as one JSON. */
    fun snapshot(c: Context): JSONObject {
        val store = Store(c)
        val out = JSONObject().put("v", 1).put("at", System.currentTimeMillis()).put("app", BuildConfig.VERSION_NAME)
        store.read(Store.CONFIG)?.let { text ->
            runCatching {
                val cfg = JSONObject(text)
                // your keys (and which AI they are for) stay on this phone only: sealed to its Keystore
                cfg.keys().asSequence().toList().forEach { k -> if (k == "apiKeys" || k == "provider" || sealed(cfg.opt(k)) || local(k)) cfg.remove(k) }
                out.put("config", cfg)
            }
        }
        store.memory()?.let { out.put("memory", it) }
        // (1.12.0, community: "guardar todas sus conversaciones") all of it; a very long one keeps its newest part
        runCatching {
            val all = ChatLog.shareable(c) // (1.17.0) what is private to this phone (expenses) stays
            var from = all.length()
            var size = 0
            while (from > 0) {
                val one = all.opt(from - 1)?.toString()?.length ?: 0
                if (size + one > CHATLOG_MAX) break
                size += one
                from--
            }
            out.put("chatlog", JSONArray().apply { for (i in from until all.length()) put(all.get(i)) })
        }
        out.put("convs", Conversations.snapshot(c)) // (1.16.0) your list of conversations
        // her neurodanzas too (1.12.0)
        for ((name, keys) in EXTRA) {
            val all = c.getSharedPreferences(name, Context.MODE_PRIVATE).all.filterKeys { it in keys }
            if (all.isEmpty()) continue
            val o = JSONObject()
            all.forEach { (k, v) -> if (v is String || v is Number || v is Boolean) o.put(k, JSONArray().put(type(v)).put(v)) }
            out.put("prefs.$name", o)
        }
        for (name in listOf("agenda", "games", "sleep", "neuro")) {
            val all = c.getSharedPreferences(name, Context.MODE_PRIVATE).all
            if (all.isEmpty()) continue
            val o = JSONObject()
            all.forEach { (k, v) -> if (v is String || v is Number || v is Boolean) o.put(k, JSONArray().put(type(v)).put(v)) }
            out.put("prefs.$name", o)
        }
        // (1.12.0, Emma) your picture or icon goes with you to another phone
        out.put("profile", Profile.export(c))
        // (1.13.0, Emma: «todas las nuevas configuraciones a la cuenta») the community skins you added (their credits; the
        // pictures come from the store again on the new phone), next to the wardrobe look and the rest of config
        out.put("skins", Skins.list(c))
        // (1.15.0) the community effects you added: their recipes (drawn here, no picture to bring back)
        out.put("fx", Skins.fxList(c))
        out.put("anims", Skins.animList(c)) // (1.17) the community animations (their strips come from the store again)
        out.put("decor", Decor.list(c)) // (1.18) the community decorations for her room (their pictures come from the store again)
        // (1.13.0) your voiceprint, only if you turned that on (Ajustes > Oídos)
        VoiceId.export(c)?.let { out.put("voiceprint", it) }
        return out
    }

    /** (1.12.2, Emma: "se empieza a desconfigurar la app… seleccionó el inglés") what belongs to each device and never
     *  travels with your account: its language (Ajustes › Idioma), her size and place on this screen, its voice engine,
     *  its performance and its modes. A copy from the PC (or another phone) brought those over and changed this one. */
    private val LOCAL = setOf(
        "lang", "scale", "displayId", "iconAt", "floatAt", "float", "perfMode", "render", "motion", "motionAsked", "xmas",
        "ollamaHost", "customUrl", "claudeCwd", "startOnBoot", "lan", "gamer", "watchScreen", "ghost", "ghostCards", "icon",
        "visible", "streaming", "saver", "voiceEngine", "voiceMode", "voiceNeuralModel", "voiceThreads", "voiceUnloadMin",
        "voiceDsp", "voiceFallback", "welcomed", "hooksCopied", "models",
        // (1.13.0) per device too: the apps you picked for music and video (another phone may not have them), her pause
        // timer, her next self-dressing, and your YouTube stream key (sealed to this phone)
        "musicPkg", "videoPkg", "callOnly", "chatHide", "pausedUntil", "autoDressAt", "streamYoutubeKey",
        // (1.17.0) your fixed payments: this phone only (Bills.kt), never in the account copy
        "bills",
        // (1.18.2, «el Fish Audio se me quitó de la nada») the switch «voz local o en la nube» is this device's too: a copy
        // from the PC or another phone with it off silently took her cloud voice away here
        "voiceCloud",
    )
    private fun local(key: String) = key in LOCAL || key.startsWith("phoneVoice_")

    /** A secret sealed to this phone (or, on the PC, to its Windows account): never leaves it. */
    private fun sealed(v: Any?) = v != null && Regex("(^|[\\\"\\s])(enc|dp|vault):").containsMatchIn(v.toString())

    /** (1.13.0, Emma: "añade todas las nuevas configuraciones a la cuenta") what lives outside config.json but is still
     *  a setting of yours, and goes with your account: the Now Bar pill, the voice service you chose (never its key, sealed
     *  to this phone), the music player. Home Assistant, Spotify and stats stay on each phone: tokens, networks, consent. */
    private val EXTRA = mapOf(
        "app" to setOf("liveBar"),
        "fish" to setOf("provider", "on", "model", "voice", "elevenVoice"),
        "music" to setOf("source"),
    )

    private fun type(v: Any) = when (v) { is String -> "s"; is Int -> "i"; is Long -> "l"; is Float -> "f"; is Boolean -> "b"; else -> "s" }

    /**
     * (1.18.2) Her cloud voice (prefs "fish") is set up per phone: the key never travels, so a copy from another device must not
     * switch it off, change the service or the model, or swap a voice this phone already has. They only fill in what is empty
     * (a new phone with no key still gets your choices). True = leave this phone's value as it is.
     */
    internal fun keepLocalFish(name: String, key: String, hasLocalKey: Boolean, localValue: String): Boolean {
        if (name != "prefs.fish") return false
        return when (key) {
            "on", "provider", "model" -> hasLocalKey
            "voice", "elevenVoice" -> localValue.isNotEmpty()
            else -> false
        }
    }

    /** Puts a snapshot back on this phone. Her page must be closed (it keeps its own copy and saves over files). */
    fun restore(c: Context, snap: JSONObject) {
        val store = Store(c)
        snap.optJSONObject("config")?.let { cloud ->
            val local = runCatching { JSONObject(store.read(Store.CONFIG) ?: "{}") }.getOrDefault(JSONObject())
            // your sealed keys stay as they are here, and so does what belongs to this device only (1.12.2)
            cloud.keys().forEach { k -> if (!local(k)) local.put(k, cloud.get(k)) }
            store.write(Store.CONFIG, local.toString())
        }
        snap.optJSONObject("memory")?.let { store.write(Store.MEMORY, it.toString()) }
        // (1.12.0) joined with this phone's chat, not over it: nothing you said here is lost
        snap.optJSONArray("chatlog")?.let { ChatLog.merge(c, it) }
        snap.optJSONObject("convs")?.let { Conversations.merge(c, it) } // (1.16.0)
        snap.keys().forEach { k ->
            if (!k.startsWith("prefs.")) return@forEach
            val o = snap.optJSONObject(k) ?: return@forEach
            val sp = c.getSharedPreferences(k.removePrefix("prefs."), Context.MODE_PRIVATE)
            val e = sp.edit()
            val hasLocalKey = !sp.getString("key", null).isNullOrEmpty() || !sp.getString("elevenKey", null).isNullOrEmpty()
            o.keys().forEach { key ->
                val pair = o.optJSONArray(key) ?: return@forEach
                if (keepLocalFish(k, key, hasLocalKey, if (k == "prefs.fish") sp.getString(key, "").orEmpty() else "")) return@forEach
                when (pair.optString(0)) {
                    "i" -> e.putInt(key, pair.optInt(1)); "l" -> e.putLong(key, pair.optLong(1))
                    "f" -> e.putFloat(key, pair.optDouble(1).toFloat()); "b" -> e.putBoolean(key, pair.optBoolean(1))
                    else -> e.putString(key, pair.optString(1))
                }
            }
            e.commit()
        }
        // (1.13.0) Christmas mode came with the account: not asked about again on this phone
        if (snap.optJSONObject("config")?.has("xmas") == true) c.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putBoolean("xmasAsked", true).apply()
        snap.optJSONObject("profile")?.let { Profile.import(c, it) }
        snap.optJSONArray("skins")?.let { Skins.restore(c, it) }
        snap.optJSONArray("fx")?.let { Skins.fxRestore(c, it) } // (1.15.0)
        snap.optJSONArray("anims")?.let { Skins.animRestore(c, it) } // (1.17)
        snap.optJSONArray("decor")?.let { Decor.restore(c, it) } // (1.18)
        snap.optJSONObject("voiceprint")?.let { runCatching { VoiceId.import(c, it) } }
        runCatching { Agenda.plan(c) }
        prefs(c).edit().putLong("up", maxOf(lastSaved(c), snap.optLong("at"))).apply() // (not offered again)
        Diag.add("I", "account: restored from ${snap.optString("app")}")
    }

    // ---------- the cloud copy ----------

    private fun docUrl(c: Context) = "$DOC/${prefs(c).getString("uid", "")}/data/backup"

    private const val MAX_GZ = 750_000
    private fun pack(snap: JSONObject): ByteArray =
        ByteArrayOutputStream().also { b -> GZIPOutputStream(b).use { it.write(snap.toString().toByteArray()) } }.toByteArray()

    private fun sha256Hex(text: String): String =
        java.security.MessageDigest.getInstance("SHA-256").digest(text.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it.toInt() and 0xff) }

    /** The cloud copy joined with this phone's, packed: chats from your other devices joined into this one's, what only they save
     *  kept as it is, and small enough for one document. Shared by every kind of save (plain, private, switching between them). */
    private fun joinAndPack(c: Context, cloud: JSONObject?): Pair<JSONObject, ByteArray> {
        cloud?.optJSONArray("chatlog")?.let { ChatLog.merge(c, it) }
        cloud?.optJSONObject("convs")?.let { Conversations.merge(c, it) } // (1.16.0)
        val snap = snapshot(c)
        cloud?.keys()?.forEach { k -> if (!snap.has(k)) snap.put(k, cloud.get(k)) }
        snap.remove("pv") // (1.17) the mark of the stand-in copy never travels inside a real one
        // (1.15.14) Firestore refuses a document over 1 MiB, and the copy travels as base64 (a third bigger): so the gzip
        // must stay under ~750 KB, not 900 KB. Too big no longer stops saving: the oldest chat goes first, then the photo.
        var gz = pack(snap)
        var tries = 0
        while (gz.size > MAX_GZ && tries++ < 12) {
            val chat = snap.optJSONArray("chatlog")
            if (chat != null && chat.length() > 1) {
                snap.put("chatlog", JSONArray().apply { for (i in chat.length() / 2 until chat.length()) put(chat.get(i)) })
            } else if (snap.optJSONObject("profile")?.has("photo") == true) {
                snap.optJSONObject("profile")!!.remove("photo")
            } else if (snap.has("chatlog")) snap.remove("chatlog") else break
            gz = pack(snap)
        }
        if (gz.size > MAX_GZ) throw Failed(R.string.account_err_big)
        return snap to gz
    }

    private fun plainFields(snap: JSONObject, gz: ByteArray, manual: Boolean) = JSONObject()
        .put("data", JSONObject().put("bytesValue", Base64.encodeToString(gz, Base64.NO_WRAP)))
        .put("at", JSONObject().put("integerValue", snap.getLong("at").toString()))
        .put("device", JSONObject().put("stringValue", android.os.Build.MODEL.take(40)))
        .also { if (manual) it.put("manual", JSONObject().put("booleanValue", true)) }

    private fun patch(c: Context, url: String, fields: JSONObject) {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.setRequestProperty("Authorization", "Bearer ${token(c)}")
        send(conn, "PATCH", "application/json", JSONObject().put("fields", fields).toString())
        tally(c, "w")
    }

    /** Saves this phone's snapshot. Blocking. [force] (the "Guardar ahora" button) saves even when nothing changed;
     *  otherwise an identical snapshot (same hash as the last save, without its time) only moves the "saved" mark. */
    fun upload(c: Context, force: Boolean = false, auto: Boolean = false) {
        // (1.12.0) the cloud copy first: chats from your other devices (the PC too) joined into this one, and what
        // only they save kept as it is, so a save from here never wipes theirs
        // (1.16.3) nothing of this phone changed since the last save: not even a read of the cloud copy (Spark quota: 50k reads a day)
        val localHash = sha256Hex(JSONObject(snapshot(c).toString()).apply { remove("at") }.toString())
        if (!force && localHash == prefs(c).getString("uphl", null) && !prefs(c).getBoolean("restub", false)) {
            prefs(c).edit().putLong("up", System.currentTimeMillis()).apply()
            return
        }
        // (1.17) a failed read (429 quota, no signal) is NOT «no copy yet»: it used to go on and write over the cloud copy
        // without joining it, and it spent a second call of the shared daily quota. Only a 404 means there is no copy.
        // (1.17) a private copy that can't be opened (no secret on this phone) stops here: nothing is written over it.
        val cloud = download(c)?.third
        val (snap, gz) = joinAndPack(c, cloud)
        // (1.16.2) same as the last save (the time aside): nothing to write, the server quota is saved for real changes.
        // With no cloud copy yet, or when forced, it always goes up.
        val hash = sha256Hex(JSONObject(snap.toString()).apply { remove("at") }.toString())
        val priv = privateOn(c)
        if (!force && cloud != null && hash == prefs(c).getString("uph", null) && !prefs(c).getBoolean("restub", false)) {
            prefs(c).edit().putLong("up", System.currentTimeMillis()).apply()
            return
        }
        // (1.17) every save a person asked for («Guardar ahora», «conservar la de aquí», first sign-in) is marked, so a server rule
        // that limits the automatic saves can let it through
        val manual = force || !auto
        if (priv) {
            // (1.17) private account: the copy goes up locked, in its own document; the plain document only holds a stand-in
            patch(c, privUrl(c), privateFields(PrivateCrypto.seal(secret(c), uid(c), gz), snap, manual))
            if (prefs(c).getBoolean("restub", false)) { writeStub(c); prefs(c).edit().putBoolean("restub", false).apply() }
        } else {
            patch(c, docUrl(c), plainFields(snap, gz, manual))
        }
        prefs(c).edit().putLong("up", System.currentTimeMillis()).putString("uph", hash).putString("uphl", localHash).apply()
    }

    /** (1.17) What this phone spends of the server's free daily quota (50k reads, 20k writes a day for ALL users): counted per day
     *  and written to the report log, so a bug report says how many reads and writes one user really costs. */
    private fun tally(c: Context, kind: String) {
        val day = java.text.SimpleDateFormat("yyyyMMdd", java.util.Locale.US).format(java.util.Date())
        val p = prefs(c)
        if (p.getString("tday", "") != day) p.edit().putString("tday", day).putInt("tr", 0).putInt("tw", 0).apply()
        p.edit().putInt("t$kind", p.getInt("t$kind", 0) + 1).apply()
        if (kind == "w") Diag.add("I", "account: today ${p.getInt("tr", 0)} reads, ${p.getInt("tw", 0)} writes")
    }

    /** The plain document's fields, or null when there is none (404). */
    private fun readFields(c: Context, url: String): JSONObject? {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.setRequestProperty("Authorization", "Bearer ${token(c)}")
        val r = try {
            send(conn, "GET", null, null).also { tally(c, "r") }
        } catch (f: Failed) {
            if (f.why == R.string.account_err_none) { tally(c, "r"); return null } else throw f
        }
        return r.optJSONObject("fields")
    }

    private fun meta(f: JSONObject) = f.optJSONObject("at")?.optString("integerValue")?.toLongOrNull() to (f.optJSONObject("device")?.optString("stringValue") ?: "")

    private fun gunzip(raw: ByteArray) = JSONObject(GZIPInputStream(ByteArrayInputStream(raw)).use { it.readBytes().toString(Charsets.UTF_8) })

    private fun plainRead(c: Context): Triple<Long, String, JSONObject>? {
        val f = readFields(c, docUrl(c)) ?: return null
        val raw = Base64.decode(f.optJSONObject("data")?.optString("bytesValue") ?: return null, Base64.DEFAULT)
        val (at, device) = meta(f)
        return Triple(at ?: 0L, device, gunzip(raw))
    }

    /** The saved copy (when it was made, on which phone, and the snapshot), or null when there's none yet.
     *  (1.17) A private copy is opened with the secret this phone remembers, or with [with] (what was just typed). */
    fun download(c: Context, with: String? = null): Triple<Long, String, JSONObject>? {
        val priv = privateOn(c)
        // a private account reads only its own document; the plain one is looked at once a day, in case an older Capri wrote over it
        val day = java.text.SimpleDateFormat("yyyyMMdd", java.util.Locale.US).format(java.util.Date())
        val checkPlain = !priv || prefs(c).getString("pchk", "") != day
        val plain = if (checkPlain) plainRead(c) else null
        val stubbed = plain != null && isStub(plain.third)
        if (!priv && !stubbed) return plain
        val locked = privateRead(c, with)
        if (checkPlain) prefs(c).edit().putString("pchk", day).apply()
        if (stubbed || locked != null) prefs(c).edit().putBoolean("priv", true).apply() // this phone keeps the copy private from now on
        if (plain != null && !stubbed) {
            // (1.17) an older Capri saved a plain copy next to the private one: both are joined, nothing of either is lost, and the
            // next save puts it back under lock
            prefs(c).edit().putBoolean("restub", true).apply()
            val p = locked?.third
            p?.optJSONArray("chatlog")?.let { ChatLog.merge(c, it) }
            p?.optJSONObject("convs")?.let { Conversations.merge(c, it) }
            p?.keys()?.forEach { k -> if (!plain.third.has(k)) plain.third.put(k, p.get(k)) }
            return plain
        }
        return locked
    }

    // ---------- (1.17) the private account: the whole copy locked with the same secret as the saved keys ----------
    // The copy lives in its own document (users/{uid}/data/private) as locked bytes (PrivateCrypto). The usual document stays, holding only a
    // small stand-in ("pv": 1) so a Capri that doesn't know this finds a copy that says nothing, instead of nothing: it can't open the private
    // one and never writes to it. If such a Capri saves its own plain copy over the stand-in, this one notices, joins both and locks again.

    private fun privUrl(c: Context) = "$DOC/${prefs(c).getString("uid", "")}/data/private"
    fun privateOn(c: Context) = prefs(c).getBoolean("priv", false)

    private fun isStub(j: JSONObject) = j.optInt("pv") == 1 && !j.has("config") && !j.has("memory") && !j.has("chatlog") && !j.has("convs")

    private fun secret(c: Context): String = Vault.remembered(c) ?: throw Failed(R.string.private_err_secret)

    private fun privateFields(bytes: ByteArray, snap: JSONObject, manual: Boolean) = JSONObject()
        .put("data", JSONObject().put("bytesValue", Base64.encodeToString(bytes, Base64.NO_WRAP)))
        .put("at", JSONObject().put("integerValue", snap.getLong("at").toString()))
        .put("device", JSONObject().put("stringValue", android.os.Build.MODEL.take(40)))
        .put("alg", JSONObject().put("stringValue", "cp1"))
        .also { if (manual) it.put("manual", JSONObject().put("booleanValue", true)) }

    /** The locked bytes in the account, with when and from which phone, or null when there are none. */
    private fun privateRaw(c: Context): Triple<Long, String, ByteArray>? {
        val f = readFields(c, privUrl(c)) ?: return null
        val raw = Base64.decode(f.optJSONObject("data")?.optString("bytesValue") ?: return null, Base64.DEFAULT)
        val (at, device) = meta(f)
        return Triple(at ?: 0L, device, raw)
    }

    private fun privateRead(c: Context, with: String? = null): Triple<Long, String, JSONObject>? {
        val raw = privateRaw(c) ?: return null
        val sec = with ?: secret(c)
        try {
            return Triple(raw.first, raw.second, gunzip(PrivateCrypto.open(sec, uid(c), raw.third)))
        } catch (_: VaultCrypto.Wrong) {
            throw Failed(R.string.private_err_wrong)
        } catch (_: VaultCrypto.Unknown) {
            throw Failed(R.string.private_err_new)
        } catch (_: Exception) {
            throw Failed(R.string.private_err_new)
        }
    }

    /** The stand-in in the plain document: a valid, empty-looking copy that only says «this account is private». */
    private fun writeStub(c: Context) {
        val stub = JSONObject().put("v", 1).put("pv", 1).put("at", 1L).put("app", BuildConfig.VERSION_NAME)
        val fields = JSONObject()
            .put("data", JSONObject().put("bytesValue", Base64.encodeToString(pack(stub), Base64.NO_WRAP)))
            .put("at", JSONObject().put("integerValue", "1"))
            .put("device", JSONObject().put("stringValue", "Capri (cuenta privada)"))
            .put("manual", JSONObject().put("booleanValue", true))
        patch(c, docUrl(c), fields)
    }

    /**
     * Turns the private account on with [secret]. Blocking. The plain copy is only replaced by the stand-in after the locked one has been
     * written, read back from the server and opened with the secret: if any step fails the plain copy is exactly as it was. This phone's own
     * data is never touched.
     */
    fun privateEnable(c: Context, secret: String) {
        if (!Vault.acceptable(secret)) throw Failed(R.string.vault_err_short)
        val cloud = download(c, VaultCrypto.canon(secret))?.third // a copy already private is opened with this secret (wrong one: stops here)
        val (snap, gz) = joinAndPack(c, cloud)
        patch(c, privUrl(c), privateFields(PrivateCrypto.seal(secret, uid(c), gz), snap, true))
        val back = privateRaw(c) ?: throw Failed(R.string.private_err_check)
        val same = try { PrivateCrypto.open(secret, uid(c), back.third).contentEquals(gz) } catch (_: Exception) { false }
        if (!same) throw Failed(R.string.private_err_check)
        writeStub(c)
        Vault.keep(c, secret)
        val hash = sha256Hex(JSONObject(snap.toString()).apply { remove("at") }.toString())
        prefs(c).edit().putBoolean("priv", true).putBoolean("restub", false).putLong("up", System.currentTimeMillis())
            .putString("uph", hash).putString("uphl", sha256Hex(JSONObject(snapshot(c).toString()).apply { remove("at") }.toString())).apply()
        Diag.add("I", "account: private on")
    }

    /**
     * Turns it off: the copy goes back to the usual document first, and only then is the locked one erased. With [lost] (the secret is gone)
     * the copy that comes back is this phone's own data, because the locked one can't be opened.
     */
    fun privateDisable(c: Context, lost: Boolean = false) {
        val cloud = if (lost) null else privateRead(c)?.third
        val (snap, gz) = joinAndPack(c, cloud)
        patch(c, docUrl(c), plainFields(snap, gz, true))
        val conn = URL(privUrl(c)).openConnection() as HttpURLConnection
        conn.setRequestProperty("Authorization", "Bearer ${token(c)}")
        try { send(conn, "DELETE", null, null) } catch (f: Failed) { if (f.why != R.string.account_err_none) throw f }
        tally(c, "w")
        val hash = sha256Hex(JSONObject(snap.toString()).apply { remove("at") }.toString())
        prefs(c).edit().putBoolean("priv", false).putBoolean("restub", false).putLong("up", System.currentTimeMillis()).putString("uph", hash).apply()
        Diag.add("I", "account: private off${if (lost) " (secret lost, copy rebuilt from this phone)" else ""}")
    }

    /** A new secret for the locked copy; the old one must open it first. Blocking. */
    fun privateChange(c: Context, old: String, new: String) {
        if (!Vault.acceptable(new)) throw Failed(R.string.vault_err_short)
        val cloud = privateRead(c, VaultCrypto.canon(old))?.third ?: throw Failed(R.string.private_err_check)
        val (snap, gz) = joinAndPack(c, cloud)
        patch(c, privUrl(c), privateFields(PrivateCrypto.seal(new, uid(c), gz), snap, true))
        val back = privateRaw(c) ?: throw Failed(R.string.private_err_check)
        val same = try { PrivateCrypto.open(new, uid(c), back.third).contentEquals(gz) } catch (_: Exception) { false }
        if (!same) throw Failed(R.string.private_err_check)
        Vault.keep(c, new)
    }

    // ---------- (1.17) the keys you chose to keep, locked on this phone (Vault.kt) ----------
    // A document of their own (users/{uid}/data/vault), written only when you ask, never by the automatic save, and never read
    // unless you open that card: so it adds no daily quota use, and a Capri that doesn't know it leaves it untouched.

    private fun vaultUrl(c: Context) = "$DOC/${prefs(c).getString("uid", "")}/data/vault"
    fun uid(c: Context): String = prefs(c).getString("uid", "") ?: ""

    /** The locked blob in the account and when it was saved, or null when there is none. */
    fun vaultGet(c: Context): Pair<String, Long>? {
        val conn = URL(vaultUrl(c)).openConnection() as HttpURLConnection
        conn.setRequestProperty("Authorization", "Bearer ${token(c)}")
        val r = try {
            send(conn, "GET", null, null).also { tally(c, "r") }
        } catch (f: Failed) {
            if (f.why == R.string.account_err_none) { tally(c, "r"); return null } else throw f
        }
        val f = r.optJSONObject("fields") ?: return null
        val blob = f.optJSONObject("blob")?.optString("stringValue").orEmpty().ifEmpty { return null }
        return blob to (f.optJSONObject("at")?.optString("integerValue")?.toLongOrNull() ?: 0L)
    }

    fun vaultPut(c: Context, blob: String) {
        val body = JSONObject().put("fields", JSONObject()
            .put("blob", JSONObject().put("stringValue", blob))
            .put("at", JSONObject().put("integerValue", System.currentTimeMillis().toString()))
            .put("device", JSONObject().put("stringValue", android.os.Build.MODEL.take(40)))
            .put("manual", JSONObject().put("booleanValue", true)))
        val conn = URL(vaultUrl(c)).openConnection() as HttpURLConnection
        conn.setRequestProperty("Authorization", "Bearer ${token(c)}")
        send(conn, "PATCH", "application/json", body.toString())
        tally(c, "w")
    }

    /** Erases the locked copy from the account (nothing here is told apart from «there was none»). */
    fun vaultDrop(c: Context) {
        val conn = URL(vaultUrl(c)).openConnection() as HttpURLConnection
        conn.setRequestProperty("Authorization", "Bearer ${token(c)}")
        try {
            send(conn, "DELETE", null, null)
        } catch (f: Failed) {
            if (f.why != R.string.account_err_none) throw f
        }
        tally(c, "w")
    }

    /** Something of hers changed (Store.write): saved to the cloud a little later, once things are quiet. */
    fun changed(c: Context) = changedIn(c, QUIET_MS)

    /** (1.16.1, Emma: «account: 429 Quota exceeded.») when the server is out of its daily quota, the save is tried again
     *  after QUOTA_RETRY_MS (the copy stays on the phone meanwhile); one retry at a time, never a quick loop. */
    private fun changedIn(c: Context, wait: Long) {
        if (pending || !signedIn(c)) return
        pending = true
        val app = c.applicationContext
        // (1.16.3) never more than one save per MIN_GAP_MS, however many things change (the daily write quota is shared by every user)
        val delay = maxOf(wait, lastSaved(c) + MIN_GAP_MS - System.currentTimeMillis())
        worker.execute {
            var again = false
            try {
                Thread.sleep(delay)
                pending = false
                if (signedIn(app)) upload(app, auto = true)
            } catch (e: Exception) {
                pending = false
                val why = (e as? Failed)?.why
                Diag.add("W", "account: autosave ${why ?: e.javaClass.simpleName}")
                if (why == R.string.account_err_quota) {
                    again = true
                    Diag.add("I", "account: quota reached, saving again in 90 min")
                }
            }
            if (again) changedIn(app, QUOTA_RETRY_MS)
        }
    }

    // ---------- plumbing ----------

    private fun post(url: String, body: JSONObject) = send(URL(url).openConnection() as HttpURLConnection, "POST", "application/json", body.toString())

    private fun send(conn: HttpURLConnection, method: String, type: String?, body: String?): JSONObject {
        try {
            conn.connectTimeout = 15_000
            conn.readTimeout = 30_000
            if (method == "PATCH") {
                conn.requestMethod = "POST"
                conn.setRequestProperty("X-HTTP-Method-Override", "PATCH")
            } else conn.requestMethod = method
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "$type; charset=utf-8")
                conn.outputStream.use { it.write(body.toByteArray()) }
            }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
            if (code in 200..299) return runCatching { JSONObject(text) }.getOrDefault(JSONObject())
            val msg = runCatching { JSONObject(text).optJSONObject("error")?.optString("message") }.getOrNull() ?: ""
            Diag.add("W", "account: $code ${msg.take(60)}")
            throw Failed(when {
                code == 429 -> R.string.account_err_quota // (1.16.1) the server's daily quota: the copy stays on the phone
                code == 404 -> R.string.account_err_none
                msg.startsWith("EMAIL_EXISTS") -> R.string.account_err_exists
                msg.startsWith("WEAK_PASSWORD") -> R.string.account_err_weak
                msg.startsWith("INVALID_EMAIL") || msg.startsWith("MISSING_EMAIL") -> R.string.account_err_email
                msg.startsWith("TOO_MANY") -> R.string.account_err_many
                msg.startsWith("EMAIL_NOT_FOUND") || msg.startsWith("INVALID_PASSWORD") || msg.startsWith("INVALID_LOGIN") || msg.startsWith("MISSING_PASSWORD") -> R.string.account_err_wrong
                msg.startsWith("TOKEN_EXPIRED") || msg.startsWith("CREDENTIAL_TOO_OLD") || msg.startsWith("USER_") || msg.startsWith("INVALID_REFRESH") || code == 401 || code == 403 -> R.string.account_err_again
                else -> R.string.account_err_other
            })
        } catch (f: Failed) {
            throw f
        } catch (e: Exception) {
            throw Failed(R.string.account_err_net)
        } finally {
            conn.disconnect()
        }
    }

}
