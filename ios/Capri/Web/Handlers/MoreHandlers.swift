import Foundation
import UserNotifications

/// Métodos del puente que iOS implementa de verdad, con datos propios y APIs de iOS, como en Android:
/// modo sueño (Sleep.kt), alarma y temporizador (clock:set, en vez de la app Reloj), Neuro (Neuro.kt), colecciones de
/// música (MusicLibrary), y su casa por Home Assistant (HomeAssistant.kt). Lo que depende de Android (apps instaladas,
/// llamadas, contactos, control del teléfono, overlay, notificaciones de otras apps) sigue en UnsupportedHandlers.swift.
enum MoreHandlers {
    /// Métodos que registra este archivo (se restan de UnsupportedHandlers.names).
    static let handled: Set<String> = [
        "boot:set",
        "sleep:start", "sleep:stop", "sleep:state",
        "neuro:add",
        "clock:set",
        "collections-load", "collections-save",
        "home:status", "home:request",
        "focus:state", "zen:start", "zen:stop",
    ]
}

/// Registra los handlers de MoreHandlers.handled. Se llama desde CapriBridge.makeDefault() antes de UnsupportedHandlers.
func registerMoreHandlers(_ bridge: CapriBridge) {
    // Android vuelve a poner la alarma al arrancar (BootReceiver). En iOS no hay un arranque que atender.
    bridge.register("boot:set") { _ in NSNull() }

    // Modo foco de tus actividades (HostBridge.kt "focus:state"): la bandera «focusOn» la escribe la parte de
    // actividades. Sin esa bandera, Capri no se calla.
    bridge.register("focus:state") { _ in
        ["on": UserDefaults.standard.bool(forKey: "focusOn")]
    }

    // Modo Zen (Zen.kt) cuenta las apps que abres. iOS no puede ver ni vigilar otras apps (Apple lo prohíbe): aquí solo
    // responde lo que Android responde (start → true; stop → null, sin resumen). zen.js ya no le pide nada en iOS.
    // iOS: no disponible (no se ven las apps abiertas)
    bridge.register("zen:start") { _ in true }
    bridge.register("zen:stop") { _ in NSNull() }

    bridge.register("sleep:start") { args in
        await SleepStore.start(alarmMs: BridgeArgs.double(args, "alarm") ?? 0)
    }

    bridge.register("sleep:stop") { _ in
        if let night = SleepStore.stop() {
            return night
        }
        return NSNull()
    }

    // Sin pantalla que vigilar en segundo plano, las veces despierta no se cuentan en iOS: queda en 0.
    bridge.register("sleep:state") { _ in
        SleepStore.state()
    }

    bridge.register("neuro:add") { args in
        await NeuroStore.add(BridgeArgs.object(args))
    }

    bridge.register("clock:set") { args in
        await scheduleClock(args)
    }

    bridge.register("collections-load") { _ in
        CollectionsStore.load()
    }

    bridge.register("collections-save") { args in
        try CollectionsStore.save(BridgeArgs.object(args))
        return true
    }

    bridge.register("home:status") { _ in
        HomeStore.status()
    }

    bridge.register("home:request") { args in
        let typed = BridgeArgs.string(args, "method").uppercased()
        let method = typed.isEmpty ? "GET" : typed
        let raw = BridgeArgs.string(args, "body")
        let body: String? = (raw.isEmpty || raw == "null") ? nil : raw
        return await HomeStore.request(method: method, path: BridgeArgs.string(args, "path"), body: body)
    }
}

// MARK: - Avisos locales

/// Notificaciones locales para la alarma, el temporizador y las danzas de Neuro (UNUserNotificationCenter).
enum LocalNotice {
    /// Si se puede avisar. La primera vez pide permiso (solo cuando `askIfNeeded`, p. ej. al poner una alarma).
    static func allowed(askIfNeeded: Bool) async -> Bool {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            return true
        case .notDetermined:
            guard askIfNeeded else { return false }
            return (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
        default:
            return false
        }
    }

