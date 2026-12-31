package io.github.emmanuelquintana.capri.wear

import android.app.Activity
import android.app.Application
import android.content.BroadcastReceiver
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.os.Bundle

/**
 * DEBUG BUILDS ONLY (src/debug): lets the store-shot script put the watch app in a state without a phone:
 *   adb shell am broadcast -a io.github.emmanuelquintana.capri.wear.DEMO --es s ready|listening|thinking|reply|scroll [--es text ..] [--es face ..] [--ei y ..]
 * It starts with the app (a provider) and only calls the real screens' own code. Release builds do not contain it.
 */
class DemoProvider : ContentProvider() {
    private var current: MainActivity? = null

    override fun onCreate(): Boolean {
        val ctx = context ?: return false
        (ctx.applicationContext as Application).registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityResumed(a: Activity) { if (a is MainActivity) current = a }
            override fun onActivityPaused(a: Activity) { if (a === current) current = null }
            override fun onActivityCreated(a: Activity, b: Bundle?) {}
            override fun onActivityStarted(a: Activity) {}
            override fun onActivityStopped(a: Activity) {}
            override fun onActivitySaveInstanceState(a: Activity, b: Bundle) {}
            override fun onActivityDestroyed(a: Activity) {}
        })
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                val a = current ?: return
                val text = i.getStringExtra("text").orEmpty()
                when (i.getStringExtra("s")) {
                    "ready" -> { a.thinking = false; a.answer.text = ""; a.showFace("grin"); a.status.text = a.getString(R.string.status_ready) }
                    "listening" -> { a.thinking = false; a.showFace("look"); a.status.text = a.getString(R.string.talk_prompt) }
                    "thinking" -> { a.thinking = true; a.showFace("thinking"); a.status.text = a.getString(R.string.status_thinking) }
                    "reply" -> { a.thinking = false; a.answer.text = text; a.showFace(i.getStringExtra("face")); a.status.text = a.getString(R.string.status_ready); a.scroll.post { a.scroll.smoothScrollTo(0, maxOf(0, a.answer.bottom + 12 - a.resources.displayMetrics.heightPixels * 22 / 25)) } }
                    "scroll" -> a.scroll.scrollTo(0, if (i.hasExtra("end")) maxOf(0, a.scroll.getChildAt(0).height - a.scroll.height - i.getIntExtra("end", 0)) else if (i.hasExtra("abs")) i.getIntExtra("abs", 0) else a.functions.top + i.getIntExtra("y", 0))
                }
            }
        }
        val f = IntentFilter("io.github.emmanuelquintana.capri.wear.DEMO")
        if (Build.VERSION.SDK_INT >= 33) ctx.registerReceiver(receiver, f, Context.RECEIVER_EXPORTED) else ctx.registerReceiver(receiver, f)
        return true
    }

    override fun query(u: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?): Cursor? = null
    override fun getType(u: Uri): String? = null
    override fun insert(u: Uri, v: ContentValues?): Uri? = null
    override fun delete(u: Uri, s: String?, a: Array<String>?): Int = 0
    override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<String>?): Int = 0
}
