package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.Context
import android.graphics.drawable.ColorDrawable
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.LinearLayout
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/**
 * "Noticias y avances" in Novedades: Emma's announcements and roadmap, from the website's API.
 * Fetched on a background thread, shown on the main one; the last good answer is kept in
 * SharedPreferences ('capri_news') for when there's no network.
 */
object NewsFeed {
    private const val ENDPOINT = "https://capri-web-sdkn.vercel.app/api/noticias"
    private const val PREFS = "capri_news"
    private const val KEY_JSON = "json"
    private const val KEY_AT = "at" // when the last attempt was made
    private const val TIMEOUT_MS = 8000
    private const val MAX_ITEMS = 8
    private const val MIN_GAP_MS = 10L * 60L * 1000L
    private const val FOLD_CHARS = 160 // (1.16.1) a text longer than this folds to FOLD_LINES lines
    private const val FOLD_LINES = 4
    private const val PHOTO_MAX_BYTES = 8 * 1024 * 1024 // (1.16.1) was 4 MB
    private const val PHOTO_AGENT = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36"

    private val main = Handler(Looper.getMainLooper())
    @Volatile private var inFlight = false

    /** One announcement. kind is "news" or "roadmap"; progress is 0..100 or null. */
    data class Item(
        val kind: String,
        val title: String,
        val text: String?,
        val date: String?,
        val version: String?,
        val progress: Int?,
        val eta: String?,
        val image: String? = null, // (1.15.12) https URL of the photo, if the news has one
    )

    /** The app's language for the feed: one of Lang.LANGS, English otherwise. */
    fun lang(context: Context): String = Lang.current(context).takeIf { it in Lang.LANGS } ?: "en"

    /**
     * Fills [box] with the feed. Loads from the network at most once per 10 minutes (unless [force]);
     * before the first answer shows the loading line, then the entries, the cached ones, or the empty line.
     * [onDone] runs once the box shows what it will (the campanita counts from it).
     */
    fun show(activity: Activity, ui: Ui, box: LinearLayout, force: Boolean = false, onDone: () -> Unit = {}) {
        if (activity.isFinishing || activity.isDestroyed) return
        if (inFlight) return
        val prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val age = System.currentTimeMillis() - prefs.getLong(KEY_AT, 0L)
        // (1.15.11) with nothing to show the gap is a minute, not ten: a news item published just now must come
        val gap = if (cached(prefs).isEmpty()) 60_000L else MIN_GAP_MS
        val recent = age in 0L until gap
        if (!force && recent) {
            if (box.childCount == 0) render(activity, ui, box, cached(prefs))
            onDone()
            return
        }
        inFlight = true
        if (box.childCount == 0) render(activity, ui, box, null) // loading
        val code = lang(activity)
        val now = System.currentTimeMillis()
        Thread {
            val raw = runCatching { fetch(code) }.getOrNull()
            val items = raw?.let { runCatching { parse(it) }.getOrNull() }
            // (1.15.11, Emma: «ya publiqué una noticia y no aparece») a failed look doesn't count as made, so it's tried again
            val edit = prefs.edit()
            if (raw != null && items != null) edit.putLong(KEY_AT, now).putString(KEY_JSON, raw)
            edit.apply()
            main.post {
                inFlight = false
                if (activity.isFinishing || activity.isDestroyed) return@post
                render(activity, ui, box, items ?: cached(prefs))
                onDone()
            }
        }.start()
    }

    /**
     * (1.15.7) For the background watch (NewsWatch.kt): loads the feed now, on the calling thread (never the main one),
     * keeps it like [show] does and returns it, or null when there's no network.
     */
    fun refresh(context: Context): List<Item>? {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = runCatching { fetch(lang(context)) }.getOrNull() ?: return null
        val items = runCatching { parse(raw) }.getOrNull() ?: return null
        prefs.edit().putLong(KEY_AT, System.currentTimeMillis()).putString(KEY_JSON, raw).apply()
        return items
    }

