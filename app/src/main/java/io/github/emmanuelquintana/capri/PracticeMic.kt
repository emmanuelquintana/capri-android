package io.github.emmanuelquintana.capri

import android.content.Context
import android.os.Handler
import android.os.Looper

/**
 * (1.18, «Practicar idiomas») the mic of a practice session: she talks in the language you are learning, so her ears listen in
 * that language (Ears.practiceLang) while she waits for your answer, for [ms] at most (her page asks again after each turn).
 * Like CarMode: it owns the conversation only if it was off, never takes over a call or a dictation, and lets go at once with 0.
 * Nothing said is kept here; the language is cleared whenever the conversation ends.
 */
internal object PracticeMic {
    private const val LISTEN_MAX_MS = 60_000L

    private val main by lazy { Handler(Looper.getMainLooper()) }
    private var appCtx: Context? = null
    private var ownedConversation = false

    private val releaseLater = Runnable { appCtx?.let { releaseNow(it) } }

    /** Keeps her ears on for [ms] in [lang] (a locale such as "en-US"; blank = the app's own). 0 = let it go now. */
    fun listenFor(ctx: Context, ms: Long, lang: String) {
        val app = ctx.applicationContext
        appCtx = app
        onMain {
            if (ms <= 0L) {
                releaseNow(app)
            } else {
                if (!Ears.conversation) {
                    Ears.setConversation(app, true)
                    ownedConversation = Ears.conversation
                }
                // a call or a dictation holds the mic: it isn't ours, and its language stays as it is
                if (ownedConversation) {
                    val picked = lang.takeIf { it.isNotBlank() }
                    if (Ears.practiceLang != picked) {
                        Ears.practiceLang = picked
                        CapriService.current?.ears?.restartPassive()
                    }
                    main.removeCallbacks(releaseLater)
                    main.postDelayed(releaseLater, ms.coerceAtMost(LISTEN_MAX_MS))
                }
            }
        }
    }

    private fun releaseNow(app: Context) {
        main.removeCallbacks(releaseLater)
        val had = Ears.practiceLang != null
        Ears.practiceLang = null
        if (ownedConversation) {
            ownedConversation = false
            Ears.setConversation(app, false)
        }
        if (had) CapriService.current?.ears?.restartPassive()
    }

    private fun onMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) block() else main.post { block() }
    }
}
