package io.github.emmanuelquintana.capri

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.graphics.Path
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import org.json.JSONObject
import java.text.Normalizer

/**
 * Capri using your phone for you (1.10.0, Emma: "controlar el celular"). "Capri, ve atrás", "ve al
 * inicio", "abre las notificaciones", "baja", "toca Ajustes", "escribe aquí hola". Only through
 * Android's Accessibility, which you turn on yourself (Ajustes › Capri usa tu celular); off, she
 * says how. She only acts when you ask, one thing each time, and:
 * - never inside a bank or payments app (GameWatch.looksLikeBank), nor on the lock screen;
 * - never types into a password field;
 * - reads the screen only at that moment, to find what you named, and keeps nothing.
 * Her page asks through HostBridge "control:do"; what went wrong comes back as "control:miss".
 */
class ControlService : AccessibilityService() {
    private val main = Handler(Looper.getMainLooper())

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        tell("control:state", JSONObject().put("on", true))
        // Android's accessibility button (or its floating button): Capri out of nowhere, over any app (Android 8+ only)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) registerButton()
        Diag.add("I", "control: on")
    }

    // Kept in its own function so the button classes (API 26) are never touched on Android 7.
    @android.annotation.TargetApi(26)
    private fun registerButton() {
        runCatching {
            accessibilityButtonController.registerAccessibilityButtonCallback(object : android.accessibilityservice.AccessibilityButtonController.AccessibilityButtonCallback() {
                override fun onClicked(controller: android.accessibilityservice.AccessibilityButtonController) = summon()
            })
        }
    }

    override fun onUnbind(intent: android.content.Intent?): Boolean {
        instance = null
        tell("control:state", JSONObject().put("on", false))
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        instance = null
        super.onDestroy()
    }

    private fun summon() {
        if (CapriService.running) CapriService.send(this, CapriService.ACTION_SUMMON) else CapriService.start(this)
    }

    // it listens to nothing: the config asks for no events (res/xml/capri_control.xml)
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
    override fun onInterrupt() {}

    private fun tell(channel: String, json: JSONObject) {
        main.post { CapriService.current?.overlay?.emit(channel, json.toString()) }
    }

    private fun miss(why: String, what: String = "") {
        tell("control:miss", JSONObject().put("why", why).put("what", what))
    }

    /** The app you're in: the top app window that isn't hers. */
    private fun target(): AccessibilityNodeInfo? {
        val mine = packageName
        val tops = runCatching { windows }.getOrDefault(emptyList())
            .filter { it.type == AccessibilityWindowInfo.TYPE_APPLICATION }
            .sortedByDescending { it.layer }
        for (w in tops) {
            val root = w.root ?: continue
            if (root.packageName?.toString() != mine) return root
        }
        return rootInActiveWindow?.takeIf { it.packageName?.toString() != mine }
    }

    private fun blocked(root: AccessibilityNodeInfo?): Boolean {
        if (getSystemService(android.app.KeyguardManager::class.java)?.isKeyguardLocked == true) {
            miss("locked")
            return true
        }
        val pkg = root?.packageName?.toString().orEmpty()
        if (pkg.isNotEmpty() && GameWatch.looksLikeBank(this, pkg)) {
            Diag.add("I", "control: not in a bank app ($pkg)")
            miss("bank")
            return true
        }
        return false
    }

    fun act(what: String, text: String, mail: Boolean = false) {
        main.post {
            runCatching { doIt(what, text.trim(), mail) }.onFailure {
                Diag.add("W", "control: $what: ${it.message}")
                miss("failed", what)
            }
        }
    }

    private fun doIt(what: String, text: String, mail: Boolean) {
        when (what) {
            "back" -> global(GLOBAL_ACTION_BACK)
            "home" -> global(GLOBAL_ACTION_HOME)
            "recents" -> global(GLOBAL_ACTION_RECENTS)
            "notifications" -> global(GLOBAL_ACTION_NOTIFICATIONS)
            "quick" -> global(GLOBAL_ACTION_QUICK_SETTINGS)
            "screenshot" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) global(GLOBAL_ACTION_TAKE_SCREENSHOT) else miss("old")
            "down", "up" -> {
                val root = target()
                if (blocked(root)) return
                scroll(root, what == "down")
            }
            "tap" -> {
                val root = target() ?: return miss("nothing", text)
                if (blocked(root)) return
                tap(root, text)
            }
            "type" -> {
                val root = target() ?: return miss("nothing", text)
                if (blocked(root)) return
                type(root, text)
            }
            // (1.17.0) Pilot (only the APK, never Play): what is on screen, as a short list of labels her page reads to choose the next step
            "screen" -> {
                if (!BuildConfig.PILOT) return miss("unknown", what)
                val root = target() ?: return miss("nothing")
                if (blocked(root)) return
                readScreen(root)
            }
            // (1.14.0) "sí, envíalo": the messaging app's own Send button, only after you said yes (her page asks first)
            "send" -> {
                val root = target() ?: return miss("nothing")
                if (blocked(root)) return
                sendMessage(root, mail) // (1.17, «Responder correos») mail = true: a mail app only (mailing), else a messaging app
            }
            else -> miss("unknown", what)
        }
    }

    /** (1.17.0) Pilot: up to 60 visible controls (text, description or hint; clickable / editable), never a password field's text. */
    private fun readScreen(root: AccessibilityNodeInfo) {
        val all = mutableListOf<AccessibilityNodeInfo>().also { walk(root, it) }
        val items = org.json.JSONArray()
        val seen = HashSet<String>()
        for (n in all) {
            if (items.length() >= 60) break
            if (!n.isVisibleToUser || n.isPassword) continue
            val raw = listOfNotNull(n.text, n.contentDescription, Compat.hintText(n)).joinToString(" ").trim()
            val editable = Compat.isEditable(n)
            if (raw.isEmpty() && !editable) continue
            val text = raw.take(60)
            if (!seen.add("$text|$editable")) continue
            items.put(JSONObject().put("t", text).put("c", clickableOf(n) != null).put("e", editable))
        }
        tell("control:screen", JSONObject().put("pkg", root.packageName?.toString().orEmpty()).put("items", items))
    }

    private fun global(action: Int) {
        if (action != GLOBAL_ACTION_HOME && action != GLOBAL_ACTION_NOTIFICATIONS && blocked(target())) return
        if (!performGlobalAction(action)) miss("failed")
    }

    private fun walk(node: AccessibilityNodeInfo?, out: MutableList<AccessibilityNodeInfo>, depth: Int = 0) {
        if (node == null || depth > 40 || out.size > 600) return
        out.add(node)
        for (i in 0 until node.childCount) walk(node.getChild(i), out, depth + 1)
    }

    private fun scroll(root: AccessibilityNodeInfo?, down: Boolean) {
        val all = mutableListOf<AccessibilityNodeInfo>().also { walk(root, it) }
        val area = { n: AccessibilityNodeInfo -> Rect().also { n.getBoundsInScreen(it) }.let { it.width() * it.height() } }
        val list = all.filter { it.isScrollable && it.isVisibleToUser }.maxByOrNull(area)
        val action = if (down) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
        if (list?.performAction(action) == true) return
        // no list that scrolls by itself: a swipe in the middle of the screen
        val m = resources.displayMetrics
        val x = m.widthPixels / 2f
        val (from, to) = if (down) m.heightPixels * 0.7f to m.heightPixels * 0.3f else m.heightPixels * 0.3f to m.heightPixels * 0.7f
        val path = Path().apply { moveTo(x, from); lineTo(x, to) }
        val ok = dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 280)).build(), null, null)
        if (!ok) miss("failed")
    }

    private fun tap(root: AccessibilityNodeInfo, said: String) {
        val want = plain(said)
        if (want.isEmpty()) return miss("nothing", said)
        val all = mutableListOf<AccessibilityNodeInfo>().also { walk(root, it) }
        val seen = all.filter { it.isVisibleToUser }
        // the exact name first, then one that starts with it, then one that has it
        val node = seen.firstOrNull { label(it) == want }
            ?: seen.firstOrNull { label(it).startsWith(want) }
            ?: seen.firstOrNull { label(it).contains(want) }
            ?: return miss("notFound", said)
        if (node.isPassword) return miss("password")
        var n: AccessibilityNodeInfo? = node
        while (n != null && !n.isClickable) n = n.parent
        if (n?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true) return
        // nothing says it's clickable: a tap where it is
        val r = Rect().also { node.getBoundsInScreen(it) }
        val path = Path().apply { moveTo(r.exactCenterX(), r.exactCenterY()) }
        val ok = dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 60)).build(), null, null)
        if (!ok) miss("failed")
    }

    /** What a control says, as tap() and send() compare it: its text, its description and its hint, plain. */
    private fun label(n: AccessibilityNodeInfo) = plain(listOfNotNull(n.text, n.contentDescription, Compat.hintText(n)).joinToString(" "))

    /** The control itself, or the clickable one it sits in (null when nothing there can be pressed). */
    private fun clickableOf(node: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        var n: AccessibilityNodeInfo? = node
        while (n != null && !n.isClickable) n = n.parent
        return n
    }

    /**
     * (1.14.0, "sí, envíalo") the Send button of a messaging app, the one you'd press yourself: the lowest on screen,
     * since the composer sits at the bottom. Only in messaging apps; never the attach, voice, photo or sticker buttons.
     */
    private fun sendMessage(root: AccessibilityNodeInfo, mail: Boolean) {
        val pkg = root.packageName?.toString().orEmpty()
        if (!(if (mail) mailing(pkg) else MESSAGING.containsMatchIn(pkg))) return miss("notMessaging")
        val all = mutableListOf<AccessibilityNodeInfo>().also { walk(root, it) }
        // (an input field is never the button, even if its hint says "send")
        val found = all.filter { it.isVisibleToUser && !it.isPassword && !(Build.VERSION.SDK_INT >= 28 && it.isEditable) && isSendLabel(label(it)) }
            .mapNotNull { n -> clickableOf(n)?.let { n to it } }
        val (node, clickable) = found.maxByOrNull { (n, _) -> Rect().also { n.getBoundsInScreen(it) }.top } ?: return miss("noSend")
        if (clickable.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return
        // nothing says it's clickable: a tap where it is
        val r = Rect().also { node.getBoundsInScreen(it) }
        val path = Path().apply { moveTo(r.exactCenterX(), r.exactCenterY()) }
        val ok = dispatchGesture(GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, 60)).build(), null, null)
        if (!ok) miss("failed")
    }

    private fun isSendLabel(l: String): Boolean {
        if (l.isEmpty() || SKIP_WORDS.any { l.contains(it) }) return false
        // exact, or the word first ("send message", "enviar mensaje"): not "guia" for "gui"
        return SEND_WORDS.any { l == it || l.startsWith("$it ") }
    }

    private fun type(root: AccessibilityNodeInfo, text: String) {
        if (text.isEmpty()) return miss("nothing")
        val all = mutableListOf<AccessibilityNodeInfo>().also { walk(root, it) }
        val field = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { Compat.isEditable(it) }
            ?: all.firstOrNull { Compat.isEditable(it) && it.isVisibleToUser }
            ?: return miss("noField")
        if (field.isPassword) return miss("password")
        val before = field.text?.toString().orEmpty().takeUnless { Build.VERSION.SDK_INT >= 26 && field.isShowingHintText }.orEmpty()
        val now = if (before.isBlank()) text else "$before $text"
        val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, now) }
        field.performAction(AccessibilityNodeInfo.ACTION_FOCUS)
        if (!field.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) return miss("failed")
        field.performAction(AccessibilityNodeInfo.ACTION_CLICK) // (1.12.0) its keyboard back up, to keep writing
    }

    companion object {
        @Volatile
        var instance: ControlService? = null
            private set

        /** (1.14.0) The messaging apps "send" works in (by package name); any other app is left alone. */
        private val MESSAGING = Regex("whatsapp|telegram|messag|mms|sms|signal|viber|line\\.android|kakao|threema|discord|instagram|facebook\\.orca|snapchat|zalo|mensaj|samsung\\.android\\.messaging|google\\.android\\.apps\\.messaging", RegexOption.IGNORE_CASE)

        /** (1.17, «Responder correos») the mail apps "send" works in with mail = true: exactly the ones MailImportance knows. */
        private fun mailing(pkg: String) = pkg in MailImportance.MAIL_APPS

        /** (1.14.0) Labels that mean "send", in her languages (plain: no accents, lowercase). */
        private val SEND_WORDS = listOf(
            "enviar", "send", "envoyer", "senden", "invia", "отправить", "отправка", "gui", "送信", "enviar mensaje", "send message", "send sms", "enviar sms",
        )

        /** (1.14.0) Buttons next to the send one that aren't it: attach, voice, photo, sticker. */
        private val SKIP_WORDS = listOf("adjunt", "attach", "archivo", "file", "voz", "voice", "audio", "record", "grab", "camara", "camera", "foto", "photo", "emoji", "sticker", "gif")

        private fun plain(s: CharSequence?): String = Normalizer.normalize(s?.toString().orEmpty(), Normalizer.Form.NFD)
            .replace(Regex("\\p{M}+"), "").lowercase().replace(Regex("[^\\p{L}\\p{N} ]+"), " ").replace(Regex("\\s+"), " ").trim()

        /** Turned on in Android's Accessibility settings (only there: the app can't do it itself). */
        fun enabled(context: Context): Boolean {
            val on = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
            return on.split(':').any { it.equals("${context.packageName}/${ControlService::class.java.name}", ignoreCase = true) ||
                it.equals("${context.packageName}/.ControlService", ignoreCase = true) }
        }
    }
}
