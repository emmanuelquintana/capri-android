package io.github.emmanuelquintana.capri

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/**
 * The app's center (1.11.0, Emma: "que el centro de la app sea directamente un chat con ella, para
 * chatearte con Capri cómodamente; y que en las otras opciones estén las que ya tenemos"): her chat as
 * the first tab. Your whole history with her (ChatLog: this tab and her bubble over your screen), and
 * what you write here goes to her (AppChat), with her own brain, memory and powers.
 */
class ChatTab(private val a: Activity, private val ui: Ui, private val help: () -> Unit, private val aiSettings: () -> Unit) {
    private lateinit var list: LinearLayout
    private lateinit var scroll: ScrollView
    private lateinit var field: EditText
    private lateinit var counter: TextView // (1.16.x) the characters of a long message, while it is written
    private val LONG_FROM = 2000 // from here on the count shows (and a long paste goes as pegado.txt, see send())
    private lateinit var sendBtn: TextView
    private lateinit var statusLine: TextView
    private lateinit var headFace: ImageView
    private lateinit var input: LinearLayout
    private lateinit var aiChip: TextView
    private lateinit var convChip: TextView
    private var waiting: String? = null // the id of the message she's answering
    private var typingBubble: TextView? = null
    private var undoRow: View? = null // (1.17) the «Deshacer» row under her last answer: only the last one has it
    private val dots = object : Runnable {
        override fun run() {
            val t = typingBubble ?: return
            t.text = when (t.text.length) { 1 -> "••"; 2 -> "•••"; else -> "•" }
            t.postDelayed(this, 380)
        }
    }
    private val giveUp = Runnable {
        if (waiting != null) answered(AppChat.Reply(waiting!!, a.getString(R.string.chat_noreply), "aside", false))
    }

