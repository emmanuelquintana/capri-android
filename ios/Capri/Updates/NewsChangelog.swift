import Foundation

// MARK: - Registro de cambios

/// Un cambio de CHANGELOG.md. Las líneas que son solo un título en negrita («**🛠 Errores corregidos**») son encabezados.
struct NewsChange: Identifiable {
    let id: Int
    let text: String
    let isHeading: Bool
}

/// Una versión del registro, con sus líneas en el orden del archivo (lo nuevo primero).
struct NewsRelease: Identifiable {
    let id: String
    let lines: [NewsChange]

    /// Cuenta como Android: los cambios, sin los encabezados.
    var changeCount: Int {
        lines.filter { !$0.isHeading }.count
    }
}

/// Lee CHANGELOG.md del bundle (el mismo archivo que Android incluye en el APK) y deja las 8 últimas versiones,
/// como la lista de Android. Si el archivo no está en el bundle, la lista sale vacía.
enum NewsChangelog {
    static func load() -> [NewsRelease] {
        let lang = ChatProviderText.lang()
        // Los 9 idiomas: changelog/<idioma>.md (el español es CHANGELOG.md, el mismo archivo que Android incluye en el APK).
        let localized = lang == "es" ? nil : Bundle.main.url(forResource: lang, withExtension: "md", subdirectory: "changelog")
        guard let url = localized ?? Bundle.main.url(forResource: "CHANGELOG", withExtension: "md"),
              let text = try? String(contentsOf: url, encoding: .utf8) else {
            return []
        }
        // (1.18) La 1.18.0 va primero: el parche de iPhone (1.17.3) es anterior y queda después de ella.
        var all = parse(text)
        let patch = iPhonePatch(lang: lang)
        all.insert(patch, at: all.first?.id == "1.18.0" ? 1 : 0)
        return Array(all.prefix(8)).map { onlyWhatIPhoneHas($0, lang: lang) }
    }

    /// (1.17) Los cambios de la 1.17.0 que iPhone sí tiene, por su posición en el registro (es igual en los 9 idiomas:
    /// 75 líneas). Lo que solo existe en Android (cuenta, enlace con la PC, avisos de correo y de llamadas, modo llamada,
    /// tamaño, Android 7…) no se muestra. Otras versiones se dejan tal cual.
    static let iPhone117: Set<Int> = [
        0, 2, 3, 5, 6, 7, 9, 11, 13, 17, 24, 26, 28, 32, 33, 35, 36, 38, 42, 46, 47, 48, 50, 56, 57, 59, 60, 64, 65, 66, 68, 69,
    ]

