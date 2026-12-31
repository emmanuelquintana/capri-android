package io.github.emmanuelquintana.capri

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.BatteryManager
import android.os.Build
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/**
 * (1.18, «Widgets a tu medida») The widgets you describe to Capri, drawn here without her WebView. JS (widgets-core.js)
 * sends each design as toNative() does (`widget:sync`); it is kept in SharedPreferences «custom_widgets», with the map
 * appWidgetId → designId and a pending pin (`widget:pin`, two minutes, for the widget the launcher is about to place).
 * Three providers, one per size (2x2, 4x2, 4x4), share the drawing below; their taps are CapriWidget.tap's.
 */
object CustomWidgets {
    private const val PREFS = "custom_widgets"
    private const val K_DESIGNS = "designs"   // JSON array of designs (toNative())
    private const val K_MAP = "map"           // JSON object: appWidgetId → designId
    private const val K_PENDING = "pending"   // JSON {id, until}: the design a pin placed, valid for two minutes
    private const val PIN_WINDOW_MS = 2 * 60_000L
    private const val TAP_BASE = 40           // CapriWidget.tap codes 40..239 (its own are 0..4, 11, 20..22)

    val SIZES = listOf("s", "m", "l")
    private val MAX_ROWS = mapOf("s" to 2, "m" to 3, "l" to 5)
    private val MAX_BUTTONS = mapOf("s" to 0, "m" to 2, "l" to 4)

    // house colors, when a design's color is missing or not a color
    private const val HOUSE_BG = "#13120D"
    private const val HOUSE_PANEL = "#1F1D16"
    private const val HOUSE_ACCENT = "#F6EC00"
    private const val HOUSE_TEXT = "#F2F1E8"
    private const val HOUSE_SUB = "#9A9789"

    private val ROW_IDS = intArrayOf(R.id.cw_r1, R.id.cw_r2, R.id.cw_r3, R.id.cw_r4, R.id.cw_r5)
    private val ROW_TEXT_IDS = intArrayOf(R.id.cw_r1t, R.id.cw_r2t, R.id.cw_r3t, R.id.cw_r4t, R.id.cw_r5t)
    private val ROW_CLOCK_IDS = intArrayOf(R.id.cw_r1c, R.id.cw_r2c, R.id.cw_r3c, R.id.cw_r4c, R.id.cw_r5c)
    private val BUTTON_IDS = intArrayOf(R.id.cw_b1, R.id.cw_b2, R.id.cw_b3, R.id.cw_b4)

    fun providerClass(size: String): Class<*> = when (size) {
        "m" -> CapriCustomM::class.java
        "l" -> CapriCustomL::class.java
        else -> CapriCustomS::class.java
    }

    /** The size of a provider's class name («io.…CapriCustomM» → "m"), or null for any other class. */
    fun sizeOfProvider(className: String?): String? = when {
        className == null -> null
        className.endsWith("CapriCustomS") -> "s"
        className.endsWith("CapriCustomM") -> "m"
        className.endsWith("CapriCustomL") -> "l"
        else -> null
    }

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun sizeOf(d: JSONObject) = d.optString("size")

    private fun designList(ctx: Context): List<JSONObject> {
        val arr = runCatching { JSONArray(prefs(ctx).getString(K_DESIGNS, "[]") ?: "[]") }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
    }

    private fun design(ctx: Context, id: String): JSONObject? =
        if (id.isEmpty()) null else designList(ctx).firstOrNull { it.optString("id") == id }

    /** The designs of one size (all of them when size is null), for the picker. */
    fun designsOf(ctx: Context, size: String?): List<JSONObject> =
        designList(ctx.applicationContext).filter { size == null || sizeOf(it) == size }

    private fun map(ctx: Context): JSONObject =
        runCatching { JSONObject(prefs(ctx).getString(K_MAP, "{}") ?: "{}") }.getOrDefault(JSONObject())

    private fun saveMap(ctx: Context, m: JSONObject) {
        prefs(ctx).edit().putString(K_MAP, m.toString()).apply()
    }

    /** The design id a pin placed and its deadline, or null when there is none or it has run out. */
    private fun pendingId(ctx: Context): String? {
        val p = runCatching { JSONObject(prefs(ctx).getString(K_PENDING, "") ?: "") }.getOrNull() ?: return null
        val id = p.optString("id")
        return if (id.isNotEmpty() && p.optLong("until", 0L) > System.currentTimeMillis()) id else null
    }

