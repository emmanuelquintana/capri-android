package io.github.emmanuelquintana.capri

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * Her files, as on the desktop: config.json (config.js), memory.json (main.js), and her custom
 * sounds folder. API keys are sealed with a key kept in Android's Keystore, as the desktop seals
 * them with your Windows account: "enc:<keystore>~<fallback>" (both base64 iv + ciphertext, see seal()).
 */
class Store(private val context: Context) {
    private val dir: File get() = context.filesDir

    val soundsDir: File get() = File(context.getExternalFilesDir(null) ?: dir, "sounds").apply { mkdirs() }

    /** When a file of hers last changed (0: not there), to keep what was read from it while it hasn't. */
    fun stamp(name: String): Long = File(dir, name).let { if (it.exists()) it.lastModified() * 31 + it.length() else 0L }

    /** Her memory of you; a broken memory.json gives the one kept before it (MEMORY_PREV). */
    fun memory(): org.json.JSONObject? {
        for (n in listOf(MEMORY, MEMORY_PREV)) {
            val text = read(n) ?: continue
            runCatching { return org.json.JSONObject(text) }.onFailure { Diag.add("W", "$n: ${it.message}") }
        }
        return null
    }

    fun read(name: String): String? = try {
        File(dir, name).takeIf { it.exists() }?.readText()
    } catch (_: Exception) {
        null
    }

    @Synchronized
    fun write(name: String, text: String) {
        // (1.10.0) her memory of you: the one before stays as memory.prev.json when this one is much
        // smaller (a whole memory replaced by almost nothing), and memory:load falls back on it
        if (name == MEMORY) runCatching {
            val old = File(dir, name)
            if (old.exists() && old.length() > 400 && text.length * 3 < old.length()) old.copyTo(File(dir, MEMORY_PREV), overwrite = true)
        }
        // written next to it, then swapped in: a crash halfway never leaves her settings broken
        val tmp = File(dir, "$name.tmp")
        tmp.writeText(text)
        tmp.renameTo(File(dir, name))
        if (name == CONFIG) synchronized(CACHE) { cached = null }
        // (1.12.0) with an account, it's saved to the cloud a little later too (Account.kt)
        if (name == CONFIG || name == MEMORY) Account.changed(context)
    }

    /**
     * config.json, read once and kept while the file stays the same (1.9.0). The app's screen asked
     * for each of its settings on its own, reading and parsing the whole file every time: some 25
     * times on each change of tab, on the main thread, which an old phone's storage felt ("se traba").
     */
    private fun config(): org.json.JSONObject {
        val stamp = stamp(CONFIG)
        synchronized(CACHE) {
            cached?.takeIf { it.first == stamp }?.let { return it.second }
        }
        val json = try {
            org.json.JSONObject(read(CONFIG) ?: "{}")
        } catch (_: Exception) {
            org.json.JSONObject()
        }
        synchronized(CACHE) { cached = stamp to json }
        return json
    }

    /** A text setting straight from config.json (the app's screen: who answers her). */
    fun configString(key: String): String? = config().optString(key).ifEmpty { null }

    /** An object setting straight from config.json (your birthday: { m, d }). */
    fun configObject(key: String): org.json.JSONObject? = config().optJSONObject(key)

    /** Whether config.json holds the key at all (a list the user emptied is not the same as one never set). */
    fun configObjectHas(key: String): Boolean = config().has(key)

    /** An array setting read by background receivers (for example chat reminders). */
    fun configObjectArray(key: String): org.json.JSONArray = config().optJSONArray(key) ?: org.json.JSONArray()

    /** A number setting straight from config.json (her size). */
    fun configNumber(key: String, default: Double): Double = config().optDouble(key, default)

    /** A setting straight from config.json, for the Kotlin side (boot, notification). */
    fun configFlag(key: String, default: Boolean): Boolean = try {
        val json = config()
        if (json.has(key)) json.getBoolean(key) else default
    } catch (_: Exception) {
        default
    }