    /// (1.17.1) Notas de la versión de iPhone que Android no tiene (el parche es solo de iPhone), en los 9 idiomas.
    static func iPhonePatch(lang: String) -> NewsRelease {
        let heads = [
            "es": "🛠️ Errores corregidos", "en": "🛠️ Bug fixes", "fr": "🛠️ Corrections", "pt": "🛠️ Erros corrigidos",
            "ru": "🛠️ Исправления", "vi": "🛠️ Sửa lỗi", "ja": "🛠️ 修正", "de": "🛠️ Fehlerbehebungen", "it": "🛠️ Correzioni",
        ]
        let items = [
            "es": "**Activado y Desactivado en tu idioma:** los interruptores de Ajustes y de los ajustes recomendados ya salen en el idioma de la app, no siempre en español.",
            "en": "**On and Off in your language:** the switches in Settings and in the recommended settings now show in the app's language, not always in Spanish.",
            "fr": "**Activé et Désactivé dans ta langue :** les interrupteurs des Réglages et des réglages recommandés s'affichent dans la langue de l'app, plus toujours en espagnol.",
            "pt": "**Ligado e Desligado no seu idioma:** os interruptores dos Ajustes e dos ajustes recomendados agora aparecem no idioma do app, não sempre em espanhol.",
            "ru": "**«Вкл.» и «Выкл.» на твоём языке:** переключатели в настройках и в рекомендуемых настройках теперь на языке приложения, а не всегда на испанском.",
            "vi": "**Bật và Tắt theo ngôn ngữ của bạn:** các công tắc trong Cài đặt và cài đặt đề xuất giờ hiện theo ngôn ngữ của ứng dụng, không còn luôn bằng tiếng Tây Ban Nha.",
            "ja": "**オン・オフがあなたの言語で表示されます:** 設定とおすすめ設定のスイッチが、いつもスペイン語ではなくアプリの言語で表示されます。",
            "de": "**An und Aus in deiner Sprache:** Die Schalter in den Einstellungen und in den empfohlenen Einstellungen erscheinen jetzt in der Sprache der App, nicht mehr immer auf Spanisch.",
            "it": "**Attivo e Spento nella tua lingua:** gli interruttori delle Impostazioni e delle impostazioni consigliate ora compaiono nella lingua dell'app, non sempre in spagnolo.",
        ]
        let items2 = [
            "es": "**Ajustes en tu idioma:** las pantallas de Ajustes de iPhone ya salen completas en el idioma de la app (los 9 idiomas), no solo en español.",
            "en": "**Settings in your language:** the iPhone Settings screens now show fully in the app's language (all 9 languages), not just in Spanish.",
            "fr": "**Réglages dans ta langue :** les écrans de Réglages de l'iPhone s'affichent désormais entièrement dans la langue de l'app (les 9 langues), plus seulement en espagnol.",
            "pt": "**Ajustes no seu idioma:** as telas de Ajustes do iPhone agora aparecem completas no idioma do app (os 9 idiomas), não só em espanhol.",
            "ru": "**Настройки на твоём языке:** экраны настроек на iPhone теперь полностью на языке приложения (все 9 языков), а не только на испанском.",
            "vi": "**Cài đặt theo ngôn ngữ của bạn:** các màn hình Cài đặt trên iPhone giờ hiện đầy đủ theo ngôn ngữ của ứng dụng (cả 9 ngôn ngữ), không chỉ tiếng Tây Ban Nha.",
            "ja": "**設定があなたの言語で表示されます:** iPhoneの設定画面が、スペイン語だけでなくアプリの言語（9言語すべて）で完全に表示されます。",
            "de": "**Einstellungen in deiner Sprache:** Die Einstellungsbildschirme auf dem iPhone erscheinen jetzt vollständig in der Sprache der App (alle 9 Sprachen), nicht nur auf Spanisch.",
            "it": "**Impostazioni nella tua lingua:** le schermate delle Impostazioni su iPhone ora compaiono per intero nella lingua dell'app (tutte e 9 le lingue), non solo in spagnolo.",
        ]
        let items3 = [
            "es": "**Bajar su voz ya funciona:** a algunas personas la descarga de sus frases grabadas terminaba en error y no se instalaban. Ahora se instalan todas.",
            "en": "**Downloading her voice works now:** for some people the download of her recorded phrases ended in an error and they were not installed. Now all of them install.",
            "fr": "**Télécharger sa voix fonctionne :** pour certaines personnes, le téléchargement de ses phrases enregistrées se terminait par une erreur et elles ne s'installaient pas. Maintenant elles s'installent toutes.",
            "pt": "**Baixar a voz dela funciona:** para algumas pessoas o download das frases gravadas terminava em erro e elas não eram instaladas. Agora todas são instaladas.",
            "ru": "**Загрузка её голоса снова работает:** у некоторых людей загрузка её записанных фраз заканчивалась ошибкой, и они не устанавливались. Теперь устанавливаются все.",
            "vi": "**Tải giọng cô ấy đã chạy được:** với một số người, việc tải các câu thu âm kết thúc bằng lỗi và không được cài đặt. Giờ tất cả đều được cài.",
            "ja": "**彼女の声をダウンロードできるようになりました:** 一部の人では、録音フレーズのダウンロードがエラーで終わり、インストールされませんでした。すべてインストールされます。",
            "de": "**Ihre Stimme herunterladen funktioniert:** Bei manchen Leuten endete der Download ihrer aufgenommenen Sätze mit einem Fehler und sie wurden nicht installiert. Jetzt werden alle installiert.",
            "it": "**Scaricare la sua voce funziona:** per alcune persone il download delle sue frasi registrate finiva con un errore e non venivano installate. Ora si installano tutte.",
        ]
        let head = heads[lang] ?? heads["en"] ?? ""
        let item = items[lang] ?? items["en"] ?? ""
        let item2 = items2[lang] ?? items2["en"] ?? ""
        let item3 = items3[lang] ?? items3["en"] ?? ""
        return NewsRelease(id: "1.17.3", lines: [
            NewsChange(id: 0, text: "**\(head)**", isHeading: true),
            NewsChange(id: 1, text: item3, isHeading: false),
            NewsChange(id: 2, text: item2, isHeading: false),
            NewsChange(id: 3, text: item, isHeading: false),
        ])
    }

