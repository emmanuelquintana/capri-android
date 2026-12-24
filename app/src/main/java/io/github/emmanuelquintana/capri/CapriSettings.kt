package io.github.emmanuelquintana.capri

import android.content.Context
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * What the app's screens set for her: what she calls you, and who answers her (her AI). While
 * she's on, her page owns her settings, so they go to it (host.js `settings:apply`); while she's
 * off, straight into config.json, the way her page would have saved them.
 */
object CapriSettings {
    data class Provider(val id: String, val name: String, val url: String, val keyPage: String)

    /** The services that take a key, as her setup offers them (Groq, Gemini and NVIDIA are free). */
    val KEYED = listOf(
        Provider("groq", "Groq", "https://api.groq.com/openai/v1", "https://console.groq.com/keys"),
        Provider("gemini", "Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "https://aistudio.google.com/apikey"),
        Provider("nvidia", "NVIDIA", "https://integrate.api.nvidia.com/v1", "https://build.nvidia.com/settings/api-keys"),
        Provider("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", "https://openrouter.ai/keys"),
        Provider("openai", "OpenAI", "https://api.openai.com/v1", "https://platform.openai.com/api-keys"),
        Provider("mistral", "Mistral", "https://api.mistral.ai/v1", "https://console.mistral.ai/api-keys"),
        Provider("anthropic", "Claude (Anthropic)", "https://api.anthropic.com/v1", "https://console.anthropic.com/settings/keys"),
        Provider("deepseek", "DeepSeek", "https://api.deepseek.com/v1", "https://platform.deepseek.com/api_keys"),
    )

    /** The services with models that see pictures (her look at your screen picks one of those). */
    val SEES = setOf("gemini", "openai", "groq", "openrouter", "mistral", "nvidia", "anthropic")

    fun name(context: Context): String = Store(context).configString("userName") ?: ""
    fun provider(context: Context): String = Store(context).configString("provider") ?: "pollinations"
    fun ollamaHost(context: Context): String = Store(context).configString("ollamaHost") ?: ""

    /** (Emma: "que Capri deje de abrir su app a cada rato") on by default: she never brings her app to the front by herself.
     *  Only when you open it, tap one of her notifications, or ask for something that needs it right now (a permission).
     *  Off: the automatic ones may come back (still at most once every 30 minutes). Saved with the rest of her settings. */
    fun quietApp(context: Context): Boolean = Store(context).configFlag("quietApp", true)

    /** A key for this service already saved and readable (the welcome again: no need to paste it twice). */
    fun hasKey(context: Context, provider: String): Boolean = runCatching {
        val saved = savedKey(context, provider)
        saved.isNotEmpty() && Store(context).canOpen(saved)
    }.getOrDefault(false)

    /** A key is saved for this service, but it can't be read on this phone any more (the Keystore lost it): paste it again. */
    fun keyLost(context: Context, provider: String): Boolean = runCatching {
        val saved = savedKey(context, provider)
        saved.isNotEmpty() && !Store(context).canOpen(saved)
    }.getOrDefault(false)

    /** The value as saved in config.json (sealed), "" if none. */
    private fun savedKey(context: Context, provider: String): String =
        JSONObject(Store(context).read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys")?.optString(provider).orEmpty()

    /** (1.12.0, Emma: "no se ve mi clave ni que tengo registrada una de Gemini… debería verse como ofuscada") the keys
     *  saved for this service, hidden but recognizable: "AIza••••••k3Qx". */
    fun maskedKeys(context: Context, provider: String): List<String> = runCatching {
        val store = Store(context)
        val saved = JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys")?.optString(provider).orEmpty()
        if (saved.isEmpty()) emptyList() else store.open(saved).split(Regex("[\\s,;]+")).filter { it.isNotBlank() }.map { k ->
            if (k.length <= 10) "••••••" else k.take(4) + "••••••" + k.takeLast(4)
        }
    }.getOrDefault(emptyList())

    /** (1.12.0) forget the keys saved for this service. */
    fun forgetKeys(context: Context, provider: String) {
        val store = Store(context)
        val cfg = runCatching { JSONObject(store.read(Store.CONFIG) ?: "{}") }.getOrElse { JSONObject() }
        cfg.optJSONObject("apiKeys")?.remove(provider)
        if (cfg.optString("provider") == provider) cfg.put("provider", "pollinations")
        store.write(Store.CONFIG, cfg.toString())
        val live = JSONObject().put("forgetKey", provider).toString()
        CapriService.current?.let { if (it.pageReady) it.overlay?.emit("settings:apply", live) else it.queueSettings(live) }
    }

    /** (1.12.0, Emma: "por cada API key… un selector de modelos") the model you picked for this service, "" = she chooses. */
    fun model(context: Context, provider: String): String = runCatching {
        JSONObject(Store(context).read(Store.CONFIG) ?: "{}").optJSONObject("models")?.optString(provider).orEmpty()
    }.getOrDefault("")

    fun setModel(context: Context, provider: String, model: String) {
        apply(context, JSONObject().put("models", JSONObject().put(provider, model))) { cfg ->
            cfg.put("models", (cfg.optJSONObject("models") ?: JSONObject()).put(provider, model))
        }
    }

    private val NOT_CHAT = Regex("whisper|tts|speech|audio|transcri|guard|embed|moderation|image|imagen|dall|search|orpheus|playai|safeguard|rerank|reward|retriever|nvclip|parse|detector|calibration|riva|translate|deplot|diffusion|clip|ocr|\\baqa\\b|antigravity|computer-use|native-audio|-live|robotics|learnlm", RegexOption.IGNORE_CASE)

    /** The service's models to chat with, asked with your first saved key. Null if it couldn't tell. Network. */
    fun models(context: Context, provider: String): List<String>? = runCatching {
        val p = KEYED.firstOrNull { it.id == provider } ?: return null
        val store = Store(context)
        val sealed = JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys")?.optString(provider).orEmpty()
        val key = store.open(sealed).split(Regex("[\\s,;]+")).firstOrNull { it.isNotBlank() } ?: return null
        val c = URL("${p.url}/models").openConnection() as HttpURLConnection
        c.connectTimeout = 8000
        c.readTimeout = 12000
        c.setRequestProperty("User-Agent", "Capri-Android")
        c.setRequestProperty("Authorization", "Bearer $key")
        if (p.id == "anthropic") { c.setRequestProperty("x-api-key", key); c.setRequestProperty("anthropic-version", "2023-06-01") }
        val text = try { if (c.responseCode !in 200..299) return null; c.inputStream.bufferedReader().readText() } finally { c.disconnect() }
        val o = JSONObject(text)
        val arr = o.optJSONArray("data") ?: o.optJSONArray("models") ?: return null
        (0 until arr.length()).mapNotNull { i -> arr.optJSONObject(i)?.let { it.optString("id").ifEmpty { it.optString("name") } }?.ifEmpty { null } }
            .filter { !NOT_CHAT.containsMatchIn(it) }.distinct().sortedBy { it.removePrefix("models/").lowercase() }
    }.getOrNull()

    /** Back to a service whose key is already saved: nothing to check again. */
    fun useSaved(context: Context, provider: String) {
        apply(context, JSONObject().put("provider", provider)) { it.put("provider", provider) }
    }

    fun setName(context: Context, name: String) {
        val clean = name.trim().take(24)
        apply(context, JSONObject().put("userName", clean)) { it.put("userName", clean) }
    }

    /**
     * Her AI: checked first (a key that works, an Ollama that answers), then saved. Returns null
     * when it's set, or why not. Network: not on the main thread.
     */
    fun setAi(context: Context, provider: String, key: String = "", address: String = ""): String? {
        when (provider) {
            "pollinations" -> Unit
            "ollama" -> {
                val host = ollama(address) ?: return "?"
                val ok = runCatching { get("$host/api/tags", null) }.getOrElse { return it.message ?: "offline" }
                if (ok !in 200..299) return "HTTP $ok"
                apply(context, JSONObject().put("provider", "ollama").put("url", host)) { it.put("provider", "ollama").put("ollamaHost", host) }
                return null
            }
            else -> {
                val p = KEYED.firstOrNull { it.id == provider } ?: return "?"
                // (1.11.8, Emma) several keys pasted together (commas, spaces or lines): each checked, the good
                // ones kept in that order, and when one runs out of quota her page goes on with the next
                val all = key.split(Regex("[\\s,;]+")).map { it.trim() }.filter { it.isNotEmpty() }.distinct().take(8)
                if (all.isEmpty()) return "?"
                var why: String? = null
                val good = all.filter { one ->
                    val ok = runCatching { get("${p.url}/models", one) }.getOrElse { why = why ?: (it.message ?: "offline"); return@filter false }
                    when {
                        ok == 401 || ok == 403 -> { why = why ?: "badkey"; false }
                        ok !in 200..299 -> { why = why ?: "HTTP $ok"; false }
                        provider == "nvidia" && nvidiaKeyBad(p.url, one) -> { why = why ?: "badkey"; false }
                        else -> true
                    }
                }
                if (good.isEmpty()) return why ?: "badkey"
                // (the keys you saved before for it stay, after the new ones: one more key is one more to go on with)
                val store = Store(context)
                val before = runCatching {
                    val saved = JSONObject(store.read(Store.CONFIG) ?: "{}").optJSONObject("apiKeys")?.optString(provider).orEmpty()
                    if (saved.isEmpty()) emptyList() else store.open(saved).split(Regex("[\\s,;]+")).filter { it.isNotBlank() }
                }.getOrDefault(emptyList())
                val k = (good + before).distinct().take(8).joinToString(",")
                val sealed = runCatching { store.seal(k) }.getOrElse { return it.message ?: "Keystore" }
                apply(context, JSONObject().put("provider", provider).put("key", k)) { cfg ->
                    val keys = cfg.optJSONObject("apiKeys") ?: JSONObject()
                    cfg.put("provider", provider).put("apiKeys", keys.put(provider, sealed))
                }
                return null
            }
        }
        apply(context, JSONObject().put("provider", provider)) { it.put("provider", provider) }
        return null
    }

    /** (1.17) Keys brought back from your account (Vault.kt), already sealed to this phone: to her page if she's on, and into config.json. */
    fun restoreKeys(context: Context, sealed: Map<String, String>) {
        if (sealed.isEmpty()) return
        val live = JSONObject().put("restoreKeys", JSONObject().also { o -> sealed.forEach { (k, v) -> o.put(k, v) } })
        apply(context, live) { cfg ->
            val keys = cfg.optJSONObject("apiKeys") ?: JSONObject().also { cfg.put("apiKeys", it) }
            sealed.forEach { (k, v) -> keys.put(k, v) }
        }
    }

    /** One of her settings (size, ghost, lively): to her page if she's on, else into config.json. */
    fun set(context: Context, key: String, value: Any) {
        apply(context, JSONObject().put(key, value)) { it.put(key, value) }
    }

    /** Her look from the app's Vestuario screen: on her now if she's on (as `wardrobeLook`, since `look` there
     *  means "look at my screen"), else into config.json's `look`. */
    fun setLook(context: Context, look: JSONObject) {
        apply(context, JSONObject().put("wardrobeLook", look)) { it.put("look", look) }
    }

    /** What she remembers about you from her chats (memory.js), as she noted it down. */
    fun facts(context: Context): List<String> {
        val store = Store(context)
        val stamp = store.stamp(Store.MEMORY) // (kept while memory.json stays the same: the app's screen asks often)
        factsRead?.takeIf { it.first == stamp }?.let { return it.second }
        val list = runCatching {
            val arr = JSONObject(store.read(Store.MEMORY) ?: "{}").optJSONArray("facts")
            if (arr == null) emptyList() else (0 until arr.length()).mapNotNull { arr.optString(it).ifEmpty { null } }
        }.getOrDefault(emptyList())
        factsRead = stamp to list
        return list
    }
    @Volatile private var factsRead: Pair<Long, List<String>>? = null

    /** One of those forgotten, or all of them (null). To her page if she's on, else into memory.json. */
    fun forget(context: Context, fact: String?) {
        val service = CapriService.current
        if (service != null && service.pageReady) {
            val live = if (fact == null) JSONObject().put("forgetFacts", true) else JSONObject().put("forgetFact", fact)
            service.overlay?.emit("settings:apply", live.toString())
            return
        }
        val store = Store(context)
        val mem = runCatching { JSONObject(store.read(Store.MEMORY) ?: "{}") }.getOrElse { JSONObject() }
        val left = org.json.JSONArray()
        if (fact != null) facts(context).filter { it != fact }.forEach { left.put(it) }
        mem.put("facts", left)
        // (1.17) what you forget doesn't come back from her AI: it goes on the list of what's not true any more
        val gone = mem.optJSONArray("gone")?.let { g -> (0 until g.length()).mapNotNull { g.optString(it).ifEmpty { null } } } ?: emptyList()
        val forgotten = if (fact != null) listOf(fact) else facts(context)
        mem.put("gone", org.json.JSONArray((gone + forgotten).takeLast(40)))
        val mine = mem.optJSONArray("mine")?.let { m -> (0 until m.length()).mapNotNull { m.optString(it).ifEmpty { null } } } ?: emptyList()
        mem.put("mine", org.json.JSONArray(if (fact == null) emptyList<String>() else mine.filter { it != fact }))
        if (fact == null) {
            mem.remove("last")
            // what you'd talked about so far isn't noted down again
            val history = mem.optJSONArray("history")
            val said = history?.optJSONObject(history.length() - 1)?.optString("content").orEmpty()
            if (said.isNotEmpty()) mem.put("seen", said.take(200))
        }
        store.write(Store.MEMORY, mem.toString())
    }

    /** (1.17) A note you wrote by hand, or one of hers you corrected: kept as you wrote it, and the old one never comes back. */
    fun editFact(context: Context, old: String?, text: String) {
        val line = text.replace(Regex("\\s+"), " ").trim().take(160)
        if (line.length < 3 || line == old) return
        val service = CapriService.current
        if (service != null && service.pageReady) {
            val live = if (old == null) JSONObject().put("addFact", line) else JSONObject().put("editFact", JSONObject().put("from", old).put("to", line))
            service.overlay?.emit("settings:apply", live.toString())
            return
        }
        val store = Store(context)
        val mem = runCatching { JSONObject(store.read(Store.MEMORY) ?: "{}") }.getOrElse { JSONObject() }
        fun list(key: String) = mem.optJSONArray(key)?.let { a -> (0 until a.length()).mapNotNull { a.optString(it).ifEmpty { null } } } ?: emptyList()
        fun arr(items: List<String>) = org.json.JSONArray().also { a -> items.forEach { a.put(it) } }
        val facts = listOf(line) + list("facts").filter { it != old && it != line }
        mem.put("facts", arr(facts.take(60)))
        mem.put("mine", arr((listOf(line) + list("mine").filter { it != old && it != line }).take(60)))
        mem.put("gone", arr((list("gone").filter { it != line } + listOfNotNull(old)).takeLast(40)))
        store.write(Store.MEMORY, mem.toString())
    }

    /** Something only she can do right now (look at your screen): false if she isn't on. */
    fun tell(live: JSONObject): Boolean {
        val service = CapriService.current ?: return false
        if (!service.pageReady) return false
        service.overlay?.emit("settings:apply", live.toString())
        return true
    }

    /** Local HTTP keeps Ollama's default port. A remote Ollama needs an HTTPS endpoint. */
    fun ollama(address: String): String? {
        val value = address.trim()
        val hasScheme = "://" in value
        val url = runCatching { URL(if (hasScheme) value else "http://$value") }.getOrNull() ?: return null
        if (url.protocol != "https" && url.protocol != "http") return null
        if (url.host.isEmpty() || url.userInfo != null || url.query != null || url.ref != null || url.path.trim('/').isNotEmpty()) return null
        val port = if (!hasScheme && url.port == -1) ":11434" else if (url.port != -1) ":${url.port}" else ""
        return "${url.protocol}://${url.host}$port"
    }

    /**
     * NVIDIA lists its models to anyone, so a key is tried with a one-word question to one of its
     * chat models. True only when NVIDIA says no to the key (not when it can't tell).
     */
    private fun nvidiaKeyBad(url: String, key: String): Boolean {
        if (!key.startsWith("nvapi-")) return true
        val names = runCatching {
            val c = URL("$url/models").openConnection() as HttpURLConnection
            c.connectTimeout = 8000
            c.readTimeout = 10000
            try {
                val data = JSONObject(c.inputStream.bufferedReader().readText()).optJSONArray("data") ?: return false
                (0 until data.length()).mapNotNull { data.optJSONObject(it)?.optString("id") }
            } finally { c.disconnect() }
        }.getOrElse { return false }
        val model = NVIDIA_TRY.firstNotNullOfOrNull { re -> names.firstOrNull { re.containsMatchIn(it) } } ?: return false
        return runCatching {
            val c = URL("$url/chat/completions").openConnection() as HttpURLConnection
            c.connectTimeout = 8000
            c.readTimeout = 20000
            c.requestMethod = "POST"
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.setRequestProperty("Authorization", "Bearer $key")
            val body = JSONObject().put("model", model).put("max_tokens", 1)
                .put("messages", org.json.JSONArray().put(JSONObject().put("role", "user").put("content", "hi")))
            try {
                c.outputStream.use { it.write(body.toString().toByteArray()) }
                c.responseCode == 401 || c.responseCode == 403
            } finally { c.disconnect() }
        }.getOrDefault(false)
    }

    private val NVIDIA_TRY = listOf("deepseek-v[\\d.]+-flash", "glm-[\\d.]+-flash", "gemma-4", "kimi-k2", "llama-3\\.1-nemotron-70b").map { Regex(it) }

    private fun get(url: String, key: String?): Int {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 8000
        c.readTimeout = 10000
        c.setRequestProperty("User-Agent", "Capri-Android")
        if (key != null) {
            c.setRequestProperty("Authorization", "Bearer $key")
            // (1.13.0) Claude's API (Anthropic) asks for its own key header and version
            if (url.startsWith("https://api.anthropic.com/")) { c.setRequestProperty("x-api-key", key); c.setRequestProperty("anthropic-version", "2023-06-01") }
        }
        return try { c.responseCode } finally { c.disconnect() }
    }

    /** To her page if it's up, else into config.json (merged, keeping everything else). */
    private fun apply(context: Context, live: JSONObject, saved: (JSONObject) -> Unit) {
        val service = CapriService.current
        if (service != null && service.pageReady) {
            // (her page is up: it applies this now, and it's saved to config.json below too, so a key connected
            // here survives even if her page dies before it saves)
            service.overlay?.emit("settings:apply", live.toString())
        } else if (service != null) {
            // (1.12.2, Emma: "cuando conectas la API… se empieza a desconfigurar la app") her page starting (or starting
            // again after a hiccup) may already hold its old copy of config.json and save it over this: it gets it too
            // once it's up
            service.queueSettings(live.toString())
        }
        val store = Store(context)
        val cfg = runCatching { JSONObject(store.read(Store.CONFIG) ?: "{}") }.getOrElse { JSONObject() }
        saved(cfg)
        store.write(Store.CONFIG, cfg.toString())
    }
}
