package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import org.json.JSONObject

/**
 * "Capri" in the menu that opens when you select text in any app (1.17.0): fix it, translate it, summarize it or answer it.
 * The text goes only to her page (selection.js), which shows it and asks what to do. Her AI sees it only after you pick a button there.
 * No permission is needed. With Capri off, this opens the app instead and the text is not kept.
 */
class ProcessTextActivity : Activity() {
    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = intent?.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString().orEmpty().take(8000)
        val overlay = CapriService.current?.overlay
        if (overlay != null && text.isNotBlank()) {
            overlay.emit("selection:text", JSONObject().put("text", text).toString())
        } else {
            startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        finish()
    }
}
