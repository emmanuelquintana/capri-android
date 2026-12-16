import Foundation

// Copia de Capri en un ZIP (Account.snapshot / Account.restore de Android, sin cuenta). El ZIP trae:
//   copia.json  el snapshot: { v: 1, at, app, platform, config, memory, chatlog, convs }
//   LEEME.txt   una nota corta en español
// Qué incluye el snapshot en iPhone: los ajustes de config.json (sin las claves de IA, que van selladas y no salen
// de este teléfono, ni lo que es solo de este aparato), la memoria (memory.json), el chat de todas las
// conversaciones (chatlog.json, hasta ~1,5 MB, lo más nuevo) y la lista de conversaciones (conversations.json).
// No incluye (todavía): neurodanzas, cumpleaños y modo sueño en sus archivos, la imagen de perfil ni los
// trajes de la comunidad; en Android viajan y aquí no.

@MainActor
enum CopyBackup {
    static let jsonName = "copia.json"
    static let readmeName = "LEEME.txt"
    /// Igual que el límite de Android (1,5 MB de chat sin comprimir).
    static let chatLimitBytes = 1_500_000

    /// Lo que es de este aparato y no viaja (como Account.LOCAL en Android): idioma, tamaño, rendimiento, voz local…
    static let local: Set<String> = [
        "lang", "language", "scale", "displayId", "iconAt", "floatAt", "float", "perfMode", "render", "motion",
        "motionAsked", "xmas", "ollamaHost", "customUrl", "claudeCwd", "startOnBoot", "lan", "gamer", "watchScreen",
        "ghost", "ghostCards", "icon", "visible", "streaming", "saver", "voiceEngine", "voiceMode", "voiceNeuralModel",
        "voiceThreads", "voiceUnloadMin", "voiceDsp", "voiceFallback", "welcomed", "hooksCopied", "models",
        "musicPkg", "videoPkg", "pausedUntil", "autoDressAt", "streamYoutubeKey", "apiKeys", "provider",
    ]

    enum Failure: Error {
        case notCopy
        case unreadable
        case failed

        var key: CopyBackupText.Key {
            switch self {
            case .notCopy: return .notCopy
            case .unreadable: return .readFailed
            case .failed: return .importFailed
            }
        }
    }

    // MARK: - Exportar

