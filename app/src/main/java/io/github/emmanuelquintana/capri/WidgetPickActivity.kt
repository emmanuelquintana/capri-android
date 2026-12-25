package io.github.emmanuelquintana.capri

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/**
 * (1.18, «Widget a tu medida») The configure screen of CapriCustomS/M/L (android:configure): it asks which of your
 * designs this widget shows. A pin that just placed it (CustomWidgets.pin, two minutes) binds it without a screen.
 * Without designs of its size it says so (Capri's words) and cancels. Also opened by a tap on a widget whose design
 * was deleted. Not for other apps: only the launcher and this app start it.
 */
class WidgetPickActivity : Activity() {
    private var appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // the framework wants CANCELED first: a back press or a crash leaves the widget unbound (and the launcher drops it)
        setResult(RESULT_CANCELED)
        appWidgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()

        val size = runCatching {
            AppWidgetManager.getInstance(this)?.getAppWidgetInfo(appWidgetId)?.provider?.className
        }.getOrNull()?.let { CustomWidgets.sizeOfProvider(it) }

        // a pin that just placed this widget: bind it, no screen
        CustomWidgets.pendingFor(this, size, appWidgetId)?.let { return choose(it) }

        val designs = CustomWidgets.designsOf(this, size)
        if (designs.isEmpty()) {
            Toast.makeText(this, R.string.widget_custom_empty, Toast.LENGTH_LONG).show()
            return finish()
        }

        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Hud.INK)
            setPadding(dp(18), dp(16), dp(18), dp(18))
        }
        list.addView(TextView(this).apply {
            text = getString(R.string.widget_custom_pick)
            setTextColor(Hud.YELLOW)
            setTypeface(Typeface.MONOSPACE, Typeface.BOLD)
            textSize = 15f
        }, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        for (d in designs) {
            val id = d.optString("id")
            val accent = runCatching { Color.parseColor(d.optString("accent")) }.getOrDefault(Hud.CYAN)
            list.addView(TextView(this).apply {
                text = d.optString("name")
                setTextColor(accent)
                setBackgroundColor(Hud.LINE)
                setPadding(dp(14), dp(14), dp(14), dp(14))
                textSize = 15f
                setOnClickListener { choose(id) }
            }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(10) })
        }
        setContentView(ScrollView(this).apply { addView(list) })
    }

    /** Binds this widget to a design and returns OK: the launcher keeps the widget. */
    private fun choose(designId: String) {
        CustomWidgets.bind(this, appWidgetId, designId)
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId))
        finish()
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()
}
