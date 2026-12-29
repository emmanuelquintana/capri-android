package io.github.emmanuelquintana.capri.wear

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognizerIntent
import android.widget.Button
import android.widget.TextView
import com.google.android.gms.wearable.Node
import com.google.android.gms.wearable.Wearable
import java.util.Locale

/**
 * (1.18, layer 2: «Capri en tu reloj») The watch's screen: a round «Hablar con Capri» button. What you say (the
 * watch's own dictation) goes to Capri on the phone; her answer comes back here. Plain Views, texts from resources.
 */
class MainActivity : Activity(), WearInbox.Listener {
    private val main = Handler(Looper.getMainLooper())
    private lateinit var status: TextView
    private lateinit var answer: TextView
    private var ready = false
    private var thinking = false

    // a question with no answer in a minute: the phone may be off or Capri may be
    private val timeout = Runnable {
        thinking = false
        status.text = getString(R.string.status_timeout)
    }
    // no «ready» from the phone shortly after hello: it doesn't have Capri on (Ajustes › Reloj)
    private val setupHint = Runnable {
        if (!ready && !thinking) status.text = getString(R.string.status_setup)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        status = findViewById(R.id.status)
        answer = findViewById(R.id.answer)
        val talk = findViewById<Button>(R.id.talk)
        talk.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#0E7C8A"))
        }
        talk.setOnClickListener { listen() }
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
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            .putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.talk_prompt))
        runCatching { startActivityForResult(intent, REQ_SPEECH) }
            .onFailure { status.text = getString(R.string.status_no_speech) }
    }

    @Suppress("DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_SPEECH || resultCode != RESULT_OK) return
        val best = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.trim().orEmpty()
        if (best.isNotEmpty()) ask(best)
    }

    private fun ask(text: String) {
        thinking = true
        main.removeCallbacks(setupHint)
        main.removeCallbacks(timeout)
        main.postDelayed(timeout, 60_000L)
        status.text = getString(R.string.status_thinking)
        withNodes { nodes ->
            if (nodes.isEmpty()) noPhone()
            else nodes.forEach { send(it, PATH_ASK, text.toByteArray(Charsets.UTF_8)) }
        }
    }

    // WearInbox.Listener (on the main thread)
    override fun onReady() {
        ready = true
        main.removeCallbacks(setupHint)
        if (!thinking) status.text = getString(R.string.status_ready)
    }

    override fun onReply(text: String) {
        thinking = false
        main.removeCallbacks(timeout)
        answer.text = text
        status.text = getString(R.string.status_ready)
    }

    private fun noPhone() {
        thinking = false
        main.removeCallbacks(timeout)
        main.removeCallbacks(setupHint)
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
        /** The tile's launch extra: start the dictation right away (set by CapriTileService). */
        const val EXTRA_AUTO_LISTEN = "auto_listen"
        private const val PATH_HELLO = "/capri/hello"
        private const val PATH_ASK = "/capri/ask"
    }
}
