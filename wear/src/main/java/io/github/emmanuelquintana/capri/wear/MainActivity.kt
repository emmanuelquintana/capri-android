package io.github.emmanuelquintana.capri.wear

import android.Manifest
import android.app.Activity
import android.app.RemoteInput
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognizerIntent
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.wear.input.RemoteInputIntentHelper
import com.google.android.gms.wearable.Node
import com.google.android.gms.wearable.Wearable
import java.util.Locale

/**
 * (1.18, layer 2 + the face) The watch's screen IS Capri's face: tap it to talk (dictation, or the text entry when the
 * watch has no dictation). Her status and answer sit under it; below, the functions page (the phrases as buttons, the
 * music row, «Escribir»). What you say goes to Capri on the phone; her answer comes back here with her face.
 * Plain Views, texts from resources.
 */
class MainActivity : Activity(), WearInbox.Listener {
    private val main = Handler(Looper.getMainLooper())
    // (internal, not private: the debug-only demo hook in src/debug sets screen states for the store shots)
    internal lateinit var scroll: ScrollView
    private lateinit var face: ImageView
    internal lateinit var status: TextView
    internal lateinit var answer: TextView
    internal lateinit var functions: View
    private lateinit var overlay: ScrollView
    private lateinit var fullAnswer: TextView
    private var ready = false
    internal var thinking = false
    // the drawable on screen (0 before the first face) and the one the last request asked for
    private var faceId = 0
    private var wantedFaceId = 0

    // a question with no answer in a minute: the phone may be off or Capri may be
    private val timeout = Runnable {
        thinking = false
        showFace(SAD)
        status.text = getString(R.string.status_timeout)
    }
    // no «ready» from the phone shortly after hello: it doesn't have Capri on (Ajustes › Reloj)
    private val setupHint = Runnable {
        if (!ready && !thinking) status.text = getString(R.string.status_setup)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        scroll = findViewById(R.id.scroll)
        face = findViewById(R.id.face)
        status = findViewById(R.id.status)
        answer = findViewById(R.id.answer)
        functions = findViewById(R.id.page_functions)
        overlay = findViewById(R.id.overlay)
        fullAnswer = findViewById(R.id.full_answer)

        // the first page is the whole round screen: Capri's face fills most of it
        val w = resources.displayMetrics.widthPixels
        val h = resources.displayMetrics.heightPixels
        val d = (minOf(w, h) * 0.8f).toInt()
        // (1.18) at least the whole screen, but never a fixed height: with one, her answer under the face was cut off and never seen
        findViewById<View>(R.id.page_face).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
            minimumHeight = h
        }
        face.layoutParams = LinearLayout.LayoutParams(d, d)
        showFace(GRIN, animate = false)

        face.setOnClickListener { listen() }
        answer.setOnClickListener { showFull() }
        overlay.setOnClickListener { overlay.visibility = View.GONE }
        findViewById<View>(R.id.more_functions).setOnClickListener { scroll.smoothScrollTo(0, functions.top) }
        findViewById<View>(R.id.type_chip).setOnClickListener { typeText() }

        // the functions: each sends its phrase exactly as if it had been dictated
        findViewById<View>(R.id.fn_today).setOnClickListener { ask(getString(R.string.fn_today_say)) }
        findViewById<View>(R.id.fn_reminders).setOnClickListener { ask(getString(R.string.fn_reminders_say)) }
        findViewById<View>(R.id.fn_shopping).setOnClickListener { ask(getString(R.string.fn_shopping_say)) }
        findViewById<View>(R.id.fn_plan).setOnClickListener { ask(getString(R.string.fn_plan_say)) }
        findViewById<View>(R.id.fn_missed).setOnClickListener { ask(getString(R.string.fn_missed_say)) }