    /**
     * The pinned design for a widget of this size: a pin still valid (2 min) whose design has this size. [appWidgetId]
     * is the widget the launcher configures; it must be new (unmapped) or already show that design. Null otherwise.
     */
    @Synchronized
    fun pendingFor(ctx: Context, size: String?, appWidgetId: Int): String? {
        val app = ctx.applicationContext
        val id = pendingId(app) ?: return null
        val d = design(app, id) ?: return null
        if (size != null && sizeOf(d) != size) return null
        val mapped = map(app).optString(appWidgetId.toString(), "")
        return if (mapped.isEmpty() || mapped == id) id else null
    }

    /** Bind a widget to a design (the picker's choice) and redraw. */
    @Synchronized
    fun bind(ctx: Context, appWidgetId: Int, designId: String) {
        val app = ctx.applicationContext
        val m = map(app)
        m.put(appWidgetId.toString(), designId)
        saveMap(app, m)
        updateAll(app)
    }

    /** Her designs, as the page keeps them (toNative() each, at most 12). Redraws every custom widget. */
    @Synchronized
    fun sync(ctx: Context, designsJson: String) {
        val app = ctx.applicationContext
        val arr = runCatching { JSONArray(designsJson) }.getOrNull() ?: return
        val kept = JSONArray()
        for (i in 0 until minOf(arr.length(), 12)) {
            val d = arr.optJSONObject(i) ?: continue
            if (d.optString("id").isNotEmpty()) kept.put(d)
        }
        prefs(app).edit().putString(K_DESIGNS, kept.toString()).apply()
        updateAll(app)
    }

    /** How many of your widgets show each design: {designId: count}. */
    fun placed(ctx: Context): JSONObject {
        val app = ctx.applicationContext
        val counts = JSONObject()
        val manager = AppWidgetManager.getInstance(app) ?: return counts
        val m = map(app)
        for (size in SIZES) {
            for (id in idsOf(app, manager, size)) {
                val d = m.optString(id.toString(), "")
                if (d.isNotEmpty()) counts.put(d, counts.optInt(d, 0) + 1)
            }
        }
        return counts
    }

    /**
     * Asks the launcher to place a widget of this design's size (API 26+). {ok, supported, reason?}: supported is false
     * when this Android or launcher can't pin (JS then says how to add it by hand).
     */
    @Synchronized
    fun pin(ctx: Context, designId: String): JSONObject {
        val app = ctx.applicationContext
        val out = JSONObject()
        val d = design(app, designId) ?: return out.put("ok", false).put("supported", true).put("reason", "missing")
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return out.put("ok", false).put("supported", false).put("reason", "android")
        val manager = AppWidgetManager.getInstance(app) ?: return out.put("ok", false).put("supported", false).put("reason", "manager")
        if (!manager.isRequestPinAppWidgetSupported) return out.put("ok", false).put("supported", false).put("reason", "launcher")
        val until = System.currentTimeMillis() + PIN_WINDOW_MS
        prefs(app).edit().putString(K_PENDING, JSONObject().put("id", designId).put("until", until).toString()).apply()
        val ok = runCatching { manager.requestPinAppWidget(ComponentName(app, providerClass(sizeOf(d))), null, null) }.getOrDefault(false)
        if (!ok) prefs(app).edit().remove(K_PENDING).apply()
        return out.put("ok", ok).put("supported", true)
    }

    /** Forgets a design (the page deleted it). Widgets that showed it say «Diseño borrado, toca para elegir». */
    @Synchronized
    fun remove(ctx: Context, designId: String) {
        val app = ctx.applicationContext
        val kept = JSONArray()
        for (d in designList(app)) if (d.optString("id") != designId) kept.put(d)
        prefs(app).edit().putString(K_DESIGNS, kept.toString()).apply()
        if (pendingId(app) == designId) prefs(app).edit().remove(K_PENDING).apply()
        updateAll(app)
    }

    /** The launcher removed these widgets: forget their designs. */
    @Synchronized
    fun forget(ctx: Context, ids: IntArray) {
        val app = ctx.applicationContext
        val m = map(app)
        for (id in ids) m.remove(id.toString())
        saveMap(app, m)
    }

