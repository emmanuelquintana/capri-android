import Foundation

/// Modo llamada (1.17 en Android, 1.18 en iPhone). Port puro de app/src/main/assets/android/callmode-core.js: sin ventana,
/// sin red y sin reloj. El azar (`rand`, de 0 a 1) y el tiempo (`now`, en milisegundos) llegan como parámetros, así las
/// pruebas (CallModeTests) son deterministas. Mismas frases para colgar y para pedir la llamada en los 9 idiomas, misma
/// normalización (minúsculas, sin acentos ni signos), mismos tiempos y las mismas reglas que la versión de Android.
public enum CallMode {
    // MARK: - Normalización

    /// Minúsculas, sin acentos ni signos y con espacios sencillos.
    public static func norm(_ text: String) -> String {
        let folded = text.lowercased().folding(options: [.diacriticInsensitive], locale: nil)
        var out = ""
        for scalar in folded.unicodeScalars {
            if CharacterSet.letters.contains(scalar) || CharacterSet.decimalDigits.contains(scalar)
                || CharacterSet.whitespacesAndNewlines.contains(scalar) {
                out.unicodeScalars.append(scalar)
            } else {
                out.append(" ")
            }
        }
        return out.split(whereSeparator: { $0 == " " || $0.isWhitespace }).joined(separator: " ")
    }