        // the music: the phone toggles play and pause
        findViewById<View>(R.id.music_prev).setOnClickListener { music(MUSIC_PREVIOUS) }
        findViewById<View>(R.id.music_toggle).setOnClickListener { music(MUSIC_TOGGLE) }
        findViewById<View>(R.id.music_next).setOnClickListener { music(MUSIC_NEXT) }

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }
        autoListen(intent)
    }

    // the tile's button, when the app is already open (singleTask)
    override fun onNewIntent(newIntent: Intent) {
        super.onNewIntent(newIntent)
        setIntent(newIntent)
        autoListen(newIntent)
    }

    /** Opened from the tile's «Talk» button: the dictation starts at once, once (the extra is taken away). */
    private fun autoListen(i: Intent?) {
        val launch = i ?: return
        if (!launch.hasExtra(EXTRA_AUTO_LISTEN)) return
        launch.removeExtra(EXTRA_AUTO_LISTEN)
        listen()
    }

    override fun onResume() {
        super.onResume()
        WearInbox.listener = this
        hello()
    }

    override fun onPause() {
        super.onPause()
        WearInbox.listener = null
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        super.onDestroy()
    }

    override fun onBackPressed() {
        if (overlay.visibility == View.VISIBLE) overlay.visibility = View.GONE else super.onBackPressed()
    }

    /**
     * Shows a face. The name is FaceMap's (smug, look, ...; unknown or null is the grin). A change fades the old face out
     * and the new one in, 75 ms each (150 ms in all).
     */
    internal fun showFace(name: String?, animate: Boolean = true) {
        val id = resources.getIdentifier(FaceMap.resName(name), "drawable", packageName)
        if (id == 0 || id == wantedFaceId) return
        wantedFaceId = id
        face.animate().cancel()
        if (!animate || faceId == 0) {
            face.setImageResource(id)
            face.alpha = 1f
            faceId = id
            return
        }
        face.animate().alpha(0f).setDuration(75L).withEndAction {
            face.setImageResource(wantedFaceId)
            faceId = wantedFaceId
            face.animate().alpha(1f).setDuration(75L).start()
        }.start()
    }

    /** Asks the phone (every connected one) whether Capri is on: it answers «/capri/ready». */
    private fun hello() {
        ready = false
        status.text = getString(R.string.status_looking)
        main.removeCallbacks(setupHint)
        withNodes { nodes ->
            if (nodes.isEmpty()) {
                noPhone()
            } else {
                nodes.forEach { send(it, PATH_HELLO, ByteArray(0)) }
                main.postDelayed(setupHint, 4000L)
            }
        }
    }

    /** The watch's own dictation (the recognizer app shows its screen; Android 11+ deprecates the call, it still works). */
    @Suppress("DEPRECATION")
    private fun listen() {
        showFace(LOOK)
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            .putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.talk_prompt))
        try {
            startActivityForResult(intent, REQ_SPEECH)
        } catch (e: ActivityNotFoundException) {
            // some Samsung watches have no dictation app for this: the text entry screen of the watch instead
            typeText()
        }
    }

    /** The watch's text entry screen (RemoteInput): the fallback of the dictation, and the «Escribir» chip. */
    @Suppress("DEPRECATION")
    private fun typeText() {
        val inputs = listOf(RemoteInput.Builder(KEY_TEXT).setLabel(getString(R.string.type_prompt)).build())
        val intent = RemoteInputIntentHelper.createActionRemoteInputIntent()
        RemoteInputIntentHelper.putRemoteInputsExtra(intent, inputs)
        try {
            startActivityForResult(intent, REQ_TEXT)
        } catch (e: ActivityNotFoundException) {
            status.text = getString(R.string.status_no_speech)
            if (!thinking) showFace(GRIN)
        }
    }

    @Suppress("DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        val said: String? = when (requestCode) {
            REQ_SPEECH -> if (resultCode == RESULT_OK) data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null
            REQ_TEXT -> if (resultCode == RESULT_OK && data != null) RemoteInput.getResultsFromIntent(data)?.getCharSequence(KEY_TEXT)?.toString() else null
            else -> return
        }
        val text = said?.trim().orEmpty()
        if (text.isNotEmpty()) ask(text) else if (!thinking) showFace(GRIN)
    }

    private fun ask(text: String) {
        thinking = true
        main.removeCallbacks(setupHint)
        main.removeCallbacks(timeout)
        main.postDelayed(timeout, 60_000L)
        showFace(THINKING)
        status.text = getString(R.string.status_thinking)
        scroll.smoothScrollTo(0, 0)
        withNodes { nodes ->
            if (nodes.isEmpty()) noPhone()
            else nodes.forEach { send(it, PATH_ASK, text.toByteArray(Charsets.UTF_8)) }
        }
    }

    /** A music button: the payload is previous, toggle or next (the phone does the rest). */
    private fun music(payload: String) {
        withNodes { nodes ->
            if (nodes.isEmpty()) noPhone()
            else nodes.forEach { send(it, PATH_MUSIC, payload.toByteArray(Charsets.UTF_8)) }
        }
    }

    /** The full answer over the face, when the short one is tapped; a tap closes it. */
    private fun showFull() {
        if (answer.text.isNullOrEmpty()) return
        fullAnswer.text = answer.text
        overlay.scrollTo(0, 0)
        overlay.visibility = View.VISIBLE
    }

    // WearInbox.Listener (on the main thread)
    override fun onReady() {
        ready = true
        main.removeCallbacks(setupHint)
        if (!thinking) status.text = getString(R.string.status_ready)
    }

    override fun onReply(text: String, face: String) {
        thinking = false
        main.removeCallbacks(timeout)
        answer.text = text
        showFace(face)
        status.text = getString(R.string.status_ready)
        // bring her answer into view (the face above it stays partly visible)
        scroll.post { scroll.smoothScrollTo(0, maxOf(0, answer.bottom + 12 - resources.displayMetrics.heightPixels * 22 / 25)) }
    }

    private fun noPhone() {
        thinking = false
        main.removeCallbacks(timeout)
        main.removeCallbacks(setupHint)
        showFace(SLEEPY)
        status.text = getString(R.string.status_no_phone)
    }

    /** The phones and watches connected now. Every Wearable call is guarded: a watch without Google services must not crash. */
    private fun withNodes(then: (List<Node>) -> Unit) {
        runCatching {
            Wearable.getNodeClient(this).connectedNodes
                .addOnSuccessListener { then(it) }
                .addOnFailureListener { noPhone() }
        }.onFailure { noPhone() }
    }

    private fun send(node: Node, path: String, data: ByteArray) {
        runCatching { Wearable.getMessageClient(this).sendMessage(node.id, path, data) }
    }

    companion object {
        private const val REQ_SPEECH = 41
        private const val REQ_TEXT = 42
        // the key of the text entry's result
        private const val KEY_TEXT = "q"
        /** The tile's launch extra: start the dictation right away (set by CapriTileService). */
        const val EXTRA_AUTO_LISTEN = "auto_listen"
        private const val PATH_HELLO = "/capri/hello"
        private const val PATH_ASK = "/capri/ask"
        private const val PATH_MUSIC = "/capri/music"
        private const val MUSIC_PREVIOUS = "previous"
        private const val MUSIC_TOGGLE = "toggle"
        private const val MUSIC_NEXT = "next"
        // the faces of the watch's own states (FaceMap names)
        private const val GRIN = "grin"
        private const val LOOK = "look"
        private const val THINKING = "thinking"
        private const val SAD = "sad"
        private const val SLEEPY = "sleepy"
    }
}