    /** Redraws every custom widget (CapriWidget.update's chain, and after each change). */
    fun updateAll(ctx: Context) {
        val app = ctx.applicationContext
        val manager = AppWidgetManager.getInstance(app) ?: return
        for (size in SIZES) {
            val ids = idsOf(app, manager, size)
            if (ids.isNotEmpty()) draw(app, manager, ids, size)
        }
    }

    /** onUpdate of one provider: its ids, redrawn. */
    fun drawIds(ctx: Context, ids: IntArray, size: String) {
        val app = ctx.applicationContext
        val manager = AppWidgetManager.getInstance(app) ?: return
        if (ids.isNotEmpty()) draw(app, manager, ids, size)
    }

    private fun idsOf(app: Context, manager: AppWidgetManager, size: String): IntArray =
        runCatching { manager.getAppWidgetIds(ComponentName(app, providerClass(size))) }.getOrNull() ?: IntArray(0)

    private fun draw(app: Context, manager: AppWidgetManager, ids: IntArray, size: String) {
        for (id in ids) {
            val (design, mapped) = resolve(app, id, size)
            val v = build(app, id, size, design, mapped)
            runCatching { manager.updateAppWidget(id, v) }
        }
    }

    /**
     * The design of a widget. A widget with no mapping yet (just placed) takes the pending pin of its size, else the
     * first design of its size, and keeps it. Returns (design, whether the widget is mapped to a design id).
     */
    @Synchronized
    private fun resolve(app: Context, id: Int, size: String): Pair<JSONObject?, Boolean> {
        val m = map(app)
        val key = id.toString()
        if (m.has(key)) return design(app, m.optString(key)) to true
        val pinned = pendingId(app)?.let { design(app, it) }?.takeIf { sizeOf(it) == size }
        val chosen = pinned ?: designList(app).firstOrNull { sizeOf(it) == size } ?: return null to false
        m.put(key, chosen.optString("id"))
        saveMap(app, m)
        return chosen to true
    }

    private fun layoutFor(size: String): Int = when (size) {
        "m" -> R.layout.widget_custom_m
        "l" -> R.layout.widget_custom_l
        else -> R.layout.widget_custom_s
    }

    /** A tap code unique per widget and slot (slots 0..3 buttons, 4 the whole widget). */
    private fun tapCode(appWidgetId: Int, slot: Int) = TAP_BASE + (appWidgetId % 40) * 5 + slot

    private fun color(s: String?, fallback: String): Int {
        val parsed = s?.let { runCatching { Color.parseColor(it) }.getOrNull() }
        return parsed ?: Color.parseColor(fallback)
    }