    private fun fetch(lang: String): String {
        val conn = URL("$ENDPOINT?lang=$lang&t=${System.currentTimeMillis() / 1000}") /* (1.15.11) &t=: the website's CDN kept the answer for minutes */.openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = TIMEOUT_MS
            conn.readTimeout = TIMEOUT_MS
            conn.requestMethod = "GET"
            conn.setRequestProperty("Accept", "application/json")
            if (conn.responseCode !in 200..299) throw IOException("HTTP ${conn.responseCode}")
            return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    /** {"noticias":[{id,kind,title,text,date,image,version,progress,eta}]}; at most MAX_ITEMS. */
    fun parse(json: String): List<Item> {
        val arr = JSONObject(json).optJSONArray("noticias") ?: return emptyList()
        val out = ArrayList<Item>()
        for (i in 0 until arr.length()) {
            if (out.size >= MAX_ITEMS) break
            val o = arr.optJSONObject(i) ?: continue
            val title = str(o, "title") ?: continue
            out.add(
                Item(
                    kind = if (str(o, "kind") == "roadmap") "roadmap" else "news",
                    title = title,
                    text = str(o, "text"),
                    date = str(o, "date")?.take(10), // the day of the ISO date
                    version = str(o, "version"),
                    progress = o.optInt("progress", -1).takeIf { it in 0..100 },
                    eta = str(o, "eta"),
                    image = str(o, "image")?.takeIf { it.startsWith("https://") },
                )
            )
        }
        return out
    }

    /** A string field, trimmed; null when it's missing, JSON null or blank. */
    private fun str(o: JSONObject, key: String): String? =
        if (o.isNull(key)) null else o.optString(key).trim().takeIf { it.isNotEmpty() }

    private fun cached(prefs: android.content.SharedPreferences): List<Item> =
        runCatching { prefs.getString(KEY_JSON, null)?.let { parse(it) } }.getOrNull() ?: emptyList()

    /** (1.15.11) true once the feed has loaded successfully at least once (the campanita learns what was there only then). */
    fun loadedOnce(context: Context): Boolean = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_JSON, null) != null