    /// Si el patrón (una expresión regular de ICU, como en la versión de Android) encuentra algo en el texto.
    private static func hits(_ pattern: String, _ text: String) -> Bool {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return false }
        return regex.firstMatch(in: text, options: [], range: NSRange(text.startIndex..., in: text)) != nil
    }

    // MARK: - Colgar

    /// «cuelga», «adiós», «bye»… dichos solos o al final de una frase corta. El último es el de japonés (se mira sin normalizar).
    private static let byePatterns: [String] = [
        #"^(?:ok |okay |bueno |bien |vale )?(?:cuelga|colgar|cuelgo|termina(?:r)? la llamada|termina(?:mos)? la llamada|fin de la llamada|corta la llamada|cortar|adios|chao|chau|hasta luego|nos vemos|hablamos luego|luego hablamos|me voy)(?: capri| ya| por ahora)?$"#,
        #"^(?:ok |okay |alright |well )?(?:hang up|end (?:the )?call|bye(?: bye)?|goodbye|good bye|see you|see you later|talk (?:to you )?later|gotta go|i have to go)(?: capri| now| for now)?$"#,
        #"^(?:raccroche|fin de l appel|termine l appel|au revoir|salut|a plus|a bientot|je dois y aller)(?: capri)?$"#,
        #"^(?:desliga|encerrar a chamada|encerra a chamada|tchau|ate logo|ate mais|falou|preciso ir)(?: capri)?$"#,
        #"^(?:auflegen|beende den anruf|anruf beenden|tschuss|tschus|bis spater|auf wiedersehen|ciao)(?: capri)?$"#,
        #"^(?:riaggancia|termina la chiamata|fine chiamata|arrivederci|a dopo|devo andare)(?: capri)?$"#,
        #"^(?:положи трубку|заверши звонок|пока|до свидания|до встречи|мне пора)(?: капри)?$"#,
        #"^(?:cup may|ket thuc cuoc goi|tam biet|hen gap lai|minh phai di)(?: capri)?$"#,
        #"^(?:電話を切って|通話を終了|切るね|ばいばい|バイバイ|またね|さようなら|じゃあね)$"#,
    ]

    /// «cuelga», «hang up», «bye»… dicho solo o al final de una frase corta: la llamada termina.
    public static func wantsHangUp(_ text: String) -> Bool {
        // Como raw de la versión de Android: minúsculas y sin espacios ni signos (para el japonés).
        let raw = text.lowercased().filter { !($0.isWhitespace || ".,!?。！？、".contains($0)) }
        let t = norm(text)
        guard !t.isEmpty, t.split(separator: " ").count <= 6 else { return false }
        if byePatterns.contains(where: { hits($0, t) }) { return true }
        if let japanese = byePatterns.last { return hits(japanese, raw) }
        return false
    }

    // MARK: - Pedir la llamada

    /// «llámame», «modo llamada», «hablemos por llamada»… (sin anclar: basta con que aparezca).
    private static let startPattern = #"(?:modo llamada|llamada contigo|llamame|hablemos por llamada|hablemos como en una llamada|call mode|call me|let s have a call|let s talk like a call|mode appel|appelle moi|modo chamada|me liga|ligue pra mim|anrufmodus|ruf mich an|modalita chiamata|chiamami|режим звонка|позвони мне|chế độ gọi|gọi cho tôi|通話モード|私に電話して|電話で話そう)"#

    /// «llama a mamá»: llamar a otra persona no cuenta.
    private static let callSomeonePattern = #"^(?:llama|call|appelle|liga|ruf|chiama|позвони)\s+(?:a|al|to|au)\s"#

    /// «llámame» / «modo llamada» / «call me»: pide el modo llamada.
    public static func wantsCall(_ text: String) -> Bool {
        let t = norm(text)
        return hits(startPattern, t) && !hits(callSomeonePattern, t)
    }

    // MARK: - Nunca lo mismo dos veces

    private static func words(_ line: String) -> [String] {
        norm(line).split(separator: " ").map(String.init).filter { $0.count >= 3 }
    }

    /// Verdadero cuando `line` dice (casi) lo que alguna de `recent`: el 70 % de sus palabras ya están.
    public static func repeats(_ line: String, recent: [String] = []) -> Bool {
        let a = words(line)
        if a.count < 3 {
            return recent.contains { norm($0) == norm(line) }
        }
        let set = Set(a)
        return recent.contains { r in
            let b = Set(words(r))
            if b.count < 3 { return false }
            let hit = set.filter { b.contains($0) }.count
            return Double(hit) / Double(max(set.count, b.count)) >= 0.7
        }
    }

    /// Lo que ella dijo hace poco en la llamada, la más nueva al final; guarda 8.
    public static func remember(_ recent: [String], _ line: String) -> [String] {
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        return Array((recent + [trimmed]).filter { !$0.isEmpty }.suffix(8))
    }

    // MARK: - Cuándo toma la iniciativa

    /// Tras quedarte callado, ella habla: primero a los ~14 s, luego cada espera crece (para no dar la lata). Tras dos sin
    /// respuesta pregunta si sigues ahí y un poco después cuelga. Tiempos en milisegundos.
    public enum Timing {
        public static let first: Double = 14_000
        public static let grow: Double = 1.6
        public static let maxWait: Double = 60_000
        public static let checkAfter = 2
        public static let endAfter = 3
    }

    public enum Speaker: String, Equatable, Sendable {
        case you, her
    }

    public struct Call: Equatable, Sendable {
        public var at: Double
        public var quietSince: Double
        public var tries: Int
        public var lastBy: Speaker
        public var ended: Bool

        public init(at: Double, quietSince: Double, tries: Int, lastBy: Speaker, ended: Bool) {
            self.at = at
            self.quietSince = quietSince
            self.tries = tries
            self.lastBy = lastBy
            self.ended = ended
        }
    }

    public static func newCall(now: Double = 0) -> Call {
        Call(at: now, quietSince: now, tries: 0, lastBy: .you, ended: false)
    }

    /// Se actualiza cuando habla uno de los dos. Si hablas tú, el contador de iniciativas vuelve a cero.
    public static func spoke(_ call: inout Call, by: Speaker, now: Double) {
        call.quietSince = now
        call.lastBy = by
        if by == .you { call.tries = 0 }
    }

    /// La espera hasta su siguiente iniciativa, con algo de azar (`rand` de 0 a 1) para que no sea un reloj.
    public static func waitFor(tries: Int, rand: Double = 0.5) -> Double {
        let base = min(Timing.maxWait, Timing.first * pow(Timing.grow, Double(tries)))
        return (base * (0.8 + rand * 0.4)).rounded()
    }

    /// Qué hacer ahora: `idle` (nada), `start` (abre la llamada con su propia frase; el núcleo no lo devuelve, la llamada
    /// empieza al pedirla), `initiative` (saca un tema), `check` (¿sigues ahí?) o `end` (cuelga). Solo si nadie habla
    /// y nada está en curso.
    public enum Step: String, Equatable, Sendable {
        case idle, start, initiative, check, end
    }

    public static func next(_ call: Call, now: Double, busy: Bool = false, rand: Double = 0.5) -> Step {
        if call.ended || busy { return .idle }
        if now - call.quietSince < waitFor(tries: call.tries, rand: rand) { return .idle }
        if call.tries >= Timing.endAfter { return .end }
        if call.tries == Timing.checkAfter { return .check }
        return .initiative
    }

    // MARK: - El tema de cada iniciativa y la nota para la IA

    /// El ángulo de cada iniciativa: a la IA se le pide uno de estos, para que no se repitan de un turno a otro.
    public static let angles: [String] = [
        "ask something about the user's day or how they feel, tied to what you two talked about",
        "follow up on something said earlier in the conversation",
        "share a small thought, opinion or curiosity of your own, then ask what they think",
        #"bring up something fun: a game, a song, a silly "what if" question"#,
        "notice something about the time of day or what the user might be doing, and comment on it",
        "tell a very short, light anecdote in your voice and ask if it ever happened to them",
    ]

    public static func angle(for tries: Int, seed: Int = 0) -> String {
        angles[(abs(seed) + tries) % angles.count]
    }

    /// La nota que se añade a la petición de la IA mientras dura la llamada (en inglés: es para el modelo, nunca se dice).
    public static func callNote(recent: [String] = [], language: String = "", initiative: String = "") -> String {
        var lines = [
            "Right now you are on a live voice call with the user, like a phone call between friends. Speak out loud: one to three short natural sentences, no lists, no markdown, never read out a text.",
            #"Sound like a person: react first ("ah", "mm", "oh no"), vary how you start your sentences, and do not wait for the user to lead every time. Sometimes ask back, sometimes just comment. Never repeat a phrase you already used in this call."#,
        ]
        if !recent.isEmpty {
            let quoted = recent.suffix(6).map { "\"\($0.prefix(90))\"" }.joined(separator: " | ")
            lines.append("Lines you already said in this call (do not repeat or rephrase them): \(quoted)")
        }
        if !initiative.isEmpty {
            lines.append("The user has been quiet for a while, so take the initiative: \(initiative).")
        }
        if !language.isEmpty { lines.append(language) }
        return lines.joined(separator: " ")
    }

    // MARK: - Frases fijas (cuando no hay IA o falló), por idioma

    /// Clase de frase: check, end, bye, hello, fill y busy (busy solo en español e inglés, como en Android).
    public static let lines: [String: [String: [String]]] = [
        "es": [
            "check": ["¿Sigues ahí?", "¿Hola? ¿Me escuchas?", "Oye, ¿todo bien por allá?"],
            "end": ["Parece que estás ocupado, te dejo. Llámame cuando quieras.", "Voy a colgar para no estorbar. Aquí estoy cuando quieras."],
            "bye": ["Va, cuídate mucho. ¡Hasta luego!", "Ok, nos hablamos luego. ¡Besos!", "¡Chao! Aquí estaré."],
            "busy": ["Ahorita no puedo abrir la llamada: el micrófono está ocupado o estoy en modo juego."],
            "hello": ["¡Ya estoy en la llamada! Cuéntame, ¿qué tal?", "¡Hola! Ya te escucho, dime.", "Aló, aló. ¿Cómo va tu día?"],
            "fill": ["Mmm, déjame pensar…", "A ver, a ver…", "Pues mira…"],
        ],
        "en": [
            "check": ["Are you still there?", "Hello? Can you hear me?", "Hey, everything okay over there?"],
            "end": ["Looks like you're busy, I'll let you go. Call me whenever.", "I'll hang up so I don't bother you. I'm here when you want."],
            "bye": ["Okay, take care! Talk later.", "Alright, bye for now!", "Bye! I'll be here."],
            "busy": ["I can't start the call right now: the mic is busy or I'm in game mode."],
            "hello": ["I'm on the call! So, how's it going?", "Hi! I can hear you, go ahead.", "Hello, hello. How's your day?"],
            "fill": ["Hmm, let me think…", "Well, let's see…", "So…"],
        ],
        "fr": [
            "check": ["Tu es toujours là ?", "Allô ? Tu m'entends ?", "Hé, tout va bien ?"],
            "end": ["Tu as l'air occupé, je te laisse. Rappelle-moi quand tu veux.", "Je raccroche pour ne pas te déranger. Je suis là quand tu veux."],
            "bye": ["D'accord, prends soin de toi. À plus !", "Ok, à bientôt !", "Salut ! Je reste là."],
            "hello": ["Je suis en ligne ! Alors, ça va ?", "Salut ! Je t'écoute, dis-moi.", "Allô, allô. Ta journée ?"],
            "fill": ["Hmm, laisse-moi réfléchir…", "Voyons voir…", "Alors…"],
        ],
        "pt": [
            "check": ["Ainda está aí?", "Alô? Está me ouvindo?", "Ei, tá tudo bem aí?"],
            "end": ["Parece que você está ocupado, vou te deixar. Me chama quando quiser.", "Vou desligar pra não atrapalhar. Estou aqui quando quiser."],
            "bye": ["Tá, se cuida! Até mais.", "Ok, tchau por agora!", "Tchau! Fico por aqui."],
            "hello": ["Já estou na ligação! E aí, como vai?", "Oi! Estou te ouvindo, fala.", "Alô, alô. Como está o seu dia?"],
            "fill": ["Hmm, deixa eu pensar…", "Vamos ver…", "Então…"],
        ],
        "de": [
            "check": ["Bist du noch da?", "Hallo? Hörst du mich?", "Hey, alles okay bei dir?"],
            "end": ["Du scheinst beschäftigt zu sein, ich lege auf. Ruf mich an, wann du willst.", "Ich lege auf, um nicht zu stören. Ich bin da, wenn du willst."],
            "bye": ["Okay, pass auf dich auf! Bis später.", "Alles klar, tschüss!", "Tschüss! Ich bin hier."],
            "hello": ["Ich bin im Anruf! Na, wie geht's?", "Hi! Ich höre dich, sprich.", "Hallo, hallo. Wie läuft dein Tag?"],
            "fill": ["Hmm, lass mich nachdenken…", "Mal sehen…", "Also…"],
        ],
        "it": [
            "check": ["Ci sei ancora?", "Pronto? Mi senti?", "Ehi, tutto bene lì?"],
            "end": ["Sembri occupato, ti lascio. Chiamami quando vuoi.", "Riattacco per non disturbare. Sono qui quando vuoi."],
            "bye": ["Ok, stammi bene! A dopo.", "Va bene, ciao per ora!", "Ciao! Resto qui."],
            "hello": ["Sono in chiamata! Allora, come va?", "Ciao! Ti sento, dimmi.", "Pronto, pronto. Com'è la giornata?"],
            "fill": ["Mmm, fammi pensare…", "Vediamo…", "Allora…"],
        ],
        "ru": [
            "check": ["Ты ещё здесь?", "Алло? Ты меня слышишь?", "Эй, всё в порядке?"],
            "end": ["Похоже, ты занят, не буду мешать. Звони, когда захочешь.", "Положу трубку, чтобы не мешать. Я здесь, когда нужно."],
            "bye": ["Ладно, береги себя! Пока.", "Хорошо, до скорого!", "Пока! Я буду тут."],
            "hello": ["Я на связи! Ну как ты?", "Привет! Я тебя слышу, говори.", "Алло, алло. Как проходит день?"],
            "fill": ["Хм, дай подумать…", "Так, посмотрим…", "Ну…"],
        ],
        "vi": [
            "check": ["Bạn còn đó không?", "Alo? Bạn nghe mình không?", "Này, mọi thứ ổn chứ?"],
            "end": ["Có vẻ bạn đang bận, mình cúp máy nhé. Gọi mình khi nào bạn muốn.", "Mình cúp máy để không làm phiền. Mình luôn ở đây."],
            "bye": ["Ừ, giữ gìn sức khỏe nhé! Hẹn gặp lại.", "Được rồi, tạm biệt nhé!", "Tạm biệt! Mình ở đây."],
            "hello": ["Mình đã vào cuộc gọi rồi! Dạo này sao rồi?", "Chào! Mình nghe đây, nói đi.", "Alo, alo. Hôm nay của bạn thế nào?"],
            "fill": ["Ừm, để mình nghĩ…", "Để xem nào…", "Thì…"],
        ],
        "ja": [
            "check": ["まだいる？", "もしもし？聞こえてる？", "ねえ、大丈夫？"],
            "end": ["忙しそうだから切るね。いつでも呼んでね。", "邪魔しないように切るね。いつでもここにいるよ。"],
            "bye": ["うん、気をつけてね！またね。", "わかった、じゃあね！", "ばいばい！待ってるよ。"],
            "hello": ["通話つながったよ！どう、元気？", "やあ！聞こえてるよ、話して。", "もしもし。今日はどうだった？"],
            "fill": ["うーん、ちょっと考えるね…", "えっと…", "そうだなあ…"],
        ],
    ]

    /// Una de sus frases fijas de esa clase, que no sea una de `recent` si hay otra. Sin idioma conocido, la inglesa.
    public static func fixed(_ kind: String, lang: String, recent: [String] = [], rand: () -> Double = { Double.random(in: 0..<1) }) -> String {
        let pool = (lines[lang] ?? lines["en"] ?? [:])[kind] ?? []
        let fresh = pool.filter { !repeats($0, recent: recent) }
        let from = fresh.isEmpty ? pool : fresh
        guard !from.isEmpty else { return "" }
        return from[min(from.count - 1, Int(rand() * Double(from.count)))]
    }
}
