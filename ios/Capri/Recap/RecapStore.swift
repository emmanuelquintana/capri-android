import Foundation

// Tu recap (1.16) en iPhone: tus cifras con Capri, guardadas solo en este teléfono (UserDefaults, claves
// «capri.recap.*»). Nada se envía. Son las claves de Recap.kt de Android: first, days, chat, voice, pets, games,
// gameBest, acts, focusMin, music, convos y since; además seen (la campanita ya se abrió) y offered (la oferta
// tras 1.16 ya se hizo). Los ganchos suman en los sitios que ya existen; RecapPage.swift lee snapshot() para la
// página recap.html (la misma que en Android).

enum RecapStore {
    /// Los contadores que la capa web y la app pueden sumar; cualquier otra clave se ignora.
    static let counters: Set<String> = ["chat", "voice", "pets", "games", "acts", "focusMin", "music", "convos"]

    /// Los enlaces de Emma que el recap abre (solo estos, como Recap.LINKS).
    static let links: [String: String] = [
        "tiktok": "https://www.tiktok.com/@emma180516_",
        "instagram": "https://www.instagram.com/emmanuel__torre",
        "discord": "https://discord.gg/AeS7ccArY",
    ]

    private static let prefix = "capri.recap."
    private static let dayMs: Double = 86_400_000
    private static let maxDays = 400
    /// UserDefaults es seguro entre hilos, pero las lecturas y escrituras que van juntas (contar y guardar) van con este cerrojo.
    private static let lock = NSLock()

    /// Fechas locales YYYY-MM-DD (los días en que abriste Capri). Solo se usan con `lock`.
    private static let localDays: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    /// Las mismas fechas leídas en UTC, para contar las rachas (como Recap.streak). Solo se usan con `lock`.
    private static let utcDays: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(identifier: "UTC")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    /// La versión instalada, sin el sufijo de prueba («1.16.0-beta» da «1.16.0»).
    static var appVersion: String {
        let raw = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0"
        return raw.components(separatedBy: "-").first ?? raw
    }

    private static func key(_ name: String) -> String {
        prefix + name
    }

    /// La primera vez que se usa: la fecha y la versión con la que empezó. Una instalación limpia no tiene nada de
    /// Capri guardado; una actualización sí, y entonces se marca «1.0» (no es nueva). Es una heurística: iOS no da la
    /// fecha de instalación. Llamar siempre con `lock` tomado.
    private static func ensureFirst(_ defaults: UserDefaults, now: Date, version: String) {
        guard defaults.object(forKey: key("first")) == nil else { return }
        let hadData = defaults.dictionaryRepresentation().keys.contains { $0.hasPrefix("capri.") && !$0.hasPrefix(prefix) }
        defaults.set(now.timeIntervalSince1970 * 1000, forKey: key("first"))
        defaults.set(hadData ? "1.0" : version, forKey: key("since"))
    }

    /// Suma `n` a una cifra de este almacén.
    static func bump(_ name: String, _ n: Int = 1, defaults: UserDefaults = .standard) {
        guard n > 0 else { return }
        lock.lock()
        defer { lock.unlock() }
        defaults.set(defaults.integer(forKey: key(name)) + n, forKey: key(name))
    }

    /// Lo que pide la capa web («recap:bump»): solo los contadores conocidos.
    static func count(_ name: String, defaults: UserDefaults = .standard) {
        guard counters.contains(name) else { return }
        bump(name, defaults: defaults)
    }

    /// Una vez al abrir Capri: el día entra en la lista de días que la usaste (máximo 400, los más recientes).
    static func bumpDay(now: Date = Date(), defaults: UserDefaults = .standard) {
        lock.lock()
        defer { lock.unlock() }
        ensureFirst(defaults, now: now, version: appVersion)
        let day = localDays.string(from: now)
        var list = days(defaults)
        guard !list.contains(day) else { return }
        list = Array((list + [day]).sorted().suffix(maxDays))
        defaults.set(list.joined(separator: ","), forKey: key("days"))
    }

    /// Una partida terminada (games.html, «played»): una más, y una más de ese juego (para el favorito).
    static func game(_ id: String, defaults: UserDefaults = .standard) {
        let game = String(id.trimmingCharacters(in: .whitespacesAndNewlines).prefix(24))
        guard !game.isEmpty else { return }
        bump("games", defaults: defaults)
        lock.lock()
        defer { lock.unlock() }
        var best = defaults.dictionary(forKey: key("gameBest")) as? [String: Int] ?? [:]
        best[game, default: 0] += 1
        defaults.set(best, forKey: key("gameBest"))
    }

    /// Una actividad o un pomodoro que terminó (ActivityStore): una más, y sus minutos si era de concentración.
    static func activityEnded(kind: String, minutes: Int, defaults: UserDefaults = .standard) {
        bump("acts", defaults: defaults)
        if ["focus", "study", "work"].contains(kind) {
            bump("focusMin", max(0, minutes), defaults: defaults)
        }
    }

    /// La campanita muestra «Tu recap» hasta que lo abras una vez.
    static func unseen(defaults: UserDefaults = .standard) -> Bool {
        !defaults.bool(forKey: key("seen"))
    }

    static func markSeen(defaults: UserDefaults = .standard) {
        defaults.set(true, forKey: key("seen"))
    }