    /** The feed as last loaded (the cached one when there's no network), for the campanita to count what's unseen. */
    fun items(context: Context): List<Item> = cached(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE))

    /** [items] null is the loading line. */
    private fun render(activity: Activity, ui: Ui, box: LinearLayout, items: List<Item>?) {
        box.removeAllViews()
        when {
            items == null -> box.addView(ui.text(activity.getString(R.string.news_feed_loading), 12f, Hud.PAPER_3, ui.mono))
            items.isEmpty() -> box.addView(ui.text(activity.getString(R.string.news_feed_empty), 13f, Hud.PAPER_2, ui.body))
            else -> for ((i, item) in items.withIndex()) {
                box.addView(entry(activity, ui, item), ui.block(if (i == 0) 0 else 10))
            }
        }
    }

    private fun entry(activity: Activity, ui: Ui, n: Item): View {
        val roadmap = n.kind == "roadmap"
        val color = if (roadmap) Hud.GREEN else Hud.YELLOW
        val card = ui.card(color)
        card.addView(ui.text(n.title, 15f, color, ui.head).apply { setLineSpacing(0f, 1.1f) })
        n.date?.let { card.addView(ui.text(it, 11f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.08f }, ui.block(4)) }
        n.version?.let { card.addView(ui.text("v$it", 11f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.08f }, ui.block(2)) }
        n.image?.let { url -> addPhoto(activity, ui, card, url) }
        // (1.16.1, Emma: «no puedo abrir las noticias») a long text folds to a few lines; the arrow or a tap on the card
        // (no photo) opens it in full, and a card with a photo opens the photo full screen
        val text = n.text
        var folded = text != null && text.length > FOLD_CHARS
        val body = ui.text(text.orEmpty(), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }
        val arrow = ui.text("", 14f, Hud.CYAN, ui.mono).apply {
            setPadding(0, ui.dpi(2), ui.dpi(12), ui.dpi(4))
            isClickable = true
        }
        fun unfold() {
            body.maxLines = if (folded) FOLD_LINES else Int.MAX_VALUE
            body.ellipsize = if (folded) android.text.TextUtils.TruncateAt.END else null
            arrow.text = if (folded) "▸" else "▾"
        }
        fun flip() {
            folded = !folded
            unfold()
        }
        unfold()
        arrow.setOnClickListener { flip() }
        if (text != null) card.addView(body, ui.block(6))
        if (text != null && text.length > FOLD_CHARS) card.addView(arrow, ui.block(0))
        card.setOnClickListener {
            val url = n.image
            if (url != null) openPhoto(activity, url) else if (text != null && text.length > FOLD_CHARS) flip()
        }
        n.progress?.let { p ->
            // a thin bar: the green part weighted by the progress, the rest ink
            val bar = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                background = ColorDrawable(Hud.INK_2)
            }
            bar.addView(View(activity).apply { setBackgroundColor(Hud.GREEN) },
                LinearLayout.LayoutParams(0, ui.dpi(4), p.toFloat()))
            bar.addView(View(activity), LinearLayout.LayoutParams(0, ui.dpi(4), (100 - p).toFloat()))
            card.addView(bar, ui.block(8))
        }
        val line = listOfNotNull(n.progress?.let { "$it%" }, n.eta).joinToString("  ·  ")
        if (line.isNotEmpty()) card.addView(ui.text(line, 11f, Hud.PAPER_3, ui.mono).apply { letterSpacing = 0.08f }, ui.block(4))
        return card
    }

    // (1.15.12, Emma: «no aparece la foto que subí con la URL») the news' photo, loaded on a background thread (https only,
    // at most 8 MB, shrunk while decoding) and kept for the session
    private val photos = HashMap<String, android.graphics.Bitmap>()

    private fun addPhoto(activity: Activity, ui: Ui, card: LinearLayout, url: String) {
        // (1.16.1, Emma: «las imágenes no se ven») the preview shows at once (downloaded in the background, max 180dp);
        // the toggle folds it and stays visible even when the download fails: then a line says so, and a tap retries
        var open = true
        var loading = false
        val view = android.widget.ImageView(activity).apply {
            adjustViewBounds = true
            scaleType = android.widget.ImageView.ScaleType.FIT_CENTER
            maxHeight = ui.dpi(180)
            contentDescription = null
            isClickable = true
            setOnClickListener { openPhoto(activity, url) }
        }
        val error = ui.text(activity.getString(R.string.news_photo_error), 12f, Hud.PAPER_3, ui.mono).apply {
            letterSpacing = 0.08f
            isClickable = true
            setPadding(0, ui.dpi(4), 0, ui.dpi(4))
            visibility = View.GONE
        }
        val toggle = ui.text("", 12f, Hud.CYAN, ui.mono).apply {
            letterSpacing = 0.08f
            isClickable = true
            setPadding(0, ui.dpi(6), 0, ui.dpi(6))
        }
        fun render() {
            toggle.text = (if (open) "▾ " else "▸ ") + activity.getString(if (open) R.string.news_photo_hide else R.string.news_photo_show).uppercase()
            view.visibility = if (open) View.VISIBLE else View.GONE
            if (!open) error.visibility = View.GONE
        }
        fun load() {
            if (loading || view.drawable != null) return
            val have = photos[url]
            if (have != null) {
                view.setImageBitmap(have)
                error.visibility = View.GONE
                return
            }
            loading = true
            error.visibility = View.GONE
            Thread {
                val bmp = runCatching { download(url) }.getOrNull()
                main.post {
                    loading = false
                    if (activity.isFinishing || activity.isDestroyed) return@post
                    if (bmp == null) {
                        error.visibility = if (open) View.VISIBLE else View.GONE
                        return@post
                    }
                    photos[url] = bmp
                    view.setImageBitmap(bmp)
                }
            }.start()
        }
        toggle.setOnClickListener {
            open = !open
            render()
            if (open) load()
        }
        error.setOnClickListener { load() }
        render()
        card.addView(toggle, ui.block(4))
        card.addView(view, ui.block(2))
        card.addView(error, ui.block(2))
        load()
    }

    /** The photo at full size: from the session's copy, or downloaded first (a tap anywhere on it closes it). */
    private fun openPhoto(activity: Activity, url: String) {
        photos[url]?.let { fullScreen(activity, it); return }
        Thread {
            val bmp = runCatching { download(url) }.getOrNull()
            main.post {
                if (bmp == null || activity.isFinishing || activity.isDestroyed) return@post
                photos[url] = bmp
                fullScreen(activity, bmp)
            }
        }.start()
    }

    /** The photo at full size over the app (a tap anywhere closes it). */
    private fun fullScreen(activity: Activity, bmp: android.graphics.Bitmap) {
        if (activity.isFinishing || activity.isDestroyed) return
        val dialog = android.app.Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        val img = android.widget.ImageView(activity).apply {
            setImageBitmap(bmp)
            scaleType = android.widget.ImageView.ScaleType.FIT_CENTER
            setBackgroundColor(android.graphics.Color.BLACK)
            isClickable = true
            setOnClickListener { dialog.dismiss() }
        }
        dialog.setContentView(img)
        dialog.show()
    }

    /**
     * (1.16.1, Emma: «no se ven las imágenes») https only; the redirects are followed by hand (HttpURLConnection doesn't go
     * from http to https by itself), with a browser's User-Agent and Accept, since some image hosts refuse the bare client.
     */
    private fun download(url: String): android.graphics.Bitmap? {
        var target = url
        var conn: HttpURLConnection? = null
        var hops = 0
        try {
            while (true) {
                conn?.disconnect()
                val c = URL(target).openConnection() as HttpURLConnection
                conn = c
                c.connectTimeout = TIMEOUT_MS
                c.readTimeout = TIMEOUT_MS
                c.instanceFollowRedirects = false
                c.setRequestProperty("User-Agent", PHOTO_AGENT)
                c.setRequestProperty("Accept", "image/*")
                val code = c.responseCode
                if (code in 300..399) {
                    if (++hops > 4) return null
                    val next = c.getHeaderField("Location") ?: return null
                    target = URL(URL(target), next).toString()
                    if (!target.startsWith("https://")) return null
                    continue
                }
                if (code !in 200..299) return null
                val bytes = c.inputStream.use { it.readBytes() }
                if (bytes.size > PHOTO_MAX_BYTES) return null
                val bounds = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
                android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                var sample = 1
                while (bounds.outWidth / sample > 1400) sample *= 2
                return android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample })
            }
        } finally {
            conn?.disconnect()
        }
    }
}