    /// Escribe el ZIP en la carpeta temporal (como ChatExport: se borran los de más de 24 h) y devuelve su URL.
    static func exportZip(at: Int64 = nowMs()) throws -> URL {
        let json = try JSONSerialization.data(withJSONObject: snapshot(at: at), options: [.sortedKeys])
        let zip = try CopyZip.make([
            CopyZip.Entry(name: jsonName, data: json),
            CopyZip.Entry(name: readmeName, data: Data(readme(at: at).utf8)),
        ])
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent("exports", isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let old = Date().addingTimeInterval(-86_400)
        for item in (try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [] {
            if let date = try? item.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate, date < old {
                try? fm.removeItem(at: item)
            }
        }
        let url = dir.appendingPathComponent("Capri-copia-\(fileStamp(at)).zip")
        try zip.write(to: url, options: .atomic)
        return url
    }

    /// El snapshot de este teléfono (lo mismo que Account.snapshot, con las claves selladas y lo local fuera).
    static func snapshot(at: Int64) -> [String: Any] {
        var out: [String: Any] = [
            "v": 1,
            "at": at,
            "app": appVersion,
            "platform": "ios",
        ]
        var config = BridgeStorage.readConfig()
        for key in Array(config.keys) where isLocal(key) || isSealed(config[key] ?? NSNull()) {
            config.removeValue(forKey: key)
        }
        out["config"] = config
        if let memory = BridgeStorage.loadMemory() {
            out["memory"] = memory
        }
        out["chatlog"] = recentChat()
        if let convs = jsonObject(BridgeStorage.readData(Conversations.fileName)) {
            out["convs"] = convs
        }
        return out
    }

    /// Lo más nuevo del chat que cabe en chatLimitBytes (como ChatLog en Android: si es muy largo, se queda la parte nueva).
    private static func recentChat() -> [[String: Any]] {
        var kept: [[String: Any]] = []
        var size = 0
        for entry in BridgeStorage.chatLog().reversed() {
            let bytes = ((entry["q"] as? String)?.utf8.count ?? 0) + ((entry["a"] as? String)?.utf8.count ?? 0) + 64
            if size + bytes > chatLimitBytes { break }
            size += bytes
            kept.append(entry)
        }
        return Array(kept.reversed())
    }

    // MARK: - Importar

    /// Pone la copia en este teléfono: ajustes (sin lo local ni lo sellado), memoria (se sustituye), chat (se une) y
    /// conversaciones (se unen). Los ajustes llegan a la página con settings:apply; lo demás se ve al reabrir la app.
    static func restore(_ zip: Data) throws {
        let files: [String: Data]
        do {
            files = try CopyZip.read(zip)
        } catch {
            throw Failure.unreadable
        }
        guard let json = files[jsonName],
              let snap = jsonObject(json),
              (snap["v"] as? NSNumber)?.intValue == 1 else {
            throw Failure.notCopy
        }
        do {
            try mergeConfig(snap["config"] as? [String: Any] ?? [:])
            if let memory = snap["memory"] as? [String: Any],
               let data = try? JSONSerialization.data(withJSONObject: memory, options: [.sortedKeys]) {
                try BridgeStorage.saveMemory(data)
            }
            if let chat = snap["chatlog"] as? [[String: Any]] {
                try BridgeStorage.mergeChat(chat)
            }
            if let convs = snap["convs"] as? [String: Any] {
                try mergeConversations(convs)
                Conversations.shared.reloadFromDisk()
            }
        } catch {
            throw Failure.failed
        }
    }

    /// Ajustes de la copia sobre los de aquí: gana la copia, salvo lo local de este aparato y lo sellado.
    private static func mergeConfig(_ cloud: [String: Any]) throws {
        var config = BridgeStorage.readConfig()
        for (key, value) in cloud where !isLocal(key) && !isSealed(value) {
            config[key] = value
        }
        try BridgeStorage.writeConfig(config)
        CapriBridge.shared.emit("settings:apply", config)
        AppConfig.shared.objectWillChange.send()
    }

    /// Las conversaciones de las dos (como Conversations.merge): sin las borradas, por id, la de actividad más reciente.
    private static func mergeConversations(_ cloud: [String: Any]) throws {
        let mine = jsonObject(BridgeStorage.readData(Conversations.fileName)) ?? [:]
        let dead = Set(strings(mine["deleted"]) + strings(cloud["deleted"]))
        var order: [String] = []
        var byId: [String: [String: Any]] = [:]
        for source in [mine, cloud] {
            for item in (source["items"] as? [[String: Any]]) ?? [] {
                guard let id = item["id"] as? String, !id.isEmpty, !dead.contains(id) else { continue }
                if let had = byId[id] {
                    if time(item["mt"]) > time(had["mt"]) {
                        byId[id] = item
                    }
                } else {
                    order.append(id)
                    byId[id] = item
                }
            }
        }
        let items = order.compactMap { byId[$0] }
        guard !items.isEmpty else { return }
        let wanted = (mine["active"] as? String) ?? (cloud["active"] as? String) ?? Conversations.mainId
        let active = items.contains { ($0["id"] as? String) == wanted } ? wanted : (items[0]["id"] as? String ?? Conversations.mainId)
        let file: [String: Any] = ["active": active, "items": items, "deleted": dead.sorted()]
        let data = try JSONSerialization.data(withJSONObject: file, options: [.sortedKeys])
        try BridgeStorage.writeData(data, Conversations.fileName)
    }

    // MARK: - Ayudas

    /// Lo que no viaja: lo de este aparato y lo que empieza por «phoneVoice_» (como Account.local en Android).
    private static func isLocal(_ key: String) -> Bool {
        local.contains(key) || key.hasPrefix("phoneVoice_")
    }

    /// Un secreto sellado a este teléfono («enc:», «dp:» o «vault:»): nunca sale ni entra por la copia.
    private static func isSealed(_ value: Any) -> Bool {
        String(describing: value).range(of: #"(^|["\s])(enc|dp|vault):"#, options: .regularExpression) != nil
    }

    private static func jsonObject(_ data: Data?) -> [String: Any]? {
        guard let data else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    private static func strings(_ value: Any?) -> [String] {
        (value as? [String]) ?? []
    }

    private static func time(_ value: Any?) -> Int64 {
        (value as? NSNumber)?.int64Value ?? 0
    }

    private static var appVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
    }

    private nonisolated static func nowMs() -> Int64 {
        Int64(Date().timeIntervalSince1970 * 1000)
    }

    /// El LEEME del ZIP: en español, como pide la copia de Android.
    private static func readme(at: Int64) -> String {
        """
        Copia de seguridad de Capri (iPhone)
        Fecha: \(stamp(at))
        Versión de la app: \(appVersion)

        Este ZIP contiene copia.json: tus ajustes, la memoria de Capri, tus chats y tus conversaciones.
        Las claves de IA no están incluidas; se quedan en el teléfono donde las guardaste.

        Para traerla, abre Ajustes > Tú > Tu cuenta > Importar copia (ZIP) y elige este archivo.
        Los chats se unen con los que ya tengas; la memoria y los ajustes de la copia reemplazan los de ese teléfono.

        """
    }

    private static func stamp(_ at: Int64) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd HH:mm"
        return formatter.string(from: Date(timeIntervalSince1970: Double(at) / 1000))
    }

    private static func fileStamp(_ at: Int64) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd-HHmm"
        return formatter.string(from: Date(timeIntervalSince1970: Double(at) / 1000))
    }
}

/// Los textos de la copia en los 9 idiomas de la app (la misma tabla propia que RecapText; sin traducción, inglés).
enum CopyBackupText {
    enum Key: String {
        case title
        case intro
        case exportButton
        case importButton
        case importTitle
        case importText
        case importConfirm
        case cancel
        case ok
        case exportFailed
        case importDone
        case notCopy
        case readFailed
        case importFailed
    }