    /** The tab: her at the top, the conversation, and the line to write in (above the pill bar). */
    fun build(): View {
        val root = LinearLayout(a).apply { orientation = LinearLayout.VERTICAL }
        // her, at the top: face, name, how she is
        // (1.15.0) the right side is the campanita's: the buttons here stop before it
        // (1.17) clear of the call and search buttons and the campanita (three round buttons; a little smaller on narrow screens, see MainActivity)
        val narrow = a.resources.configuration.screenWidthDp < 360
        val head = ui.row().apply { setPadding(ui.dpi(if (narrow) 14 else 20), ui.dpi(18), ui.dpi(if (narrow) 150 else 168), ui.dpi(10)) }
        headFace = ImageView(a).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = Hud.Plate(Hud.INK_2, Hud.YELLOW, Hud.MANE, cut = ui.dp(8f), stroke = ui.dp(1.5f), offset = ui.dp(3f))
            setPadding(ui.dpi(3), ui.dpi(3), ui.dpi(6), ui.dpi(6))
            ui.face("grin")?.let { setImageBitmap(it) }
        }
        // (1.17, Emma: «que no se vea tan cargada») the header is only her: face, name, how she is. The five tools it used to carry
        // (camera, file, history, tutorials, help) live in the «⋯» of the row below; the clip beside the line to write in sends a file
        head.addView(headFace, LinearLayout.LayoutParams(ui.dpi(if (narrow) 44 else 52), ui.dpi(if (narrow) 44 else 52)))
        head.addView(ui.col().apply {
            setPadding(ui.dpi(if (narrow) 8 else 12), 0, 0, 0)
            minimumWidth = ui.dpi(if (narrow) 80 else 96)
            addView(ui.text("CAPRI", if (narrow) 22f else 26f, Hud.YELLOW, ui.head).apply { letterSpacing = 0.06f; includeFontPadding = false; setSingleLine(true) })
            statusLine = ui.text("", 11f, Hud.GREEN, ui.mono).apply {
                letterSpacing = if (narrow) 0.04f else 0.1f; maxLines = 3; ellipsize = android.text.TextUtils.TruncateAt.END
            }
            addView(statusLine)
        }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        root.addView(head)
        // (1.12.0, Emma: "un select para saber si quiere que hable con la IA conectada o local") which AI answers her
        // here (the same one as her bubble chat): tap to pick another of the ones you set up
        aiChip = ui.text("", 11f, Hud.YELLOW, ui.mono).apply {
            letterSpacing = 0.08f
            maxLines = 1 // (1.16.x) on a 320 dp screen the conversation's name keeps the room: this one ellipsizes
            ellipsize = android.text.TextUtils.TruncateAt.END
            maxWidth = ui.dpi(120)
            setPadding(ui.dpi(10), ui.dpi(6), ui.dpi(10), ui.dpi(6))
            background = Hud.Plate(Hud.INK_2, Hud.LINE_STRONG, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            isClickable = true
            setOnClickListener { pickAi() }
        }
        // (1.16.0, Emma: «varias conversaciones, como con Claude») which conversation is open: tap for the list
        // (switch, new, rename, delete). Each one has its own history and its own context for her AI.
        convChip = ui.text("", 11f, Hud.GREEN, ui.mono).apply {
            letterSpacing = 0.08f
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
            setPadding(ui.dpi(10), ui.dpi(6), ui.dpi(10), ui.dpi(6))
            background = Hud.Plate(Hud.INK_2, Hud.GREEN, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            contentDescription = a.getString(R.string.conv_open)
            isClickable = true
            setOnClickListener { pickConversation() }
        }
        // (1.16.x, Emma: «un botón para añadir nuevas conversaciones en paralelo») always in sight, right next to the selector;
        // it opens an empty conversation (as the list's «Nueva conversación» does) and puts the cursor in the line to write in
        val newConv = ui.iconText("plus", Hud.YELLOW, 28f).apply {
            gravity = Gravity.CENTER
            background = Hud.Plate(Hud.INK, Hud.YELLOW, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            contentDescription = a.getString(R.string.conv_new)
            isClickable = true
            setOnClickListener { openConversation(null); if (waiting == null) focusField() }
        }
        // (1.17, Emma: «los dos botones IA y chat uno sobre el otro y el más más grande») two lines: the conversation with its
        // big «+» and the «⋯», and under it the AI, each as wide as the screen
        val chips = ui.col().apply { setPadding(ui.dpi(20), 0, ui.dpi(20), ui.dpi(10)) }
        val line1 = ui.row().apply { gravity = Gravity.CENTER_VERTICAL }
        convChip.minimumHeight = ui.dpi(48) // (1.17, accesibilidad) grows with the text size instead of cutting it
        line1.addView(convChip, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = ui.dpi(8) })
        convChip.gravity = Gravity.CENTER_VERTICAL
        line1.addView(newConv, LinearLayout.LayoutParams(ui.dpi(52), ui.dpi(52)).apply { rightMargin = ui.dpi(8) })
        val more = ui.iconText("more", Hud.YELLOW, 20f).apply {
            gravity = Gravity.CENTER
            background = Hud.Plate(Hud.INK, Hud.YELLOW, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            contentDescription = a.getString(R.string.chat_more)
            isClickable = true
            ui.pressRow(this)
            setOnClickListener { showMore() }
        }
        line1.addView(more, LinearLayout.LayoutParams(ui.dpi(48), ui.dpi(48)))
        chips.addView(line1, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        aiChip.maxWidth = Int.MAX_VALUE
        aiChip.gravity = Gravity.CENTER_VERTICAL
        aiChip.minimumHeight = ui.dpi(44)
        chips.addView(aiChip, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = ui.dpi(8) })
        root.addView(chips, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        showConv()
        root.addView(View(a).apply { setBackgroundColor(Hud.LINE_STRONG) }, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(1)))

        list = ui.col().apply { setPadding(ui.dpi(14), ui.dpi(12), ui.dpi(14), ui.dpi(12)) }
        scroll = ScrollView(a).apply { isFillViewport = true; addView(list); isVerticalScrollBarEnabled = false }
        root.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))

        // the line to write in
        input = ui.row().apply {
            setPadding(ui.dpi(12), ui.dpi(8), ui.dpi(12), ui.dpi(8))
            gravity = Gravity.BOTTOM
        }
        field = EditText(a).apply {
            hint = a.getString(R.string.chat_hint)
            setHintTextColor(Hud.PAPER_3)
            setTextColor(Hud.PAPER)
            typeface = ui.body
            textSize = 16f
            maxLines = 5
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            imeOptions = EditorInfo.IME_ACTION_SEND
            background = Hud.Plate(Hud.INK_2, Hud.LINE_STRONG, cut = ui.dp(8f), stroke = ui.dp(1f), offset = 0f)
            setPadding(ui.dpi(14), ui.dpi(11), ui.dpi(14), ui.dpi(11))
            setOnEditorActionListener { _, id, _ -> if (id == EditorInfo.IME_ACTION_SEND) { send(); true } else false }
        }
        // the file for her, one tap from the line to write in (the camera and the rest are in «⋯» up top)
        val clipBtn = ui.iconText("clip", Hud.YELLOW, 20f).apply {
            gravity = Gravity.CENTER
            contentDescription = a.getString(R.string.chat_attach)
            isClickable = true
            background = Hud.Plate(Hud.INK, Hud.LINE_STRONG, cut = ui.dp(8f), stroke = ui.dp(1f), offset = 0f)
            ui.pressRow(this)
            setOnClickListener { (a as? MainActivity)?.pickForHer() }
        }
        input.addView(clipBtn, LinearLayout.LayoutParams(ui.dpi(44), ui.dpi(46)).apply { rightMargin = ui.dpi(8) })
        input.addView(field, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        sendBtn = ui.iconText("send", Hud.INK, 20f).apply {
            gravity = Gravity.CENTER
            background = Hud.Plate(Hud.YELLOW, Hud.MANE, Hud.MANE, cut = ui.dp(8f), stroke = 0f, offset = ui.dp(3f))
            contentDescription = a.getString(R.string.chat_send)
            isClickable = true
            setOnClickListener { send() }
        }
        // (1.13.0, Emma: "un botón para hablar con Capri en vivo, como una llamada") one tap and she listens without her name and
        // answers out loud in short sentences; you can talk over her; it stops with a second tap (or by itself after 3 minutes of silence)
        liveBtn = ui.iconText("mic", Hud.YELLOW, 20f).apply {
            gravity = Gravity.CENTER
            contentDescription = a.getString(R.string.chat_live)
            isClickable = true
            setOnClickListener {
                (a as? MainActivity)?.toggleChatSession()
                paintLive()
            }
        }
        paintLive()
        sendBtn.alpha = 0.45f
        input.addView(liveBtn, LinearLayout.LayoutParams(ui.dpi(48), ui.dpi(46)).apply { leftMargin = ui.dpi(8) })
        input.addView(sendBtn, LinearLayout.LayoutParams(ui.dpi(48), ui.dpi(46)).apply { leftMargin = ui.dpi(8) })
        // (1.13.0, community: "el png de Capri sentada en lateral sobre la barra de texto") she sits on the line to write in
        sitter = ImageView(a).apply {
            setImageResource(R.drawable.capri_sit)
            adjustViewBounds = true
            scaleType = ImageView.ScaleType.FIT_END
            contentDescription = null
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        root.addView(sitter, LinearLayout.LayoutParams(WRAP_CONTENT, ui.dpi(84)).apply { gravity = Gravity.END; rightMargin = ui.dpi(18); bottomMargin = -ui.dpi(7) })
        applyHide()
        // (1.16.x, community: "mensajes mucho más largos") a small count above the line once a message passes 2000 characters
        counter = ui.text("", 11f, Hud.PAPER_3, ui.mono).apply {
            gravity = Gravity.END
            visibility = View.GONE
            setPadding(ui.dpi(12), 0, ui.dpi(16), 0)
            contentDescription = null
        }
        field.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                val n = s?.length ?: 0
                counter.visibility = if (n > LONG_FROM) View.VISIBLE else View.GONE
                counter.text = a.getString(R.string.lt_chat_counter, n)
                sendBtn.animate().alpha(if (n == 0) 0.45f else 1f).setDuration(140).start()
            }
            override fun afterTextChanged(s: android.text.Editable?) {}
        })
        root.addView(counter, ui.block(0))
        root.addView(input)
        return root
    }

    /** Room under the line to write in: the pill bar, or the keyboard (then the bar is hidden). */
    /** (1.17) A command tapped in Comandos: written in the line, ready to send (nothing is sent). */
    fun prefill(text: String) {
        field.setText(text)
        field.setSelection(field.text.length)
        field.requestFocus()
    }

    fun setBottom(px: Int) = input.setPadding(ui.dpi(12), ui.dpi(8), ui.dpi(12), px)

    private lateinit var liveBtn: TextView
    private lateinit var sitter: ImageView