    /// La oferta única tras actualizar a 1.16 («¿Quieres ver tu recap?»). Nunca abre nada sola, y una instalación
    /// nueva (que empezó ya en 1.16) no la recibe.
    static func offerDue(defaults: UserDefaults = .standard) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        ensureFirst(defaults, now: Date(), version: appVersion)
        guard !defaults.bool(forKey: key("offered")), appVersion.hasPrefix("1.16") else { return false }
        return (defaults.string(forKey: key("since")) ?? "1.0") == "1.0"
    }

    static func markOffered(defaults: UserDefaults = .standard) {
        defaults.set(true, forKey: key("offered"))
    }

    /// Los días de la lista guardada (YYYY-MM-DD separados por comas). Llamar con `lock` tomado.
    private static func days(_ defaults: UserDefaults) -> [String] {
        (defaults.string(forKey: key("days")) ?? "")
            .split(separator: ",")
            .map(String.init)
            .filter { $0.count == 10 }
    }

    /// La racha más larga de días seguidos, en UTC (como Recap.streak). Llamar con `lock` tomado.
    private static func streak(_ list: [String]) -> Int {
        let numbers = Set(list.compactMap { utcDays.date(from: $0) }
            .map { Int(($0.timeIntervalSince1970 / 86_400).rounded()) })
            .sorted()
        var best = 0
        var run = 0
        var previous: Int?
        for number in numbers {
            if let last = previous, number - last == 1 {
                run += 1
            } else {
                run = 1
            }
            best = max(best, run)
            previous = number
        }
        return best
    }

    /// Lo que Capri ya guardaba antes de que existieran los contadores (1.16.1, como Recap.snapshot en Android).
    /// Se lee ANTES de tomar `lock`: addChat llama a bump(), que lo toma, así que leer dentro se trabaría.
    private struct Existing {
        var chatAts: [Double] = []     // la fecha (ms) de cada mensaje del chat guardado
        var said = 0                   // mensajes tuyos en la memoria de conversación (las veces que hablamos)
        var convCount = 0              // conversaciones, sin el Chat principal
        var facts: [String] = []       // lo que recuerda de ti (memory.json «facts»), en el orden guardado
    }

    private static func existing() -> Existing {
        var out = Existing()
        out.chatAts = BridgeStorage.chatLog().compactMap { entry -> Double? in
            let at = (entry["at"] as? NSNumber)?.doubleValue ?? 0
            return at > 0 ? at : nil
        }
        let memory = BridgeStorage.loadMemory() ?? [:]
        let history = memory["history"] as? [[String: Any]] ?? []
        out.said = history.filter { ($0["role"] as? String) == "user" }.count
        out.facts = (memory["facts"] as? [Any] ?? []).compactMap { $0 as? String }.filter { !$0.isEmpty }
        // Conversations.kt guarda el archivo en Application Support/capri/conversations.json (sin MainActor aquí).
        if let data = BridgeStorage.readData("conversations.json"),
           let file = try? JSONDecoder().decode(ConvFile.self, from: data) {
            out.convCount = file.items.filter { $0.id != "main" }.count
        }
        return out
    }

    /// Lo que se dice de un dato: sin saltos ni espacios dobles, y no más de 120 letras (como Recap.snapshot).
    static func factText(_ raw: String) -> String {
        raw.components(separatedBy: .whitespacesAndNewlines)
            .filter { !$0.isEmpty }
            .joined(separator: " ")
            .prefix(120)
            .trimmingCharacters(in: .whitespaces)
    }

    /// Todas las cifras ya calculadas, con las claves de Recap.snapshot. La página añade «name», «callName»,
    /// «muted» y «speak» (RecapPage.setUp). «facts» son hasta 3 datos, y «factsCount» cuántos hay en total.
    static func snapshot(now: Date = Date(), defaults: UserDefaults = .standard) -> [String: Any] {
        let old = existing()
        lock.lock()
        defer { lock.unlock() }
        ensureFirst(defaults, now: now, version: appVersion)
        // Los días y la primera vez también salen de las fechas del chat guardado (sin escribirlas).
        let chatDays = Set(old.chatAts.map { localDays.string(from: Date(timeIntervalSince1970: $0 / 1000)) })
        let chatFirst = old.chatAts.min()
        let stored = defaults.double(forKey: key("first"))
        let first = min(stored, chatFirst ?? Double.greatestFiniteMagnitude)
        let list = Array(Set(days(defaults)).union(chatDays)).sorted()
        let best = defaults.dictionary(forKey: key("gameBest")) as? [String: Int] ?? [:]
        // El favorito: el que más veces, y con empate el de nombre menor (así siempre sale el mismo).
        let top = best.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }.first
        func total(_ name: String) -> Int {
            defaults.integer(forKey: key(name))
        }
        let facts = old.facts.prefix(3).map { factText($0) }
        return [
            "daysTogether": Int((now.timeIntervalSince1970 * 1000 - first) / dayMs) + 1,
            "daysUsed": list.count,
            "streak": streak(list),
            "chat": max(total("chat"), old.chatAts.count),
            "voice": max(total("voice"), old.said),
            "pets": total("pets"),
            "games": total("games"),
            "topGame": top?.key ?? "",
            "topGameTimes": top?.value ?? 0,
            "acts": total("acts"),
            "focusMin": total("focusMin"),
            "music": total("music"),
            "convos": max(total("convos"), old.convCount),
            "first": first,
            "since": defaults.string(forKey: key("since")) ?? "1.0",
            "version": appVersion,
            "facts": facts,
            "factsCount": old.facts.count,
        ]
    }
}