    /// Programa un aviso dentro de `seconds`. Devuelve si quedó programado.
    static func schedule(id: String, title: String, body: String, after seconds: TimeInterval, askIfNeeded: Bool) async -> Bool {
        guard seconds >= 1, await allowed(askIfNeeded: askIfNeeded) else { return false }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false)
        let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
        do {
            try await UNUserNotificationCenter.current().add(request)
            return true
        } catch {
            return false
        }
    }

    static func cancel(_ id: String) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
    }
}

/// clock:set: «alarm» (hour, minute: la próxima vez que sea esa hora) o «timer» (seconds). Es una alarma local de la app,
/// porque iOS no deja a una app poner la alarma del Reloj (Actions.setClock en Android sí).
private func scheduleClock(_ args: Any?) async -> Bool {
    switch BridgeArgs.string(args, "kind") {
    case "alarm":
        let hour = Int(BridgeArgs.double(args, "hour") ?? -1)
        let minute = Int(BridgeArgs.double(args, "minute") ?? -1)
        guard (0...23).contains(hour), (0...59).contains(minute) else { return false }
        var parts = DateComponents()
        parts.hour = hour
        parts.minute = minute
        parts.second = 0
        guard let next = Calendar.current.nextDate(after: Date(), matching: parts, matchingPolicy: .nextTime) else {
            return false
        }
        return await LocalNotice.schedule(id: "capri.clock.alarm", title: "Capri", body: "¡Es hora!",
                                          after: next.timeIntervalSinceNow, askIfNeeded: true)
    case "timer":
        let seconds = BridgeArgs.double(args, "seconds") ?? 0
        guard seconds >= 1, seconds <= 86400 else { return false }
        return await LocalNotice.schedule(id: "capri.clock.timer", title: "Capri", body: "Se acabó el temporizador.",
                                          after: seconds, askIfNeeded: true)
    default:
        return false
    }
}

// MARK: - Modo sueño (Sleep.kt)

/// Estado del modo sueño en Application Support/capri/sleep.json: { on, start, alarm (ms), nights }.
/// La alarma es una notificación local a esa hora; sin alarma no hay nada que programar.
enum SleepStore {
    static let fileName = "sleep.json"
    static let alarmID = "capri.sleep.alarm"
    /// Como Sleep.kt: las últimas 14 noches.
    static let maxNights = 14
    private static let lock = NSLock()

    /// Llamar solo con `lock` tomado.
    private static func load() -> [String: Any] {
        guard let data = BridgeStorage.readData(fileName),
              let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return [:]
        }
        return object
    }

    /// Llamar solo con `lock` tomado.
    private static func save(_ object: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: object, options: []) else { return }
        try? BridgeStorage.writeData(data, fileName)
    }

    static func state() -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        let saved = load()
        return [
            "on": (saved["on"] as? Bool) ?? false,
            "start": (saved["start"] as? Double) ?? 0,
            "alarm": (saved["alarm"] as? Double) ?? 0,
            "times": 0,
        ]
    }

    /// Buenas noches: la noche empieza ahora; la alarma a `alarmMs` (epoch en ms), o ninguna (0).
    static func start(alarmMs: Double) async -> Bool {
        let startMs = Date().timeIntervalSince1970 * 1000
        lock.lock()
        var saved = load()
        saved["on"] = true
        saved["start"] = startMs
        saved["alarm"] = alarmMs
        save(saved)
        lock.unlock()
        WidgetSync.sleep(on: true, startMs: startMs)

        if alarmMs > 0 {
            let seconds = alarmMs / 1000 - Date().timeIntervalSince1970
            _ = await LocalNotice.schedule(id: alarmID, title: "Capri", body: "¡Arriba! Ya es hora de levantarse.",
                                           after: seconds, askIfNeeded: true)
        } else {
            LocalNotice.cancel(alarmID)
        }
        return true
    }

    /// Por la mañana: la alarma se quita y la noche se guarda. Nil si la noche no estaba encendida.
    static func stop() -> [String: Any]? {
        LocalNotice.cancel(alarmID)
        // antes de tomar `lock` (WidgetSync no lo toca): la noche queda apagada para el widget
        WidgetSync.sleep(on: false, startMs: 0)
        lock.lock()
        defer { lock.unlock() }
        var saved = load()
        guard (saved["on"] as? Bool) == true else { return nil }
        let start = (saved["start"] as? Double) ?? 0
        let end = Date().timeIntervalSince1970 * 1000
        let night: [String: Any] = ["start": start, "end": end, "times": 0, "awakeMs": 0, "longestMs": 0]
        var nights = (saved["nights"] as? [[String: Any]]) ?? []
        nights.append(night)
        if nights.count > maxNights {
            nights.removeFirst(nights.count - maxNights)
        }
        saved["on"] = false
        saved["alarm"] = 0.0
        saved["nights"] = nights
        save(saved)
        return night
    }
}