    private fun build(app: Context, appWidgetId: Int, size: String, design: JSONObject?, mapped: Boolean): RemoteViews {
        val ctx = Lang.wrap(app)
        val on = CapriService.running
        val v = RemoteViews(app.packageName, layoutFor(size))
        val maxRows = MAX_ROWS[size] ?: 0
        val maxButtons = MAX_BUTTONS[size] ?: 0
        val locale = ctx.resources.configuration.locales[0]

        if (design == null) {
            // no design yet, or the one it showed was deleted: a message on the first row, a tap opens the picker
            val msg = ctx.getString(if (mapped) R.string.widget_custom_deleted else R.string.widget_custom_empty)
            v.setViewVisibility(R.id.cw_face, View.GONE)
            v.setTextViewText(R.id.cw_title, ctx.getString(R.string.widget_label))
            v.setTextColor(R.id.cw_title, Color.parseColor(HOUSE_ACCENT))
            v.setInt(R.id.cw_bg, "setColorFilter", Color.parseColor(HOUSE_BG))
            v.setInt(R.id.cw_border, "setColorFilter", Color.parseColor(HOUSE_ACCENT))
            for (i in 0 until maxRows) {
                if (i > 0) { v.setViewVisibility(ROW_IDS[i], View.GONE); continue }
                v.setViewVisibility(ROW_IDS[i], View.VISIBLE)
                v.setInt(ROW_IDS[i], "setBackgroundColor", Color.parseColor(HOUSE_PANEL))
                v.setViewVisibility(ROW_TEXT_IDS[i], View.VISIBLE)
                v.setViewVisibility(ROW_CLOCK_IDS[i], View.GONE)
                v.setTextViewText(ROW_TEXT_IDS[i], msg)
                v.setTextColor(ROW_TEXT_IDS[i], Color.parseColor(HOUSE_TEXT))
            }
            for (i in 0 until maxButtons) v.setViewVisibility(BUTTON_IDS[i], View.GONE)
            v.setOnClickPendingIntent(R.id.cw_root, pickerIntent(app, appWidgetId))
            return v
        }

        val bg = color(design.optString("bg"), HOUSE_BG)
        val panel = color(design.optString("panel"), HOUSE_PANEL)
        val accent = color(design.optString("accent"), HOUSE_ACCENT)
        val text = color(design.optString("text"), HOUSE_TEXT)
        val sub = color(design.optString("sub"), HOUSE_SUB)

        v.setInt(R.id.cw_bg, "setColorFilter", bg)
        v.setInt(R.id.cw_border, "setColorFilter", accent)
        v.setTextViewText(R.id.cw_title, design.optString("name"))
        v.setTextColor(R.id.cw_title, accent)
        if (design.optBoolean("face", false)) {
            faceBitmap(app, on, 144)?.let { v.setImageViewBitmap(R.id.cw_face, it) }
        } else {
            v.setViewVisibility(R.id.cw_face, View.GONE)
        }

        val rows = design.optJSONArray("rows") ?: JSONArray()
        for (i in 0 until maxRows) {
            if (i >= rows.length()) { v.setViewVisibility(ROW_IDS[i], View.GONE); continue }
            val spec = rows.opt(i)
            val module = if (spec is JSONObject) spec.optString("m") else spec.toString()
            val typed = if (spec is JSONObject) spec.optString("text") else ""
            v.setViewVisibility(ROW_IDS[i], View.VISIBLE)
            v.setInt(ROW_IDS[i], "setBackgroundColor", panel)
            val textId = ROW_TEXT_IDS[i]
            val clockId = ROW_CLOCK_IDS[i]
            when (module) {
                "clock" -> {
                    // TextClock follows the phone's 12/24 h setting by itself
                    v.setViewVisibility(textId, View.GONE)
                    v.setViewVisibility(clockId, View.VISIBLE)
                    v.setCharSequence(clockId, "setFormat12Hour", "h:mm")
                    v.setCharSequence(clockId, "setFormat24Hour", "HH:mm")
                    v.setTextViewTextSize(clockId, TypedValue.COMPLEX_UNIT_SP, if (size == "l") 26f else 20f)
                    v.setTextColor(clockId, text)
                }
                "date" -> {
                    val pattern = android.text.format.DateFormat.getBestDateTimePattern(locale, "EEEE d MMMM")
                    v.setViewVisibility(textId, View.GONE)
                    v.setViewVisibility(clockId, View.VISIBLE)
                    v.setCharSequence(clockId, "setFormat12Hour", pattern)
                    v.setCharSequence(clockId, "setFormat24Hour", pattern)
                    v.setTextViewTextSize(clockId, TypedValue.COMPLEX_UNIT_SP, 12f)
                    v.setTextColor(clockId, sub)
                }
                else -> {
                    v.setViewVisibility(textId, View.VISIBLE)
                    v.setViewVisibility(clockId, View.GONE)
                    v.setTextViewTextSize(textId, TypedValue.COMPLEX_UNIT_SP, if (size == "l") 15f else 12f)
                    v.setTextViewText(textId, rowText(app, ctx, module, typed, on))
                    v.setTextColor(textId, if (module == "status") statusColor(on) else text)
                }
            }
        }

        val buttons = design.optJSONArray("buttons") ?: JSONArray()
        for (i in 0 until maxButtons) {
            val btn = BUTTON_IDS[i]
            val b = buttonOf(ctx, buttons.optString(i), on)
            if (b == null) { v.setViewVisibility(btn, View.GONE); continue }
            v.setViewVisibility(btn, View.VISIBLE)
            v.setTextViewText(btn, b.first)
            v.setInt(btn, "setBackgroundColor", accent)
            v.setTextColor(btn, bg)
            v.setOnClickPendingIntent(btn, CapriWidget.tap(app, b.second, tapCode(appWidgetId, i)))
        }

        v.setOnClickPendingIntent(R.id.cw_root, CapriWidget.tap(app, "app", tapCode(appWidgetId, 4)))
        return v
    }