    /// (1.18) Los cambios de la 1.18.0 que iPhone sí tiene, por su posición en el registro (35 líneas en los 9 idiomas):
    /// sin el reloj (Wear OS) ni el modo coche. Se agregan las novedades que solo existen en iPhone o que ya estaban en Android.
    static let iPhone118: Set<Int> = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 19, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34]

    /// (1.18) Lo nuevo de iPhone en la 1.18.0 (modo llamada, enlace con la PC, cuenta cifrada y Siri), en los 9 idiomas.
    static let iPhone118Extra: [String: [String]] = [
            "es": ["**Modo llamada:** di «llámame» y habla seguido sin repetir «Capri»; si te callas, ella toma la iniciativa, y cuelgas con «cuelga». Solo con la app abierta.", "**Enlace con tu PC:** vincula tu PC con un código y manda fotos, enlaces y textos por tu Wi-Fi (Ajustes › Celular ↔ PC). Solo recoge lo que mande la PC mientras Capri esté abierta.", "**Cuenta con copia cifrada:** entra con tu correo, guarda tu memoria y tus ajustes en la nube y, si quieres, cífralos con un código solo tuyo (también tus claves de IA). Bloquea la app con Face ID o tu código.", "**Capri con Siri:** di «Oye Siri, habla con Capri» o ponla en el botón de acción o en Atajos."],
            "en": ["**Call mode:** say “call me” and talk on without repeating “Capri”; if you go quiet she takes the initiative, and you hang up with “hang up”. Only while the app is open.", "**PC link:** link your PC with a code and send photos, links and texts over your Wi-Fi (Settings › Phone ↔ PC). It only picks up what the PC sends while Capri is open.", "**Account with an encrypted copy:** sign in with your email, save your memory and settings in the cloud and, if you want, encrypt them with a code only you have (your AI keys too). Lock the app with Face ID or your passcode.", "**Capri with Siri:** say “Hey Siri, talk to Capri” or put her on the Action button or in Shortcuts."],
            "fr": ["**Mode appel :** dis « appelle-moi » et parle sans répéter « Capri » ; si tu te tais, elle prend l’initiative, et tu raccroches avec « raccroche ». Seulement quand l’app est ouverte.", "**Lien avec ton PC :** associe ton PC avec un code et envoie photos, liens et textes par ton Wi-Fi (Réglages › Téléphone ↔ PC). Elle ne récupère que ce que le PC envoie quand Capri est ouverte.", "**Compte avec copie chiffrée :** connecte-toi avec ton e-mail, sauvegarde ta mémoire et tes réglages dans le cloud et, si tu veux, chiffre-les avec un code que toi seul as (tes clés d’IA aussi). Verrouille l’app avec Face ID ou ton code.", "**Capri avec Siri :** dis « Dis Siri, parle à Capri » ou mets-la sur le bouton Action ou dans Raccourcis."],
            "pt": ["**Modo chamada:** diga «me liga» e fale direto sem repetir «Capri»; se você ficar quieto, ela toma a iniciativa, e você desliga com «desliga». Só com o app aberto.", "**Vínculo com seu PC:** vincule seu PC com um código e envie fotos, links e textos pelo seu Wi-Fi (Ajustes › Celular ↔ PC). Só recebe o que o PC enviar enquanto a Capri estiver aberta.", "**Conta com cópia criptografada:** entre com seu e-mail, guarde sua memória e seus ajustes na nuvem e, se quiser, criptografe-os com um código só seu (suas chaves de IA também). Bloqueie o app com Face ID ou seu código.", "**Capri com a Siri:** diga «E aí Siri, fale com a Capri» ou coloque-a no botão de Ação ou nos Atalhos."],
            "ru": ["**Режим звонка:** скажи «позвони мне» и говори без повторения «Капри»; если замолчишь, она проявит инициативу, а закончить можно словом «положи трубку». Только при открытом приложении.", "**Связь с ПК:** свяжи свой ПК кодом и отправляй фото, ссылки и тексты по Wi-Fi (Настройки › Телефон ↔ ПК). Принимает только то, что ПК отправит, пока Капри открыта.", "**Аккаунт с зашифрованной копией:** войди по почте, сохрани память и настройки в облаке и, если хочешь, зашифруй их кодом, который знаешь только ты (ключи ИИ тоже). Блокируй приложение через Face ID или код-пароль.", "**Капри с Siri:** скажи «Привет, Siri, поговори с Капри» или поставь её на кнопку действия или в Быстрые команды."],
            "vi": ["**Chế độ gọi:** nói «gọi cho tôi» và cứ nói tiếp mà không cần lặp lại «Capri»; nếu bạn im lặng, cô ấy sẽ chủ động, và bạn dập máy bằng «cúp máy». Chỉ khi ứng dụng đang mở.", "**Liên kết với PC:** liên kết PC bằng một mã và gửi ảnh, liên kết, văn bản qua Wi-Fi (Cài đặt › Điện thoại ↔ PC). Chỉ nhận những gì PC gửi khi Capri đang mở.", "**Tài khoản có bản sao mã hóa:** đăng nhập bằng email, lưu bộ nhớ và cài đặt lên đám mây và, nếu muốn, mã hóa bằng mã chỉ mình bạn có (cả khóa AI). Khóa ứng dụng bằng Face ID hoặc mật mã.", "**Capri với Siri:** nói «Hey Siri, nói chuyện với Capri» hoặc đặt cô ấy vào nút Tác vụ hoặc Phím tắt."],
            "ja": ["**通話モード:** 「電話して」と言えば、「Capri」と繰り返さずに話し続けられます。黙るとCapriから話しかけ、「切って」で終わります。アプリを開いている間だけ。", "**PCとのリンク:** コードでPCをリンクして、Wi-Fiで写真・リンク・テキストを送れます（設定 › スマホ ↔ PC）。Capriを開いている間にPCが送ったものだけ受け取ります。", "**暗号化コピー付きアカウント:** メールでログインし、記憶と設定をクラウドに保存。希望すれば、あなただけのコードで暗号化できます（AIのキーも）。Face IDかパスコードでアプリをロックできます。", "**CapriとSiri:** 「Hey Siri、Capriと話して」と言うか、アクションボタンやショートカットに設定できます。"],
            "de": ["**Anrufmodus:** sag „ruf mich an“ und sprich weiter, ohne „Capri“ zu wiederholen; wenn du still bist, ergreift sie die Initiative, und mit „auflegen“ beendest du das Gespräch. Nur bei geöffneter App.", "**PC-Verbindung:** verbinde deinen PC mit einem Code und sende Fotos, Links und Texte über dein WLAN (Einstellungen › Handy ↔ PC). Es kommt nur an, was der PC sendet, solange Capri geöffnet ist.", "**Konto mit verschlüsselter Kopie:** melde dich mit deiner E-Mail an, speichere Gedächtnis und Einstellungen in der Cloud und verschlüssele sie auf Wunsch mit einem Code, den nur du hast (auch deine KI-Schlüssel). Sperre die App mit Face ID oder deinem Code.", "**Capri mit Siri:** sag „Hey Siri, sprich mit Capri“ oder lege sie auf die Aktionstaste oder in die Kurzbefehle."],
            "it": ["**Modalità chiamata:** di’ «chiamami» e parla di seguito senza ripetere «Capri»; se taci, prende lei l’iniziativa, e chiudi con «riaggancia». Solo con l’app aperta.", "**Collegamento con il PC:** collega il tuo PC con un codice e invia foto, link e testi tramite il Wi-Fi (Impostazioni › Cellulare ↔ PC). Riceve solo ciò che il PC invia mentre Capri è aperta.", "**Account con copia cifrata:** accedi con la tua e-mail, salva memoria e impostazioni nel cloud e, se vuoi, cifrale con un codice solo tuo (anche le chiavi dell’IA). Blocca l’app con Face ID o il tuo codice.", "**Capri con Siri:** di’ «Ehi Siri, parla con Capri» oppure mettila sul tasto Azione o nei Comandi rapidi."],
    ]

    static func onlyWhatIPhoneHas(_ release: NewsRelease, lang: String = "es") -> NewsRelease {
        if release.id == "1.18.0", release.lines.count == 35 {
            let kept = release.lines.enumerated().filter { iPhone118.contains($0.offset) }.map(\.element)
            let extra = iPhone118Extra[lang] ?? iPhone118Extra["en"] ?? []
            var out: [NewsChange] = []
            for (index, change) in kept.enumerated() {
                out.append(NewsChange(id: out.count, text: change.text, isHeading: change.isHeading))
                if index == 0 {
                    for text in extra { out.append(NewsChange(id: out.count, text: text, isHeading: false)) }
                }
            }
            return NewsRelease(id: release.id, lines: out)
        }
        guard release.id == "1.17.0", release.lines.count == 75 else { return release }
        let kept = release.lines.enumerated().filter { iPhone117.contains($0.offset) }.map(\.element)
        return NewsRelease(id: release.id, lines: kept)
    }

    /// Formato: «## 1.13.11» abre una versión y «- texto» es un cambio.
    static func parse(_ text: String) -> [NewsRelease] {
        var releases: [NewsRelease] = []
        var version: String?
        var lines: [NewsChange] = []

        for raw in text.components(separatedBy: .newlines) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.hasPrefix("## ") {
                if let current = version {
                    releases.append(NewsRelease(id: current, lines: lines))
                }
                version = String(line.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                lines = []
            } else if line.hasPrefix("- "), version != nil {
                let body = String(line.dropFirst(2)).trimmingCharacters(in: .whitespaces)
                let isHeading = body.count > 4 && body.hasPrefix("**") && body.hasSuffix("**")
                lines.append(NewsChange(id: lines.count, text: body, isHeading: isHeading))
            }
        }
        if let current = version {
            releases.append(NewsRelease(id: current, lines: lines))
        }
        return releases
    }
}