    /** (1.17) The switch «Sin Capri en el chat»: she doesn't sit on the line to write in. */
    fun applyHide() {
        sitter.visibility = if (Store(a).configFlag("chatHide", false)) View.GONE else View.VISIBLE
    }
    private var wasLive = false
    private val liveTick = object : Runnable { override fun run() { paintLive(); liveBtn.postDelayed(this, 1500) } }
    private fun paintLive() {
        if (wasLive != Ears.conversation || wasLive) status()
        wasLive = Ears.conversation
        (a as? MainActivity)?.paintCallBtn()
        liveBtn.background = if (wasLive) Hud.Plate(Hud.GREEN, Hud.MANE, Hud.MANE, cut = ui.dp(8f), stroke = 0f, offset = ui.dp(3f))
            else Hud.Plate(Hud.INK, Hud.YELLOW, cut = ui.dp(8f), stroke = ui.dp(1f), offset = 0f)
        liveBtn.setTextColor(if (wasLive) Hud.INK else Hud.YELLOW)
        (liveBtn.compoundDrawables[0] as? Ui.Icon)?.color = if (wasLive) Hud.INK else Hud.YELLOW
        liveBtn.contentDescription = a.getString(if (wasLive) R.string.chat_live_stop else R.string.chat_live)
    }

    fun onShow() {
        applyHide()
        liveBtn.removeCallbacks(liveTick); liveBtn.post(liveTick)
        if (waiting == null) { showConv(); load() }
        AppChat.spokenListener = { conv, question, answer, face ->
            if (list.isShown && conv == Conversations.active(a)) {
                bubble(question, true, null)
                bubble(answer, false, face)
                toEnd()
            }
        }
        AppChat.listener = { answered(it) }
        AppChat.partialListener = { id, text -> partial(id, text) }
        AppChat.undoneListener = { _, text, face -> if (text.isNotBlank()) { bubble(text, false, face); toEnd() } }
        Ears.voiceListener = { onVoice(it) }
        status()
        showAi()
        // (1.12.0) her voice starts loading as you open her chat, not when you send (it takes a few seconds)
        when (Lang.current(a)) { "es" -> "es-MX"; "en" -> "en-US"; else -> null }?.let { runCatching { CapriNeural.warm(a, it) } }
    }

    // ---- (1.12.0) which AI answers her ----
    private fun aiName(id: String): String = when (id) {
        "pollinations" -> a.getString(R.string.chat_ai_free)
        "ollama" -> a.getString(R.string.chat_ai_local, CapriSettings.ollamaHost(a).ifEmpty { "Ollama" })
        else -> CapriSettings.KEYED.firstOrNull { it.id == id }?.name ?: id
    }

    private fun showAi() {
        if (!::aiChip.isInitialized) return
        aiChip.text = a.getString(R.string.chat_ai, aiName(CapriSettings.provider(a))).uppercase() + "  ▾"
    }

    // ---- (1.16.0) several conversations ----
    private fun showConv() {
        if (!::convChip.isInitialized) return
        val id = Conversations.active(a)
        val conv = Conversations.list(a).firstOrNull { it.id == id } ?: return
        convChip.text = Conversations.title(a, conv).uppercase() + "  ▾"
        // the chat icon is drawn, on the chip's left (the text keeps its own logic)
        convChip.compoundDrawablePadding = ui.dpi(6)
        convChip.setCompoundDrawablesRelative(ui.glyph("chat", Hud.GREEN, 14f), null, null, null)
    }

    /** Opens another conversation: its history here, its context for her AI there. Not while she's answering (the answer would land in the wrong one). */
    private fun openConversation(id: String?) {
        if (waiting != null) { Toast.makeText(a, R.string.conv_busy, Toast.LENGTH_SHORT).show(); return }
        if (id == null) Conversations.create(a) else Conversations.setActive(a, id)
        showConv()
        load()
    }

    /** (1.16.x) The cursor goes to the line to write in, with the keyboard up. */
    private fun focusField() {
        field.requestFocus()
        (a.getSystemService(android.content.Context.INPUT_METHOD_SERVICE) as? android.view.inputmethod.InputMethodManager)
            ?.showSoftInput(field, 0)
    }

    /** (1.17.0) The list: pinned first, then each folder (tap its line to fold it), then the rest. Each row's ⋯ is its menu. */
    /** (1.17) The chat's tools in one place: camera, file, history, tutorials, help. */
    private fun showMore() {
        val dialog = android.app.Dialog(a)
        fun row(icon: String, label: Int, act: () -> Unit) = ui.row().apply {
            minimumHeight = ui.dpi(52)
            gravity = Gravity.CENTER_VERTICAL
            isClickable = true
            ui.pressRow(this)
            addView(ui.iconText(icon, Hud.YELLOW, 20f), LinearLayout.LayoutParams(ui.dpi(28), ui.dpi(28)).apply { rightMargin = ui.dpi(14) })
            addView(ui.text(a.getString(label), 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            setOnClickListener { dialog.dismiss(); act() }
        }
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(a.getString(R.string.chat_more)))
            addView(row("camera", R.string.chat_camera) { (a as? MainActivity)?.takeForHer() }, ui.block(8))
            addView(row("clip", R.string.chat_attach) { (a as? MainActivity)?.pickForHer() }, ui.block(2))
            addView(row("search", R.string.you_chatlog_open) { PageActivity.open(a, "chatlog") }, ui.block(2))
            addView(row("clapper", R.string.ui16_tutorials_open) { (a as? MainActivity)?.openTutorials() }, ui.block(2))
            addView(row("help", R.string.chat_help) { help() }, ui.block(2))
            // (1.17, Emma: «el interruptor para quitar a Capri del chat») here too, easy to find: tap flips it right in the menu
            addView(ui.row().apply {
                minimumHeight = ui.dpi(52)
                gravity = Gravity.CENTER_VERTICAL
                isClickable = true
                ui.pressRow(this)
                addView(ui.iconText("eye", Hud.YELLOW, 20f), LinearLayout.LayoutParams(ui.dpi(28), ui.dpi(28)).apply { rightMargin = ui.dpi(14) })
                addView(ui.text(a.getString(R.string.chat_hide_title), 15f, Hud.PAPER, ui.head), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                val state = ui.text("", 11f, Hud.GREEN, ui.mono)
                val paint = { state.text = a.getString(if (Store(a).configFlag("chatHide", false)) R.string.on else R.string.off).uppercase() }
                paint()
                addView(state)
                setOnClickListener {
                    CapriSettings.set(a, "chatHide", !Store(a).configFlag("chatHide", false))
                    (a as? MainActivity)?.syncChatShy()
                    applyHide()
                    paint()
                }
            }, ui.block(2))
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(12))
        }
        showCard(dialog, card, 0.7)
    }

