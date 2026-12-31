package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import org.json.JSONObject

/**
 * (1.18, «Subtítulos») The system's own file window, to pick a video or an audio file for subtitles (subtitles.js). It asks for no
 * permission: Android only gives Capri the one file you pick. Its sound is cut into pieces here (SubsAudio.kt) while this invisible
 * screen stays open (the file's access ends with it), and her page is told with «subs:ready» { name, chunks, seconds } or { error }.
 */
class SubsPickActivity : Activity() {
    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState != null) return // (turned or recreated while the window was open: the result still arrives)
        val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("video/*", "audio/*"))
        runCatching { startActivityForResult(pick, PICK) }.onFailure { done(JSONObject().put("error", "no picker")) }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        val uri = data?.data
        if (requestCode != PICK || resultCode != RESULT_OK || uri == null) return done(JSONObject().put("cancelled", true).put("chunks", 0))
        val app = applicationContext
        Thread {
            val result = runCatching { SubsAudio.decode(app, uri) }
                .onFailure { Diag.add("W", "subtitles: ${it.message}") }
                .getOrElse { JSONObject().put("error", "sound") }
            runOnUiThread { done(result) }
        }.start()
    }

    private fun done(result: JSONObject) {
        CapriService.current?.overlay?.emit("subs:ready", result.toString())
        finish()
    }

    companion object {
        private const val PICK = 41
    }
}