// MARK: - Neuro (Neuro.kt)

/// Las danzas de Neuro que Capri graba para ti (neuro.json): las últimas 20, la más nueva primero.
enum NeuroStore {
    static let fileName = "neuro.json"
    /// Como Neuro.kt (MAX).
    static let maxItems = 20
    private static let lock = NSLock()

    static func add(_ item: [String: Any]) async -> Bool {
        let now = Date().timeIntervalSince1970 * 1000
        let id = String(Int64(now))
        var entry = item
        entry["id"] = id
        entry["seen"] = false
        entry["rating"] = 0
        if entry["at"] == nil {
            entry["at"] = Int64(now)
        }

        lock.lock()
        var list = load()
        list.insert(entry, at: 0)
        if list.count > maxItems {
            list.removeLast(list.count - maxItems)
        }
        if let data = try? JSONSerialization.data(withJSONObject: list, options: []) {
            try? BridgeStorage.writeData(data, fileName)
        }
        lock.unlock()

        let title = (item["title"] as? String) ?? ""
        _ = await LocalNotice.schedule(id: "capri.neuro.\(id)", title: "Capri",
                                       body: title.isEmpty ? "Tienes una danza nueva." : title,
                                       after: 1, askIfNeeded: false)
        return true
    }

    private static func load() -> [[String: Any]] {
        guard let data = BridgeStorage.readData(fileName),
              let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
            return []
        }
        return list
    }
}

// MARK: - Colecciones de música (MusicLibrary, «collections-load/save»)

/// Las colecciones de música (collections.json): un objeto JSON, como en Android (100 000 caracteres como máximo).
enum CollectionsStore {
    static let fileName = "collections.json"
    static let maxBytes = 100_000

    static func load() -> [String: Any] {
        guard let data = BridgeStorage.readData(fileName),
              let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return [:]
        }
        return object
    }

    static func save(_ object: [String: Any]) throws {
        let data = try JSONSerialization.data(withJSONObject: object, options: [])
        guard data.count <= maxBytes else {
            throw CapriBridgeError(message: "colecciones demasiado grandes", code: "too_big")
        }
        try BridgeStorage.writeData(data, fileName)
    }
}

// MARK: - Casa inteligente (HomeAssistant.kt)