    private fun statusColor(on: Boolean): Int = if (on) Color.rgb(54, 255, 122) else Color.rgb(255, 32, 82)

    /** The text of a module row (clock and date are TextClocks, set in build). */
    private fun rowText(app: Context, ctx: Context, module: String, typed: String, on: Boolean): String = when (module) {
        "battery" -> {
            val battery = app.getSystemService(BatteryManager::class.java)?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
            if (battery in 0..100) "⚡ $battery %" else ""
        }
        "next" -> nextClass(ctx) ?: ctx.getString(R.string.widget_day_free)
        "line" -> herLine(ctx)
        "status" -> ctx.getString(if (on) R.string.widget_on else R.string.widget_off)
        "text" -> typed
        else -> ""
    }

    /** The button's label and the tap it sends (the same taps as her widget's). */
    private fun buttonOf(ctx: Context, what: String, on: Boolean): Pair<String, String>? = when (what) {
        "talk" -> ctx.getString(if (on) R.string.widget_talk else R.string.widget_start) to (if (on) "chat" else "start")
        "look" -> ctx.getString(R.string.widget_look) to "look"
        "dress" -> ctx.getString(R.string.widget_dress) to "dress"
        "app" -> ctx.getString(R.string.widget_app) to "app"
        else -> null
    }

    private fun pickerIntent(app: Context, appWidgetId: Int): PendingIntent = PendingIntent.getActivity(
        app, 1000 + appWidgetId % 1000,
        Intent(app, WidgetPickActivity::class.java)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    private fun faceBitmap(context: Context, on: Boolean, size: Int): Bitmap? {
        val name = if (on) "capri-face.png" else "face-calm.png"
        return runCatching { context.assets.open("capri/assets/capri/$name").use { BitmapFactory.decodeStream(it) } }.getOrNull()
            ?.let { Bitmap.createScaledBitmap(it, size, size, true) }
    }

    /** One of her lines, a different one each half hour (the same as MoreWidgets' herLine). */
    private fun herLine(ctx: Context): String {
        val lines = ctx.resources.getStringArray(R.array.widget_lines)
        if (lines.isEmpty()) return ""
        return lines[((System.currentTimeMillis() / 1_800_000L) % lines.size).toInt()]
    }

    /** "Next: Mate · today 10:00" (copied from CapriDayWidget.nextClass; that file stays as it was). */
    private fun nextClass(ctx: Context): String? {
        val lessons = Agenda.lessons(ctx)
        if (lessons.isEmpty()) return null
        val now = Calendar.getInstance()
        for (ahead in 0..7) {
            val d = (now.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, ahead) }
            val dow = d.get(Calendar.DAY_OF_WEEK)
            val todays = lessons.filter { dow in it.days }.sortedBy { it.h * 60 + it.m }
            val next = todays.firstOrNull { ahead > 0 || it.h * 60 + it.m > now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE) } ?: continue
            d.set(Calendar.HOUR_OF_DAY, next.h); d.set(Calendar.MINUTE, next.m)
            val time = android.text.format.DateFormat.getTimeFormat(ctx).format(d.time)
            val whenText = when (ahead) {
                0 -> ctx.getString(R.string.widget_day_today)
                1 -> ctx.getString(R.string.widget_day_tomorrow)
                else -> java.text.DateFormatSymbols(ctx.resources.configuration.locales[0]).weekdays[dow]
            }
            return ctx.getString(R.string.widget_day_next, Agenda.label(ctx, next), "$whenText $time")
        }
        return null
    }
}

/** Base of the three providers: onUpdate draws the widgets of its size, onDeleted forgets them. */
abstract class CustomProvider(private val size: String) : AppWidgetProvider() {
    override fun onUpdate(context: android.content.Context, manager: AppWidgetManager, ids: IntArray) =
        CustomWidgets.drawIds(context, ids, size)

    override fun onDeleted(context: android.content.Context, ids: IntArray) = CustomWidgets.forget(context, ids)
}

/** Widget a tu medida, 2x2 */
class CapriCustomS : CustomProvider("s")

/** Widget a tu medida, 4x2 */
class CapriCustomM : CustomProvider("m")

/** Widget a tu medida, 4x4 */
class CapriCustomL : CustomProvider("l")