    private fun pickConversation() {
        val dialog = android.app.Dialog(a)
        val card = ui.card(Hud.GREEN, Hud.MANE).apply {
            addView(ui.label(a.getString(R.string.conv_title)))
            addView(ui.button(a.getString(R.string.conv_new), Ui.Kind.MAIN) { dialog.dismiss(); openConversation(null) }, ui.block(12))
            addView(ui.button(a.getString(R.string.cx_export_all), Ui.Kind.LINE) {
                dialog.dismiss()
                chooseFormat(a.getString(R.string.cx_export_all)) { exportConvs(it, Conversations.list(a)) }
            }, ui.block(8))
            val rows = ui.col()
            fillList(rows, dialog)
            // a long list scrolls inside the card
            addView(ScrollView(a).apply { addView(rows) }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = ui.dpi(12) })
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(14))
        }
        showCard(dialog, card, 0.7)
    }

    private fun fillList(rows: LinearLayout, dialog: android.app.Dialog) {
        rows.removeAllViews()
        val now = Conversations.active(a)
        val arr = Conversations.arrange(Conversations.list(a))
        val closed = closedFolders()
        fun gap() = ui.block(if (rows.childCount == 0) 0 else 8)
        fun add(conv: Conversations.Conv) = rows.addView(convRow(conv, now, dialog), gap())
        if (arr.pinned.isNotEmpty()) {
            rows.addView(ui.label(a.getString(R.string.cx_pinned), Hud.YELLOW), ui.block(0))
            arr.pinned.forEach { add(it) }
        }
        arr.folders.forEach { (name, convs) ->
            val open = name !in closed
            rows.addView(folderLine(name, convs.size, open, rows, dialog), gap().apply { topMargin = ui.dpi(if (rows.childCount == 0) 0 else 12) })
            if (open) convs.forEach { add(it) }
        }
        if (arr.loose.isNotEmpty()) {
            if (arr.pinned.isNotEmpty() || arr.folders.isNotEmpty()) rows.addView(ui.label(a.getString(R.string.cx_no_folder), Hud.PAPER_3), gap().apply { topMargin = ui.dpi(12) })
            arr.loose.forEach { add(it) }
        }
    }

    private fun convRow(conv: Conversations.Conv, now: String, dialog: android.app.Dialog): View {
        val row = ui.row()
        val btn = ui.button((if (conv.id == now) "● " else "") + Conversations.title(a, conv), if (conv.id == now) Ui.Kind.GREEN else Ui.Kind.LINE) {
            dialog.dismiss()
            if (conv.id != now) openConversation(conv.id)
        }
        // the pin is a drawn icon on the button's left, not a glyph in its text
        if (conv.pinned) btn.apply {
            compoundDrawablePadding = ui.dpi(6)
            setCompoundDrawablesRelative(ui.glyph("pin", currentTextColor, 14f), null, null, null)
        }
        row.addView(btn, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        row.addView(ui.text("⋯", 18f, Hud.YELLOW, ui.head).apply {
            gravity = Gravity.CENTER
            background = Hud.Plate(Hud.INK, Hud.YELLOW, cut = ui.dp(6f), stroke = ui.dp(1f), offset = 0f)
            contentDescription = a.getString(R.string.cx_menu)
            isClickable = true
            setOnClickListener { dialog.dismiss(); convMenu(conv) }
        }, LinearLayout.LayoutParams(ui.dpi(42), ui.dpi(42)).apply { leftMargin = ui.dpi(6) })
        return row
    }

    /** A folder's line in the list: tap to fold or unfold it (kept on this phone). */
    private fun folderLine(name: String, n: Int, open: Boolean, rows: LinearLayout, dialog: android.app.Dialog): View =
        ui.button((if (open) "▾ " else "▸ ") + "$name ($n)", Ui.Kind.LINE) {
            setFolderOpen(name, !open)
            fillList(rows, dialog)
        }

    private fun foldersPrefs() = a.getSharedPreferences("conv_ui", android.content.Context.MODE_PRIVATE)
    private fun closedFolders(): Set<String> = foldersPrefs().getStringSet("closed", emptySet()) ?: emptySet()
    private fun setFolderOpen(name: String, open: Boolean) {
        val set = HashSet(closedFolders())
        if (open) set.remove(name) else set.add(name)
        foldersPrefs().edit().putStringSet("closed", set).apply()
    }

    /** One conversation's menu (1.17.0): pin, export, folder, rename, delete. */
    private fun convMenu(conv: Conversations.Conv) {
        val dialog = android.app.Dialog(a)
        val card = ui.card(Hud.GREEN, Hud.MANE).apply {
            addView(ui.label(Conversations.title(a, conv)))
            addView(ui.button(a.getString(if (conv.pinned) R.string.cx_unpin else R.string.cx_pin), Ui.Kind.MAIN) {
                dialog.dismiss()
                Conversations.setPinned(a, conv.id, !conv.pinned)
                pickConversation()
            }, ui.block(12))
            addView(ui.button(a.getString(R.string.cx_export), Ui.Kind.GREEN) {
                dialog.dismiss()
                chooseFormat(Conversations.title(a, conv)) { exportConvs(it, listOf(conv)) }
            }, ui.block(8))
            addView(ui.button(a.getString(R.string.cx_move), Ui.Kind.GREEN) { dialog.dismiss(); pickFolder(conv) }, ui.block(8))
            addView(ui.button(a.getString(R.string.conv_rename), Ui.Kind.LINE) { dialog.dismiss(); renameConversation(conv) }, ui.block(8))
            if (conv.folder.isNotBlank()) {
                addView(ui.button(a.getString(R.string.cx_rename_folder), Ui.Kind.LINE) {
                    dialog.dismiss()
                    askName(a.getString(R.string.cx_rename_folder), conv.folder) { Conversations.renameFolder(a, conv.folder, it); pickConversation() }
                }, ui.block(8))
                addView(ui.button(a.getString(R.string.cx_delete_folder), Ui.Kind.LINE) {
                    dialog.dismiss()
                    Conversations.deleteFolder(a, conv.folder)
                    pickConversation()
                }, ui.block(8))
            }
            addView(ui.button(a.getString(R.string.conv_delete), Ui.Kind.LINE) { dialog.dismiss(); deleteConversation(conv) }, ui.block(8))
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(10))
        }
        showCard(dialog, card)
    }

    /** Moves a conversation to a folder: one of the existing ones, a new one (named here), or none. */
    private fun pickFolder(conv: Conversations.Conv) {
        val dialog = android.app.Dialog(a)
        val card = ui.card(Hud.GREEN, Hud.MANE).apply {
            addView(ui.label(a.getString(R.string.cx_move)))
            Conversations.folders(a).forEach { f ->
                val here = f == conv.folder
                addView(ui.button((if (here) "● " else "") + f, if (here) Ui.Kind.GREEN else Ui.Kind.LINE) {
                    dialog.dismiss()
                    Conversations.setFolder(a, conv.id, f)
                    pickConversation()
                }, ui.block(8))
            }
            addView(ui.button(a.getString(R.string.cx_no_folder), Ui.Kind.LINE) {
                dialog.dismiss()
                Conversations.setFolder(a, conv.id, "")
                pickConversation()
            }, ui.block(8))
            addView(ui.button(a.getString(R.string.cx_new_folder), Ui.Kind.MAIN) {
                dialog.dismiss()
                askName(a.getString(R.string.cx_new_folder), "") {
                    Conversations.setFolder(a, conv.id, it)
                    pickConversation()
                }
            }, ui.block(12))
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(10))
        }
        showCard(dialog, card, 0.7)
    }

    /** A small card with one line to write a name in; [onSave] gets it trimmed and never blank. */
    private fun askName(title: String, initial: String, onSave: (String) -> Unit) {
        val dialog = android.app.Dialog(a)
        val edit = EditText(a).apply {
            setText(initial); setSelection(text.length)
            setTextColor(Hud.PAPER); typeface = ui.body; textSize = 16f
            setSingleLine(true)
            filters = arrayOf(android.text.InputFilter.LengthFilter(30))
            background = Hud.Plate(Hud.INK_2, Hud.LINE_STRONG, cut = ui.dp(8f), stroke = ui.dp(1f), offset = 0f)
            setPadding(ui.dpi(12), ui.dpi(10), ui.dpi(12), ui.dpi(10))
        }
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(title))
            addView(edit, ui.block(12))
            addView(ui.button(a.getString(R.string.conv_save), Ui.Kind.MAIN) {
                val name = edit.text.toString().trim()
                dialog.dismiss()
                if (name.isNotEmpty()) onSave(name)
            }, ui.block(12))
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(10))
        }
        showCard(dialog, card)
        dialog.window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
    }

    /** (1.17.0) The format to export in (Markdown, text or JSON), then [go] with it. */
    private fun chooseFormat(sub: String, go: (ChatExport.Format) -> Unit) {
        val dialog = android.app.Dialog(a)
        val card = ui.card(Hud.GREEN, Hud.MANE).apply {
            addView(ui.label(a.getString(R.string.cx_export)))
            addView(ui.text(sub, 14f, Hud.PAPER, ui.body), ui.block(10))
            listOf(
                ChatExport.Format.MD to R.string.cx_fmt_md,
                ChatExport.Format.TXT to R.string.cx_fmt_txt,
                ChatExport.Format.JSON to R.string.cx_fmt_json,
            ).forEach { (f, label) ->
                addView(ui.button(a.getString(label), Ui.Kind.LINE) { dialog.dismiss(); go(f) }, ui.block(8))
            }
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(10))
        }
        showCard(dialog, card)
    }

    /** (1.17.0) Writes the conversation(s) to a file in the background, opens the share sheet, and says where it was saved. */
    private fun exportConvs(format: ChatExport.Format, convs: List<Conversations.Conv>) {
        Thread { exportWork(format, convs) }.start()
    }

    private fun exportWork(format: ChatExport.Format, convs: List<Conversations.Conv>) {
        val now = System.currentTimeMillis()
        try {
            val parts = convs.map { Conversations.title(a, it) to ChatExport.entries(ChatLog.forConv(a, it.id)) }
            if (parts.all { it.second.isEmpty() }) {
                a.runOnUiThread { Toast.makeText(a, R.string.cx_export_empty, Toast.LENGTH_SHORT).show() }
                return
            }
            val labels = ChatExport.Labels(
                you = a.getString(R.string.cx_you),
                her = CapriSettings.name(a).ifBlank { "Capri" },
                exported = a.getString(R.string.cx_exported),
            )
            val fileName = ChatExport.fileName(format, if (convs.size == 1) parts[0].first else null, now)
            val saved = ChatExport.save(a, fileName, format.mime, ChatExport.buildAll(format, parts, labels, now))
            a.runOnUiThread {
                Toast.makeText(a, if (saved.inDownloads) R.string.cx_saved else R.string.cx_saved_no, Toast.LENGTH_LONG).show()
                runCatching { a.startActivity(Intent.createChooser(shareIntent(format, saved.shareUri, fileName), a.getString(R.string.cx_share))) }
            }
        } catch (e: Exception) {
            Diag.add("W", "export: ${e.message}")
            a.runOnUiThread { Toast.makeText(a, R.string.cx_export_error, Toast.LENGTH_LONG).show() }
        }
    }

    private fun shareIntent(format: ChatExport.Format, uri: Uri, fileName: String): Intent {
        val send = Intent(Intent.ACTION_SEND).setType(format.mime)
            .putExtra(Intent.EXTRA_STREAM, uri)
            .putExtra(Intent.EXTRA_SUBJECT, fileName)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = ClipData.newRawUri("", uri)
        return send
    }

    private fun showCard(dialog: android.app.Dialog, card: View, maxHeight: Double = 0.0) {
        val pad = android.widget.FrameLayout(a).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        val h = if (maxHeight > 0) (a.resources.displayMetrics.heightPixels * maxHeight).toInt() else android.view.ViewGroup.LayoutParams.WRAP_CONTENT
        dialog.window?.setLayout((a.resources.displayMetrics.widthPixels * 0.9).toInt(), android.view.ViewGroup.LayoutParams.WRAP_CONTENT)
        if (maxHeight > 0) card.post { if (card.height > h) dialog.window?.setLayout((a.resources.displayMetrics.widthPixels * 0.9).toInt(), h) }
        dialog.show()
    }

    private fun renameConversation(conv: Conversations.Conv) {
        val dialog = android.app.Dialog(a)
        val edit = EditText(a).apply {
            setText(Conversations.title(a, conv)); setSelection(text.length)
            setTextColor(Hud.PAPER); typeface = ui.body; textSize = 16f
            setSingleLine(true)
            filters = arrayOf(android.text.InputFilter.LengthFilter(40))
            background = Hud.Plate(Hud.INK_2, Hud.LINE_STRONG, cut = ui.dp(8f), stroke = ui.dp(1f), offset = 0f)
            setPadding(ui.dpi(12), ui.dpi(10), ui.dpi(12), ui.dpi(10))
        }
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(a.getString(R.string.conv_rename)))
            addView(edit, ui.block(12))
            addView(ui.button(a.getString(R.string.conv_save), Ui.Kind.MAIN) {
                val name = edit.text.toString().trim()
                if (name.isNotEmpty()) { Conversations.rename(a, conv.id, name); showConv() }
                dialog.dismiss()
            }, ui.block(12))
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(10))
        }
        showCard(dialog, card)
        dialog.window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
    }

    private fun deleteConversation(conv: Conversations.Conv) {
        if (waiting != null) { Toast.makeText(a, R.string.conv_busy, Toast.LENGTH_SHORT).show(); return }
        val dialog = android.app.Dialog(a)
        val card = ui.card(Hud.MANE, Hud.YELLOW).apply {
            addView(ui.label(a.getString(R.string.conv_delete), Hud.MANE))
            addView(ui.text(a.getString(R.string.conv_delete_ask, Conversations.title(a, conv)), 14f, Hud.PAPER, ui.body), ui.block(12))
            addView(ui.button(a.getString(R.string.conv_delete), Ui.Kind.MAIN) {
                dialog.dismiss()
                val wasActive = conv.id == Conversations.active(a)
                Conversations.delete(a, conv.id)
                showConv()
                if (wasActive) load()
            }, ui.block(14))
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(10))
        }
        showCard(dialog, card)
    }

    private fun pickAi() {
        val ids = CapriSettings.KEYED.filter { CapriSettings.hasKey(a, it.id) }.map { it.id }.toMutableList()
        ids += "pollinations"
        val local = CapriSettings.ollamaHost(a).isNotEmpty()
        if (local) ids += "ollama"
        val now = CapriSettings.provider(a)
        val labels = ids.map { (if (it == now) "● " else "") + aiName(it) }.toMutableList()
        if (!local) labels += a.getString(R.string.chat_ai_nolocal)
        // (1.12.0, Emma: "este menú hazlo personalizado") in her own look, like the rest of the app, not Android's dialog
        val dialog = android.app.Dialog(a)
        val card = ui.card(Hud.YELLOW, Hud.MANE).apply {
            addView(ui.label(a.getString(R.string.chat_ai_pick)))
            labels.forEachIndexed { i, label ->
                val id = ids.getOrNull(i)
                val kind = if (id == now) Ui.Kind.GREEN else Ui.Kind.LINE
                addView(ui.button(label, kind) {
                    dialog.dismiss()
                    if (id == null) return@button Toast.makeText(a, R.string.chat_ai_nolocal_how, Toast.LENGTH_LONG).show()
                    if (id == now) return@button
                    Thread { CapriSettings.useSaved(a, id); a.runOnUiThread { showAi() } }.start()
                }, ui.block(if (i == 0) 12 else 8))
            }
            addView(ui.button(a.getString(R.string.chat_ai_settings), Ui.Kind.LINE) { dialog.dismiss(); aiSettings() }, ui.block(8))
            addView(ui.button(a.getString(android.R.string.cancel), Ui.Kind.LINE) { dialog.dismiss() }.apply { alpha = 0.7f }, ui.block(14))
        }
        val pad = android.widget.FrameLayout(a).apply { setPadding(ui.dpi(4), ui.dpi(4), ui.dpi(10), ui.dpi(10)); addView(card) }
        dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
        dialog.setContentView(pad)
        dialog.window?.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT))
        dialog.window?.setLayout((a.resources.displayMetrics.widthPixels * 0.9).toInt(), android.view.ViewGroup.LayoutParams.WRAP_CONTENT)
        dialog.show()
    }

    // ---- (1.11.8) her voice for each answer: a small line under it with how much is made, then "speaking" ----
    // Emma: "que aparezca el mensaje de respuesta pero que haya un indicador que diga el porcentaje de generación
    // de voz de ese mensaje para que no se sienta la conversación muy lenta". The answer shows at once; its voice
    // (appchat.js says it with the id "app-<your message's id>") reports here through Ears.voiceListener.
    private val voiceLines = HashMap<String, TextView>()
    private val voiceLast = HashMap<String, org.json.JSONObject>()

    private fun onVoice(ev: org.json.JSONObject) {
        val id = ev.optString("id")
        if (!id.startsWith("app-")) return
        voiceLast[id] = ev
        voiceLines[id]?.let { showVoice(it, ev) }
    }

    // (1.12.0, Emma: "un color específico cuando la voz la genera Fish y cuando la genera local") which voice made it
    private val voiceSrc = HashMap<TextView, String>()
    private fun srcColor(src: String?) = when (src) {
        FishVoice.ID -> Hud.CYAN
        CapriNeural.ID -> Hud.GREEN
        "clip" -> Hud.YELLOW
        "system" -> Hud.PAPER_2
        else -> Hud.PAPER_3
    }
    private fun srcName(src: String?) = when (src) {
        FishVoice.ID -> a.getString(R.string.voice_src_fish)
        CapriNeural.ID -> a.getString(R.string.voice_src_local)
        "clip" -> a.getString(R.string.voice_src_clip)
        "system" -> a.getString(R.string.voice_src_system)
        else -> null
    }

    private fun showVoice(line: TextView, ev: org.json.JSONObject) {
        val pct = if (ev.has("pct")) ev.optInt("pct") else -1
        val state = ev.optString("state")
        if (state == "VOICE_UNAVAILABLE" && ev.optString("source") == FishVoice.ID) { voiceSrc.remove(line); return } // (her other voice takes over)
        ev.optString("source").takeIf { srcName(it) != null }?.let { voiceSrc[line] = it }
        val text = when (state) {
            "VOICE_REQUESTED" -> if (line.text.isNullOrEmpty()) a.getString(R.string.chat_voice_prep) else null
            "VOICE_PREPARING" -> a.getString(R.string.chat_voice_prep)
            "VOICE_PROGRESS" -> when {
                pct < 0 -> null
                ev.optBoolean("generating", true) && line.tag == "talking" -> a.getString(R.string.chat_voice_talk_pct, pct)
                ev.optBoolean("generating", true) -> a.getString(R.string.chat_voice_gen, pct)
                line.tag == "talking" -> a.getString(R.string.chat_voice_talk)
                else -> null
            }
            "VOICE_READY", "VOICE_STARTED" -> {
                line.tag = "talking"
                if (ev.optString("source") == CapriNeural.ID && pct in 0..99) a.getString(R.string.chat_voice_talk_pct, pct)
                else a.getString(R.string.chat_voice_talk)
            }
            "VOICE_FINISHED", "VOICE_CANCELLED", "VOICE_ERROR", "VOICE_UNAVAILABLE" -> {
                line.visibility = View.GONE
                voiceSrc.remove(line)
                return
            }
            else -> null
        } ?: return
        val src = voiceSrc[line]
        line.setTextColor(srcColor(src))
        line.text = srcName(src)?.let { "$text · $it" } ?: text
        line.visibility = View.VISIBLE
    }

    fun status() {
        val on = CapriService.running
        statusLine.text = a.getString(when {
            waiting != null -> R.string.chat_typing
            !on -> R.string.chat_asleep
            !Ears.conversation -> R.string.chat_online
            Ears.status == "busy" -> R.string.voice_busy
            Ears.status == "needmodel" -> R.string.neural_ears_title
            else -> R.string.chat_in_call
        }).uppercase()
        statusLine.setTextColor(if (on || waiting != null) Hud.GREEN else Hud.PAPER_3)
    }

    /** Your history with her, the last of it (bubble chats over your screen too). */
    private fun load() {
        list.removeAllViews()
        animateNew = false
        val log = ChatLog.forConv(a, Conversations.active(a))
        if (log.length() == 0) bubble(a.getString(R.string.chat_hello, CapriSettings.name(a).ifBlank { a.getString(R.string.chat_you) }).replace(", .", "."), false, "grin")
        var lastDay = ""
        val day = java.text.DateFormat.getDateInstance(java.text.DateFormat.MEDIUM)
        for (i in maxOf(0, log.length() - 80) until log.length()) {
            val e = log.optJSONObject(i) ?: continue
            val d = day.format(java.util.Date(e.optLong("at")))
            if (d != lastDay) { lastDay = d; dayLine(d) }
            val q = e.optString("q").trim()
            if (q.isNotEmpty()) bubble(q, true, null)
            bubble(e.optString("a"), false, null)
        }
        scroll.post { scroll.fullScroll(View.FOCUS_DOWN) }
        animateNew = true
    }

    private var animateNew = false

    /** (1.17) Softly down to the newest line, instead of jumping. */
    private fun toEnd() {
        scroll.post {
            val y = (list.height - scroll.height + scroll.paddingBottom).coerceAtLeast(0)
            if (Math.abs(y - scroll.scrollY) > ui.dpi(900)) scroll.scrollTo(0, y) else scroll.smoothScrollTo(0, y)
        }
    }

    private fun dayLine(d: String) {
        list.addView(ui.text("// ${d.uppercase()}", 10f, Hud.PAPER_3, ui.mono).apply {
            gravity = Gravity.CENTER
            letterSpacing = 0.12f
        }, ui.block(10).apply { bottomMargin = ui.dpi(2) })
    }

    private fun bubble(text: String, mine: Boolean, face: String?): TextView {
        val row = ui.row().apply { gravity = (if (mine) Gravity.END else Gravity.START) or Gravity.BOTTOM }
        if (!mine) row.addView(ImageView(a).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            (face?.let { ui.face(it) } ?: ui.face("smug"))?.let { setImageBitmap(it) }
        }, LinearLayout.LayoutParams(ui.dpi(30), ui.dpi(30)).apply { rightMargin = ui.dpi(6) })
        val t = ui.text(text, 15.5f, if (mine) Hud.INK else Hud.PAPER, ui.body).apply {
            setLineSpacing(0f, 1.2f)
            setTextIsSelectable(true)
            background = if (mine) Hud.Plate(Hud.YELLOW, Hud.YELLOW, cut = ui.dp(8f), stroke = 0f, offset = 0f)
            else Hud.Plate(Hud.INK_2, Hud.MANE, cut = ui.dp(8f), stroke = ui.dp(1f), offset = 0f)
            setPadding(ui.dpi(14), ui.dpi(10), ui.dpi(14), ui.dpi(11))
            maxWidth = (a.resources.displayMetrics.widthPixels * 0.78).toInt()
        }
        row.addView(t, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        // (1.12.0, Emma) your picture next to yours, like hers next to hers
        if (mine) row.addView(Profile.Avatar(a), LinearLayout.LayoutParams(ui.dpi(30), ui.dpi(30)).apply { leftMargin = ui.dpi(6) })
        list.addView(row, ui.block(10))
        // (1.17) a new line slides up 10 dp and fades in (160 ms), never the old history on opening
        if (animateNew) {
            row.alpha = 0f
            row.translationY = ui.dp(10f)
            row.animate().alpha(1f).translationY(0f).setDuration(160)
                .setInterpolator(android.view.animation.DecelerateInterpolator(1.6f)).start()
        }
        return t
    }

    /** (1.17.0) A message from a button of the app («Revisar a Capri»): written and sent as if you typed it. */
    fun say(text: String) {
        field.setText(text)
        send()
    }

    private fun send() {
        val text = field.text.toString().trim()
        if (text.isEmpty() || waiting != null) return
        // Emma's beta code (Beta.kt): checked quietly, never shown, never sent to the AI
        if (Beta.looksLikeCode(text)) {
            field.setText("")
            Threads.make {
                val why = Beta.unlock(a, text)
                a.runOnUiThread {
                    if (why == null) { Toast.makeText(a, "Canal beta activado. Míralo en Actualizaciones.", Toast.LENGTH_LONG).show(); (a as? MainActivity)?.betaChanged() }
                    else Toast.makeText(a, why, Toast.LENGTH_LONG).show()
                }
            }.start()
            return
        }
        if (!Settings.canDrawOverlays(a)) {
            Toast.makeText(a, R.string.ob_need_overlay, Toast.LENGTH_LONG).show()
            return
        }
        field.setText("")
        // Keep the full value for AppChat, but make a large paste readable as an attachment chip.
        val shown = if (text.length > 2000) "📎 pegado.txt\n${text.take(700)}${if (text.length > 700) "…" else ""}" else text
        dropUndo()
        bubble(shown, true, null)
        Conversations.autoName(a, Conversations.active(a), text)
        showConv()
        val wasOn = CapriService.running
        if (!wasOn) Overlay.quietIntro = true // (1.17) she wakes at her normal size, not the huge intro over the messages
        waiting = AppChat.ask(a, text)
        typingBubble = bubble("•", false, "thinking").also { it.post(dots) }
        if (!wasOn) bubble(a.getString(R.string.chat_waking), false, "wide").alpha = 0.7f
        status()
        toEnd()
        list.removeCallbacks(giveUp)
        list.postDelayed(giveUp, 150_000)
    }

    /** (1.12.0) A file from the 📎: your bubble with its name, and her answer here when it comes (share.js). */
    fun attached(label: String): String {
        val id = System.currentTimeMillis().toString()
        if (waiting != null) return id
        bubble(label, true, null)
        waiting = id
        typingBubble = bubble("•", false, "thinking").also { it.post(dots) }
        status()
        toEnd()
        list.removeCallbacks(giveUp)
        list.postDelayed(giveUp, 150_000)
        return id
    }

    /** (1.11.8) Her answer as it's written, in the bubble that was dots: you read it before her voice says it. */
    private fun partial(id: String, text: String) {
        if (id != waiting || text.isBlank()) return
        val tb = typingBubble ?: return
        tb.removeCallbacks(dots)
        tb.text = text
        toEnd()
    }

    private fun answered(r: AppChat.Reply) {
        if (r.id != waiting) return
        waiting = null
        list.removeCallbacks(giveUp)
        typingBubble?.let { tb ->
            tb.removeCallbacks(dots)
            tb.text = r.text
            ((tb.parent as? LinearLayout)?.getChildAt(0) as? ImageView)?.let { img -> ui.face(r.face)?.let { img.setImageBitmap(it) } }
            ui.glitchIn(tb)
            if (r.image.isNotBlank()) showGeneratedImage(r.image, tb.parent as? LinearLayout)
            // (1.11.8) her voice's line under it (hidden until her voice says how it goes)
            val row = tb.parent as? View
            var below: View? = row // (1.17) the undo row goes under this, after the voice line when there is one
            if (r.ok && row != null) {
                val id = "app-${r.id}"
                val line = ui.text("", 11f, Hud.GREEN, ui.mono).apply {
                    letterSpacing = 0.06f
                    visibility = View.GONE
                    setPadding(ui.dpi(36), 0, 0, 0)
                }
                list.addView(line, list.indexOfChild(row) + 1, ui.block(2))
                below = line
                voiceLines.keys.retainAll { it == id || voiceLines[it]?.visibility == View.VISIBLE }
                voiceLines[id] = line
                voiceLast[id]?.let { showVoice(line, it) }
            }
            // (1.17) «Deshacer» under her answer, when she just saved a change (appchat.js: undo, undoId); one tap takes it back
            if (r.ok && r.undo.isNotBlank() && row != null && below != null) {
                dropUndo()
                val holder = ui.row().apply { setPadding(ui.dpi(36), 0, 0, 0) }
                val undoBtn = ui.button(r.undo, Ui.Kind.LINE) {
                    list.removeView(holder)
                    if (undoRow === holder) undoRow = null
                    AppChat.undo(a, r.undoId)
                }.apply { alpha = 0.9f }
                holder.addView(undoBtn, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
                list.addView(holder, list.indexOfChild(below) + 1, ui.block(2))
                undoRow = holder
            }
        }
        typingBubble = null
        ui.face(r.face)?.let { headFace.setImageBitmap(it) }
        status()
        toEnd()
    }

    /** (1.17) The «Deshacer» row of the last answer leaves the list (a new message, or a newer answer with its own). */
    private fun dropUndo() {
        undoRow?.let { list.removeView(it) }
        undoRow = null
    }

    /** Pollinations/custom image results are downloaded off the UI thread. Tapping opens the
     * system viewer, which provides the standard save/share actions without extra permissions. */
    private fun showGeneratedImage(url: String, row: LinearLayout?) {
        // (1.17.0) a picture Capri drew or asked an AI for is a file in her cache ("file:<name>", ImageFiles.kt): tap opens it in ibisPaint (or the chooser)
        if (row != null && url.startsWith("file:")) {
            val name = url.removePrefix("file:")
            val file = ImageFiles.file(a, name) ?: return
            val image = ImageView(a).apply {
                adjustViewBounds = true
                scaleType = ImageView.ScaleType.FIT_CENTER
                contentDescription = a.getString(R.string.chat_generated_image)
                setPadding(ui.dpi(6), ui.dpi(6), ui.dpi(6), ui.dpi(6))
                setOnClickListener { ImageFiles.open(a, name, ImageFiles.ibisInstalled(a)) }
            }
            row.addView(image, 0, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(260)))
            Threads.make {
                runCatching {
                    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    BitmapFactory.decodeFile(file.path, bounds)
                    val opts = BitmapFactory.Options().apply { inSampleSize = (maxOf(bounds.outWidth, bounds.outHeight) / 1024).coerceAtLeast(1) }
                    BitmapFactory.decodeFile(file.path, opts)
                }.getOrNull()?.let { bitmap -> a.runOnUiThread { image.setImageBitmap(bitmap) } }
            }.start()
            return
        }
        if (row == null || !url.startsWith("https://", true)) return
        val image = ImageView(a).apply {
            adjustViewBounds = true
            scaleType = ImageView.ScaleType.CENTER_CROP
            contentDescription = a.getString(R.string.chat_generated_image)
            setPadding(ui.dpi(6), ui.dpi(6), ui.dpi(6), ui.dpi(6))
            setOnClickListener { runCatching { a.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) } }
        }
        row.addView(image, 0, LinearLayout.LayoutParams(MATCH_PARENT, ui.dpi(260)))
        Threads.make {
            runCatching { java.net.URL(url).openStream().use { BitmapFactory.decodeStream(it) } }.getOrNull()?.let { bitmap ->
                a.runOnUiThread { image.setImageBitmap(bitmap) }
            }
        }.start()
    }
}
