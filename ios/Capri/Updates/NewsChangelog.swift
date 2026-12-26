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
        return Array(([iPhonePatch(lang: lang)] + parse(text)).prefix(8)).map(onlyWhatIPhoneHas)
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

    static func onlyWhatIPhoneHas(_ release: NewsRelease) -> NewsRelease {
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
