package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.widget.Toast

/**
 * "Compartir → Enviar a mi compu" (1.17.0): a photo, a file, a link or a text from any app, to your paired PC (Link.kt).
 * The entry only exists in Android's share sheet while a PC is paired (Link.refreshShareEntry); with none it is hidden.
 * The app that shared lets us read the file only while this screen is open, so it is read at once; nothing is kept here.
 */
class LinkShareActivity : Activity() {
    override fun attachBaseContext(newBase: Context) = super.attachBaseContext(Lang.wrap(newBase))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val app = applicationContext
        if (!Link.paired(app)) {
            Toast.makeText(this, R.string.link_share_notpaired, Toast.LENGTH_LONG).show()
            Link.refreshShareEntry(app)
            finish()
            return
        }
        val text = listOfNotNull(intent?.getStringExtra(Intent.EXTRA_SUBJECT), intent?.getStringExtra(Intent.EXTRA_TEXT)).joinToString("\n").trim()
        @Suppress("DEPRECATION")
        val uri = if (Build.VERSION.SDK_INT >= 33) intent?.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else intent?.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
        if (uri == null && text.isEmpty()) {
            finish()
            return
        }
        Toast.makeText(this, R.string.link_share_sending, Toast.LENGTH_SHORT).show()
        val resolver = contentResolver
        Threads.make {
            try {
                val pc = if (uri != null) {
                    val name = runCatching {
                        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
                    }.getOrNull() ?: uri.lastPathSegment ?: "archivo"
                    val bytes = resolver.openInputStream(uri)?.use { input ->
                        // never more than the limit in memory: a bigger file is refused before it is all read
                        val out = java.io.ByteArrayOutputStream()
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            if (out.size() > 25 * 1024 * 1024) throw Link.Failure("too-big")
                        }
                        out.toByteArray()
                    } ?: throw Link.Failure("unreadable")
                    Link.send(app, "file", name, bytes)
                } else {
                    val kind = if ((text.startsWith("http://") || text.startsWith("https://")) && text.none { it.isWhitespace() }) "link" else "text"
                    Link.send(app, kind, "", text.toByteArray())
                }
                Link.toast(app, app.getString(R.string.link_share_sent, pc))
            } catch (e: Exception) {
                val why = (e as? Link.Failure)?.code ?: "other"
                Link.toast(app, app.getString(if (why == "not-found") R.string.link_share_notfound else R.string.link_share_failed))
            }
        }.start()
        finish()
    }
}
