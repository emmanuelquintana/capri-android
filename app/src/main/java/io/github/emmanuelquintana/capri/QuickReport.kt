package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Build
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast

/**
 * (1.18) «Reportar con un toque»: one tap prepares a bug report (the app's version, the phone, Android, memory, her
 * ears, the end of Capri's own log) with no chats and no keys, shows exactly what goes, and sends it only when you
 * press Enviar. Three ways in, the same dialog: a failed answer in the chat (waiting.js), the app closing unexpectedly
 * (asked once per crash, on start), and Ajustes › Reporte (kind "manual").
 *
 * The body is fixed: the kind (an allowlist, anything else is "other") and a short code (a lowercase word, or none).
 * It never takes free text. quickText() is the same rule as bugreport-core.js: change both together.
 */
object QuickReport {
    const val EXTRA_KIND = "quick_report"
    const val EXTRA_CODE = "quick_report_code"
    private const val PREF_CRASH = "reportAskedCrash"
    private val KINDS = setOf("key", "busy", "freebusy", "other", "ears", "crash", "manual")
    private val CODE = Regex("[a-z_0-9]{1,20}")
    @Volatile private var askedThisRun = false

    fun kindOf(kind: String): String = if (kind in KINDS) kind else "other"

    /** The fixed report body (the same words as bugreport-core.js's quickText). */
    fun quickText(kind: String, code: String): String {
        val c = if (CODE.matches(code)) " · código: $code" else ""
        return "[Reporte de un toque] tipo: ${kindOf(kind)}$c"
    }

    /** From the page (HostBridge «report:quick»): opens MainActivity, which shows the dialog (the overlay has no screen). */
    fun open(context: Context, kind: String, code: String) {
        context.startActivity(
            Intent(context, MainActivity::class.java)
                .putExtra(EXTRA_KIND, kindOf(kind))
                .putExtra(EXTRA_CODE, if (CODE.matches(code)) code else "")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        )
    }

    /** On app start, once per process (MainActivity, after the screen is up): asks about the newest crash, once. */
    fun askCrash(activity: Activity) {
        if (askedThisRun) return
        askedThisRun = true
        Threads.make {
            val line = pendingCrash(activity) ?: return@make
            markCrashAsked(activity, line) // stored whether she sends or not: never asked twice for the same crash
            activity.runOnUiThread { if (!activity.isFinishing) show(activity, "crash") }
        }.start()
    }

    /** The newest crash line of Capri's log, when it is not the one she was already asked about (null otherwise). */
    fun pendingCrash(context: Context): String? {
        val line = Diag.saved().lastOrNull { " crash in " in it } ?: return null
        val asked = context.getSharedPreferences("app", Context.MODE_PRIVATE).getString(PREF_CRASH, null)
        return if (asked == hash(line)) null else line
    }

    fun markCrashAsked(context: Context, line: String) {
        context.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putString(PREF_CRASH, hash(line)).apply()
    }

    private fun hash(line: String): String =
        java.security.MessageDigest.getInstance("SHA-256").digest(line.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it.toInt() and 0xff) }

    /**
     * The dialog, styled like the other popups (skinSteps): what goes, what doesn't, Enviar / Cancelar.
     * [kind] is one of the allowlist (else "other"); [code] a short word or "".
     */
    fun show(activity: Activity, kind: String, code: String = "") {
        val k = kindOf(kind)
        val c = if (CODE.matches(code)) code else ""
        val app = activity.applicationContext
        val ui = Ui(activity)
        val dialog = android.app.Dialog(activity)

        val memory = android.app.ActivityManager.MemoryInfo().also {
            app.getSystemService(android.app.ActivityManager::class.java)?.getMemoryInfo(it)
        }
        val ears = activity.getString(if (Ears.enabled(app)) R.string.quick_report_ears_on else R.string.quick_report_ears_off)
        // (the lines as they will be sent: cleaned of keys, e-mails and your name)
        val tail = Diag.all().takeLast(3).joinToString("\n") { Report.clean(app, it).take(120) }.ifEmpty { "—" }
        val includes = activity.getString(
            R.string.quick_report_includes,
            BuildConfig.VERSION_NAME,
            "${Build.MANUFACTURER} ${Build.MODEL}".take(80),
            Build.VERSION.RELEASE,
            "${memory.totalMem / 1_048_576} MB",
            ears,
            tail,
        )

        val state = ui.text("", 13f, Hud.PAPER_2, ui.mono).apply { visibility = View.GONE }
        lateinit var send: TextView
        send = ui.button(activity.getString(R.string.quick_report_send) + " ›", Ui.Kind.GREEN) {
            send.isEnabled = false
            send.alpha = 0.5f
            state.visibility = View.VISIBLE
            state.setTextColor(Hud.PAPER_2)
            state.text = activity.getString(R.string.quick_report_sending)
            val text = quickText(k, c)
            // the log runs logcat: on its own thread, never on the screen's
            Threads.make {
                val log = Diag.phoneLog(app, compact = true)
                Report.send(app, text, fullLog = log) { r ->
                    if (activity.isFinishing) return@send
                    Toast.makeText(app, activity.getString(when (r) {
                        "ok" -> R.string.report_ok
                        "rate" -> R.string.report_rate
                        "off" -> R.string.report_off
                        "net" -> R.string.report_net
                        else -> R.string.report_bad
                    }), Toast.LENGTH_LONG).show()
                    if (r == "ok") dialog.dismiss() else {
                        send.isEnabled = true
                        send.alpha = 1f
                        state.visibility = View.GONE
                    }
                }
            }.start()
        }

        val card = ui.card(Hud.MANE, Hud.CYAN).apply {
            addView(ui.label(activity.getString(R.string.quick_report_title), Hud.MANE))
            addView(ui.text(includes, 14f, Hud.PAPER, ui.body).apply { setLineSpacing(0f, 1.25f) }, ui.block(8))
            addView(ui.text(activity.getString(R.string.quick_report_excludes), 13f, Hud.PAPER_2, ui.body).apply { setLineSpacing(0f, 1.15f) }, ui.block(8))
            addView(state, ui.block(8))
            addView(send, ui.block(14))
            addView(ui.button(activity.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }, ui.block(8))
        }
        val pad = FrameLayout(activity).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((activity.resources.displayMetrics.widthPixels * 0.9).toInt(), android.view.ViewGroup.LayoutParams.WRAP_CONTENT)
        dialog.show()
    }
}