/// Su casa por Home Assistant: la dirección y un token de larga duración, guardados en home.json (el token sellado con
/// AES-GCM, igual que las claves de la IA). Solo habla con tu propio Home Assistant: https en cualquier sitio, y http
/// solo dentro de tu red (IP privada o nombre .local), como en HomeAssistant.kt.
enum HomeStore {
    static let fileName = "home.json"

    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 15
        config.timeoutIntervalForResource = 30
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config)
    }()

    /// La dirección y el token en claro, o nil si no hay casa configurada.
    static func stored() -> (url: String, token: String)? {
        guard let data = BridgeStorage.readData(fileName),
              let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let url = object["url"] as? String, !url.isEmpty,
              let sealed = object["token"] as? String, !sealed.isEmpty else {
            return nil
        }
        let token = BridgeStorage.open(sealed)
        return token.isEmpty ? nil : (url, token)
    }

    static func status() -> [String: Any] {
        guard let saved = stored(), let host = URL(string: saved.url)?.host else {
            return ["configured": false, "host": ""]
        }
        return ["configured": true, "host": host]
    }

    /// Guarda la casa si Home Assistant responde en /api/ y acepta el token. Nil = guardada; si no, la razón
    /// (las mismas palabras que HomeAssistant.save en Android: badurl, badtoken, offline, notha…).
    static func save(rawURL: String, rawToken: String) async -> String? {
        guard let base = normalize(rawURL) else { return "badurl" }
        var token = rawToken.trimmingCharacters(in: .whitespacesAndNewlines)
        if token.hasPrefix("Bearer ") {
            token = String(token.dropFirst(7))
        }
        token = token.trimmingCharacters(in: .whitespaces)
        guard token.count >= 20 else { return "badtoken" }
        guard let url = URL(string: base + "/api/"), isAllowedURL(url) else { return "badurl" }

        var request = URLRequest(url: url)
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let code: Int
        do {
            let (_, response) = try await session.data(for: request)
            code = (response as? HTTPURLResponse)?.statusCode ?? 0
        } catch {
            return "offline"
        }
        switch code {
        case 200:
            guard let sealed = try? BridgeStorage.seal(token),
                  let data = try? JSONSerialization.data(withJSONObject: ["url": base, "token": sealed], options: []) else {
                return "keychain"
            }
            do {
                try BridgeStorage.writeData(data, fileName)
            } catch {
                return "write"
            }
            return nil
        case 401, 403:
            return "badtoken"
        case 404:
            return "notha"
        default:
            return "HTTP \(code)"
        }
    }

    /// Lo que pide la página: { status, body } (o { status: 0, error }). Solo rutas /api/ de Home Assistant, GET o POST.
    static func request(method: String, path: String, body: String?) async -> [String: Any] {
        guard let saved = stored() else { return ["status": 0, "error": "not set up"] }
        guard path.hasPrefix("/api/"), !path.contains(".."), method == "GET" || method == "POST" else {
            return ["status": 0, "error": "not allowed"]
        }
        guard let url = URL(string: saved.url + path), isAllowedURL(url) else {
            return ["status": 0, "error": "plain http is only for your own network (use https)"]
        }

        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = 15
        request.setValue("Bearer \(saved.token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body, !body.isEmpty {
            request.httpBody = Data(body.utf8)
        }

        do {
            let (data, response) = try await session.data(for: request)
            guard data.count <= 8_000_000 else { return ["status": 0, "error": "answer too large"] }
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            return ["status": code, "body": String(decoding: data, as: UTF8.self)]
        } catch {
            return ["status": 0, "error": networkFailureText(error)]
        }
    }

    // MARK: - Direcciones

    /// "192.168.1.5" → "http://192.168.1.5:8123"; "casa.ui.nabu.casa" → "https://casa.ui.nabu.casa" (como HomeAssistant.normalize).
    static func normalize(_ raw: String) -> String? {
        var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while text.hasSuffix("/") {
            text.removeLast()
        }
        if text.isEmpty { return nil }
        let lower = text.lowercased()
        if !lower.hasPrefix("http://") && !lower.hasPrefix("https://") {
            let host = String(text.prefix { $0 != "/" && $0 != ":" })
            text = (isOwnNetwork(host) ? "http://" : "https://") + text
        }
        guard var parts = URLComponents(string: text), let host = parts.host, !host.isEmpty else { return nil }
        if parts.scheme?.lowercased() == "http" && parts.port == nil {
            parts.port = 8123
        }
        parts.path = ""
        parts.query = nil
        parts.fragment = nil
        return parts.string
    }

    /// https siempre; http solo hacia tu propia red.
    static func isAllowedURL(_ url: URL) -> Bool {
        if url.scheme == "https" { return true }
        return url.scheme == "http" && isOwnNetwork(url.host ?? "")
    }

    /// Tu red: localhost, nombres .local/.lan/.home o sin punto, y IP privadas (RFC 1918, enlace local, CGNAT de Tailscale).
    static func isOwnNetwork(_ host: String) -> Bool {
        let h = host.lowercased()
        if h == "localhost" || h.hasSuffix(".local") || h.hasSuffix(".lan") || h.hasSuffix(".home")
            || h.hasSuffix(".home.arpa") || !h.contains(".") {
            return true
        }
        let parts = h.split(separator: ".", omittingEmptySubsequences: false).compactMap { Int($0) }
        guard parts.count == 4, parts.allSatisfy({ (0...255).contains($0) }) else { return false }
        let first = parts[0]
        let second = parts[1]
        return first == 127
            || first == 10
            || (first == 192 && second == 168)
            || (first == 172 && (16...31).contains(second))
            || (first == 169 && second == 254)
            || (first == 100 && (64...127).contains(second))
    }
}