    static func text(_ key: Key, lang: String = currentLang()) -> String {
        guard let row = table[key] else { return "" }
        return row[lang] ?? row["en"] ?? ""
    }

    /// El idioma de la app (el mismo que las pantallas de Ajustes).
    static func currentLang() -> String {
        BridgeLanguage.forHer(saved: BridgeStorage.readConfig()["language"] as? String ?? "auto")
    }

    private static let table: [Key: [String: String]] = [
        .title: [
            "es": "Copia de seguridad", "en": "Backup", "fr": "Sauvegarde", "pt": "Cópia de segurança",
            "ru": "Резервная копия", "vi": "Sao lưu", "ja": "バックアップ", "de": "Sicherung", "it": "Copia di sicurezza",
        ],
        .intro: [
            "es": "Guarda una copia de tus ajustes, la memoria de Capri y tus chats en un archivo ZIP, o trae una de otro teléfono. No incluye tus claves de IA. No hace falta cuenta.",
            "en": "Save a copy of your settings, Capri's memory and your chats in a ZIP file, or bring one from another phone. It doesn't include your AI keys. No account needed.",
            "fr": "Enregistre une copie de tes réglages, de la mémoire de Capri et de tes chats dans un fichier ZIP, ou importe-en une d'un autre téléphone. Les clés d'IA ne sont pas incluses. Pas besoin de compte.",
            "pt": "Guarde uma cópia dos seus ajustes, da memória da Capri e dos seus chats num arquivo ZIP, ou traga uma de outro celular. As chaves de IA não entram. Não precisa de conta.",
            "ru": "Сохрани копию настроек, памяти Capri и чатов в ZIP-файл или привези копию с другого телефона. Ключи ИИ в копию не входят. Аккаунт не нужен.",
            "vi": "Lưu một bản sao cài đặt, trí nhớ của Capri và các cuộc trò chuyện vào tệp ZIP, hoặc nhập bản sao từ điện thoại khác. Không gồm khóa AI. Không cần tài khoản.",
            "ja": "設定、Capriの記憶、チャットをZIPファイルに保存したり、別の端末のコピーを読み込んだりできます。AIのキーは含まれません。アカウントは不要です。",
            "de": "Speichere deine Einstellungen, Capris Erinnerung und deine Chats in einer ZIP-Datei oder hol eine Kopie von einem anderen Telefon. KI-Schlüssel sind nicht enthalten. Kein Konto nötig.",
            "it": "Salva una copia delle impostazioni, della memoria di Capri e delle chat in un file ZIP, o portane una da un altro telefono. Le chiavi IA non sono incluse. Non serve un account.",
        ],
        .exportButton: [
            "es": "Exportar copia (ZIP)", "en": "Export copy (ZIP)", "fr": "Exporter une copie (ZIP)",
            "pt": "Exportar cópia (ZIP)", "ru": "Экспорт копии (ZIP)", "vi": "Xuất bản sao (ZIP)",
            "ja": "コピーを書き出す（ZIP）", "de": "Kopie exportieren (ZIP)", "it": "Esporta copia (ZIP)",
        ],
        .importButton: [
            "es": "Importar copia (ZIP)", "en": "Import copy (ZIP)", "fr": "Importer une copie (ZIP)",
            "pt": "Importar cópia (ZIP)", "ru": "Импорт копии (ZIP)", "vi": "Nhập bản sao (ZIP)",
            "ja": "コピーを読み込む（ZIP）", "de": "Kopie importieren (ZIP)", "it": "Importa copia (ZIP)",
        ],
        .importTitle: [
            "es": "¿Importar esta copia?", "en": "Import this copy?", "fr": "Importer cette copie ?",
            "pt": "Importar esta cópia?", "ru": "Импортировать эту копию?", "vi": "Nhập bản sao này?",
            "ja": "このコピーを読み込みますか？", "de": "Diese Kopie importieren?", "it": "Importare questa copia?",
        ],
        .importText: [
            "es": "Los ajustes de la copia reemplazan los de este teléfono, salvo lo que es solo de este teléfono (idioma, tamaño, tus claves de IA). La memoria se sustituye por la de la copia. Los chats se unen.",
            "en": "The copy's settings replace this phone's, except what belongs only to this phone (language, size, your AI keys). The memory is replaced by the copy's. Chats are merged.",
            "fr": "Les réglages de la copie remplacent ceux de ce téléphone, sauf ce qui n'appartient qu'à ce téléphone (langue, taille, tes clés d'IA). La mémoire est remplacée par celle de la copie. Les chats se fusionnent.",
            "pt": "Os ajustes da cópia substituem os deste celular, exceto o que é só deste celular (idioma, tamanho, suas chaves de IA). A memória é substituída pela da cópia. Os chats são unidos.",
            "ru": "Настройки из копии заменят настройки этого телефона, кроме того, что относится только к нему (язык, размер, твои ключи ИИ). Память заменится памятью из копии. Чаты объединятся.",
            "vi": "Cài đặt trong bản sao sẽ thay cài đặt của điện thoại này, trừ những gì chỉ thuộc về máy này (ngôn ngữ, kích thước, khóa AI của bạn). Trí nhớ sẽ được thay bằng trí nhớ trong bản sao. Các cuộc trò chuyện sẽ được gộp.",
            "ja": "コピーの設定は、この端末だけのもの（言語、大きさ、あなたのAIキー）を除いて、この端末の設定を置き換えます。記憶はコピーのものに置き換わります。チャットは統合されます。",
            "de": "Die Einstellungen der Kopie ersetzen die dieses Telefons, außer dem, was nur zu diesem Telefon gehört (Sprache, Größe, deine KI-Schlüssel). Die Erinnerung wird durch die der Kopie ersetzt. Chats werden zusammengeführt.",
            "it": "Le impostazioni della copia sostituiscono quelle di questo telefono, tranne ciò che appartiene solo a questo telefono (lingua, dimensione, le tue chiavi IA). La memoria viene sostituita da quella della copia. Le chat si uniscono.",
        ],
        .importConfirm: [
            "es": "Importar", "en": "Import", "fr": "Importer", "pt": "Importar", "ru": "Импортировать",
            "vi": "Nhập", "ja": "読み込む", "de": "Importieren", "it": "Importa",
        ],
        .cancel: [
            "es": "Cancelar", "en": "Cancel", "fr": "Annuler", "pt": "Cancelar", "ru": "Отмена", "vi": "Hủy",
            "ja": "キャンセル", "de": "Abbrechen", "it": "Annulla",
        ],
        .ok: [
            "es": "Entendido", "en": "OK", "fr": "OK", "pt": "OK", "ru": "OK", "vi": "OK", "ja": "OK", "de": "OK", "it": "OK",
        ],
        .exportFailed: [
            "es": "No se pudo preparar la copia.", "en": "Couldn't prepare the copy.", "fr": "Impossible de préparer la copie.",
            "pt": "Não foi possível preparar a cópia.", "ru": "Не удалось подготовить копию.", "vi": "Không thể chuẩn bị bản sao.",
            "ja": "コピーを用意できませんでした。", "de": "Die Kopie konnte nicht vorbereitet werden.", "it": "Impossibile preparare la copia.",
        ],
        .importDone: [
            "es": "Copia importada. Cierra y vuelve a abrir Capri para verlo todo.", "en": "Copy imported. Close and reopen Capri to see everything.",
            "fr": "Copie importée. Ferme et rouvre Capri pour tout voir.", "pt": "Cópia importada. Feche e abra a Capri de novo para ver tudo.",
            "ru": "Копия импортирована. Закрой и снова открой Capri, чтобы увидеть всё.", "vi": "Đã nhập bản sao. Hãy đóng và mở lại Capri để thấy đầy đủ.",
            "ja": "コピーを読み込みました。Capriを閉じて開き直すと全部反映されます。", "de": "Kopie importiert. Schließe Capri und öffne es neu, um alles zu sehen.",
            "it": "Copia importata. Chiudi e riapri Capri per vedere tutto.",
        ],
        .notCopy: [
            "es": "Ese archivo no es una copia de Capri.", "en": "That file isn't a Capri copy.", "fr": "Ce fichier n'est pas une copie de Capri.",
            "pt": "Esse arquivo não é uma cópia da Capri.", "ru": "Это не копия Capri.", "vi": "Tệp này không phải bản sao của Capri.",
            "ja": "このファイルはCapriのコピーではありません。", "de": "Diese Datei ist keine Capri-Kopie.", "it": "Questo file non è una copia di Capri.",
        ],
        .readFailed: [
            "es": "No se pudo leer el archivo.", "en": "Couldn't read the file.", "fr": "Impossible de lire le fichier.",
            "pt": "Não foi possível ler o arquivo.", "ru": "Не удалось прочитать файл.", "vi": "Không đọc được tệp.",
            "ja": "ファイルを読めませんでした。", "de": "Die Datei konnte nicht gelesen werden.", "it": "Impossibile leggere il file.",
        ],
        .importFailed: [
            "es": "No se pudo importar la copia.", "en": "Couldn't import the copy.", "fr": "Impossible d'importer la copie.",
            "pt": "Não foi possível importar a cópia.", "ru": "Не удалось импортировать копию.", "vi": "Không thể nhập bản sao.",
            "ja": "コピーを読み込めませんでした。", "de": "Die Kopie konnte nicht importiert werden.", "it": "Impossibile importare la copia.",
        ],
    ]
}