    /**
     * "enc:<keystore>~<fallback>". The Keystore key can be lost or invalidated (a reset, a changed lock
     * screen), so the fallback, under a random key kept in this app's own file, opens it too. When the
     * Keystore fails here the value keeps only the fallback part: saving never fails for that.
     */
    fun seal(plain: String): String {
        if (plain.isEmpty()) return plain
        val hard = try {
            encrypt(plain, key())
        } catch (e: Exception) {
            Diag.add("W", "key: can't seal it in the Keystore (${e.javaClass.simpleName})")
            ""
        }
        return "enc:$hard~" + encrypt(plain, softKey())
    }

    /** The key in plain text, or "" if neither part opens (old values, "enc:<keystore>" only, still open). */
    fun open(stored: String): String {
        if (!stored.startsWith("enc:")) return stored
        val body = stored.substring(4)
        val hard = body.substringBefore('~')
        val soft = body.substringAfter('~', "")
        if (hard.isNotEmpty()) {
            runCatching { decrypt(hard, key()) }.getOrNull()?.takeIf { it.isNotEmpty() }?.let { return it }
        }
        if (soft.isNotEmpty()) {
            runCatching { decrypt(soft, softKey()) }.getOrNull()?.takeIf { it.isNotEmpty() }?.let { return it }
        }
        Diag.add("W", "key: can't open it (neither part)")
        return ""
    }

    /** Whether the saved value can be read now: a plain value always can; a sealed one only if it opens. */
    fun canOpen(stored: String): Boolean = !stored.startsWith("enc:") || open(stored).isNotEmpty()

    /**
     * Keys saved before (1.14.x) get the dual format: plain ones are sealed, and the old "enc:<keystore>"
     * ones that still open are sealed again. config.json is written back only if something changed.
     */
    fun upgradeSecrets() {
        val text = read(CONFIG) ?: return
        val cfg = try {
            org.json.JSONObject(text)
        } catch (_: Exception) {
            return
        }
        var changed = false
        fun upgrade(holder: org.json.JSONObject, name: String) {
            val value = holder.optString(name)
            if (value.isEmpty()) return
            if (!value.startsWith("enc:")) {
                holder.put(name, seal(value))
                changed = true
            } else if (!value.contains('~')) {
                val plain = open(value)
                if (plain.isNotEmpty()) {
                    holder.put(name, seal(plain))
                    changed = true
                }
            }
        }
        cfg.optJSONObject("apiKeys")?.let { keys -> keys.keys().asSequence().toList().forEach { upgrade(keys, it) } }
        upgrade(cfg, "streamYoutubeKey")
        upgrade(cfg, "imageApiKey")
        if (changed) write(CONFIG, cfg.toString())
    }

    private fun encrypt(plain: String, key: SecretKey): String {
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        return Base64.encodeToString(cipher.iv + cipher.doFinal(plain.toByteArray(Charsets.UTF_8)), Base64.NO_WRAP)
    }

    private fun decrypt(b64: String, key: SecretKey): String {
        val raw = Base64.decode(b64, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(TRANSFORM)
        cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, raw, 0, 12))
        return String(cipher.doFinal(raw, 12, raw.size - 12), Charsets.UTF_8)
    }

    /** The fallback key: 32 random bytes in this app's private file, made on first use. */
    private fun softKey(): SecretKey = synchronized(LOCK) {
        val file = File(dir, SOFT_KEY_FILE)
        val bytes = if (file.exists() && file.length() == 32L) {
            file.readBytes()
        } else {
            ByteArray(32).also { SecureRandom().nextBytes(it) }.also { file.writeBytes(it) }
        }
        SecretKeySpec(bytes, "AES")
    }

    private fun key(): SecretKey = synchronized(LOCK) {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return@synchronized it.secretKey }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        gen.generateKey()
    }

    companion object {
        const val CONFIG = "config.json"
        const val MEMORY = "memory.json"
        const val MEMORY_PREV = "memory.prev.json"
        private const val ALIAS = "capri-api-keys"
        private const val SOFT_KEY_FILE = ".capri-key"
        private const val TRANSFORM = "AES/GCM/NoPadding"
        private val LOCK = Any()
        private val CACHE = Any() // (her settings cache: not LOCK, which waits on the Keystore)
        @Volatile private var cached: Pair<Long, org.json.JSONObject>? = null
    }
}
