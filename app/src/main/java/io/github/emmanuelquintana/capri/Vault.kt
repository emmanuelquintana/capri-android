package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONObject

/**
 * (1.17, Emma: «guardar las claves de API en la cuenta, opcional y cifradas») Your AI and voice keys, kept in your account ONLY if you
 * choose, locked on this phone with a secret only you have (a recovery code Capri makes, or your own password). The cloud holds
 * nothing but the locked blob (VaultCrypto), so not even Capri can read it; lose the secret and the saved keys can't be recovered.
 *
 * What goes in: the keys of the AI services (config apiKeys), Fish Audio and ElevenLabs. Never your chat, memory, tokens of
 * Spotify & co, nor anything else. The plain keys exist only in memory while locking or unlocking: nothing here is logged.
 * The PC does the same (vault.rs) with the same names, so a key saved on one opens on the other.
 */
object Vault {
    private const val MIN_OWN = 10
    private val AI_ID = Regex("[a-z0-9_-]{1,40}")

    /** (names of the entries: "ai:<service>", "fish", "eleven") what this phone holds, in plain text, to be locked. */
    fun collect(c: Context): Map<String, String> {
        val store = Store(c)
        val out = linkedMapOf<String, String>()
        runCatching {
            val keys = JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys")
            keys?.keys()?.forEach { id ->
                if (!AI_ID.matches(id)) return@forEach
                store.open(keys.optString(id)).takeIf { it.isNotBlank() }?.let { out["ai:$id"] = it }
            }
        }
        val fish = c.getSharedPreferences("fish", Context.MODE_PRIVATE)
        store.open(fish.getString("key", "").orEmpty()).takeIf { it.isNotBlank() }?.let { out["fish"] = it }
        store.open(fish.getString("elevenKey", "").orEmpty()).takeIf { it.isNotBlank() }?.let { out["eleven"] = it }
        return out
    }

    /** Puts back the keys this phone doesn't have yet (the ones it has stay as they are). Returns how many were added. */
    fun apply(c: Context, entries: Map<String, String>): Int {
        val store = Store(c)
        var added = 0
        val fish = c.getSharedPreferences("fish", Context.MODE_PRIVATE)
        val edit = fish.edit()
        val have = runCatching { JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys") }.getOrNull() ?: JSONObject()
        val ai = linkedMapOf<String, String>()
        for ((name, plain) in entries) {
            if (plain.isBlank() || plain.length > 4000) continue
            when {
                name.startsWith("ai:") && AI_ID.matches(name.substring(3)) -> {
                    val id = name.substring(3)
                    if (have.optString(id).isEmpty() || !store.canOpen(have.optString(id))) { ai[id] = store.seal(plain); added++ }
                }
                name == "fish" -> if (store.open(fish.getString("key", "").orEmpty()).isEmpty()) { edit.putString("key", store.seal(plain)); added++ }
                name == "eleven" -> if (store.open(fish.getString("elevenKey", "").orEmpty()).isEmpty()) { edit.putString("elevenKey", store.seal(plain)); added++ }
            }
        }
        edit.apply()
        CapriSettings.restoreKeys(c, ai) // (her page, if she's on, owns config.json: it goes through it)
        return added
    }

    private fun pack(entries: Map<String, String>): ByteArray {
        val keys = JSONObject()
        entries.forEach { (k, v) -> keys.put(k, v) }
        return JSONObject().put("keys", keys).put("at", System.currentTimeMillis()).toString().toByteArray(Charsets.UTF_8)
    }

    private fun unpack(plain: ByteArray): Map<String, String> {
        val keys = JSONObject(String(plain, Charsets.UTF_8)).optJSONObject("keys") ?: return emptyMap()
        return keys.keys().asSequence().associateWith { keys.optString(it) }
    }

    /** Opens the account's blob with [secret], translating failures into what the screen says. */
    private fun unlock(c: Context, secret: String): Map<String, String> {
        val (blob, _) = Account.vaultGet(c) ?: throw Account.Failed(R.string.vault_err_none)
        try {
            return unpack(VaultCrypto.open(secret, Account.uid(c), blob))
        } catch (_: VaultCrypto.Wrong) {
            throw Account.Failed(R.string.vault_err_wrong)
        } catch (_: VaultCrypto.Unknown) {
            throw Account.Failed(R.string.vault_err_new)
        } catch (_: org.json.JSONException) {
            throw Account.Failed(R.string.vault_err_new)
        }
    }

    /** A password of your own must be long enough; a recovery code Capri made always is. */
    fun acceptable(secret: String) = VaultCrypto.canon(secret).length >= MIN_OWN

    /** Locks this phone's keys with [secret] and puts them in the account. Blocking. Returns how many keys. */
    fun save(c: Context, secret: String): Int {
        if (!acceptable(secret)) throw Account.Failed(R.string.vault_err_short)
        val keys = collect(c)
        if (keys.isEmpty()) throw Account.Failed(R.string.vault_err_empty)
        Account.vaultPut(c, VaultCrypto.seal(secret, Account.uid(c), pack(keys)))
        remember(c, secret)
        Diag.add("I", "vault: saved ${keys.size} keys")
        return keys.size
    }

    /** Brings the account's keys to this phone (those it already has stay). Blocking. Returns how many were added. */
    fun bring(c: Context, secret: String): Int {
        val added = apply(c, unlock(c, secret))
        remember(c, secret)
        Diag.add("I", "vault: brought $added keys")
        return added
    }

    /** A new secret for what is saved: the old one must open it first; what is inside doesn't change. Blocking. */
    fun change(c: Context, old: String, new: String) {
        if (!acceptable(new)) throw Account.Failed(R.string.vault_err_short)
        val keys = unlock(c, old)
        Account.vaultPut(c, VaultCrypto.seal(new, Account.uid(c), pack(keys)))
        remember(c, new)
        Diag.add("I", "vault: secret changed")
    }

    /**
     * (1.17) One secret for the keys and the private account: a new one re-locks both (the private copy first, proven to open, then the keys).
     * Whatever isn't in use is skipped. Blocking.
     */
    fun changeAll(c: Context, old: String, new: String) {
        if (!acceptable(new)) throw Account.Failed(R.string.vault_err_short)
        val hasKeys = Account.vaultGet(c) != null
        if (Account.privateOn(c)) Account.privateChange(c, old, new)
        if (hasKeys) change(c, old, new) else remember(c, new)
    }

    /** Erases the locked copy from the account and forgets the secret on this phone (unless the private account still needs it). The keys on this phone stay. Blocking. */
    fun remove(c: Context) {
        Account.vaultDrop(c)
        if (!Account.privateOn(c)) forget(c)
        Diag.add("I", "vault: erased")
    }

    // ---- «update with one tap»: the secret kept sealed in this phone's Keystore, only after you saved or opened with it ----

    private fun prefs(c: Context) = c.getSharedPreferences("account", Context.MODE_PRIVATE)
    /** The secret, kept sealed on this phone (also used by the private account: one secret for keys, chat and memory). */
    fun keep(c: Context, secret: String) = remember(c, secret)
    private fun remember(c: Context, secret: String) { prefs(c).edit().putString("vsec", Store(c).seal(VaultCrypto.canon(secret))).apply() }
    fun forget(c: Context) { prefs(c).edit().remove("vsec").apply() }
    fun remembered(c: Context): String? = prefs(c).getString("vsec", null)?.let { Store(c).open(it) }?.ifEmpty { null }
}
