import Foundation
import OSLog
import UIKit

/// Métodos del puente que iOS sí implementa con datos y APIs propios (ver HostBridge.kt para el de Android).
/// Los que no están aquí van a UnsupportedHandlers.swift, y los de red a FetchHandler.swift.
enum CoreHandlers {
    static let handled: Set<String> = [
        "log",
        "config:load", "config:save",
        "lang:app",
        "memory:load", "memory:save",
        "keys:seal", "keys:open",
        "clipboard:read",
        "device:info",
        "battery:now",
        "open:url",
        "overlay:haptic", "overlay:ready", "overlay:alive",
        "saver:set",
        "chatlog:add",
        "conv:state",
        "notes:allowed",
        "diag:read", "diag:clear",
    ]
}

/// Registro de diagnóstico: las últimas 500 líneas que escriben la página (ConsoleCapture) y el puente, en
/// Application Support/capri/diag.log. Lo lee DiagnosticView (Ajustes › Diagnóstico) y se puede copiar o compartir.
enum DiagLog {
    static let maxLines = 500
    static let fileName = "diag.log"
    private static let lock = NSLock()
    private static let stamps: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "HH:mm:ss.SSS"
        return f
    }()

    /// Añade una línea «hora nivel texto» (nivel I, W o E, como en Android). Los saltos de línea se aplanan.
    static func append(level: String, text: String) {
        let flat = text.replacingOccurrences(of: "\n", with: " / ").prefix(2000)
        let tag = level.isEmpty ? "E" : level
        lock.lock()
        defer { lock.unlock() }
        var all = readUnlocked()
        all.append("\(stamps.string(from: Date())) \(tag) \(flat)")
        if all.count > maxLines {
            all.removeFirst(all.count - maxLines)
        }
        try? writeUnlocked(all)
    }

    static func lines() -> [String] {
        lock.lock()
        defer { lock.unlock() }
        return readUnlocked()
    }

    static func clear() {
        lock.lock()
        defer { lock.unlock() }
        try? FileManager.default.removeItem(at: BridgeStorage.url(fileName))
    }

    /// Llamar solo con `lock` tomado.
    private static func readUnlocked() -> [String] {
        guard let text = try? String(contentsOf: BridgeStorage.url(fileName), encoding: .utf8) else { return [] }
        return text.split(separator: "\n", omittingEmptySubsequences: true).map(String.init)
    }

    /// Llamar solo con `lock` tomado.
    private static func writeUnlocked(_ lines: [String]) throws {
        let text = lines.joined(separator: "\n") + "\n"
        try text.write(to: BridgeStorage.url(fileName), atomically: true, encoding: .utf8)
    }
}

/// Lectura tolerante de los args (llegan como objeto JSON; un valor ausente es nil o vacío).
enum BridgeArgs {
    static func object(_ value: Any?) -> [String: Any] {
        value as? [String: Any] ?? [:]
    }

    static func string(_ value: Any?, _ key: String) -> String {
        object(value)[key] as? String ?? ""
    }

    static func bool(_ value: Any?, _ key: String) -> Bool {
        object(value)[key] as? Bool ?? false
    }

    static func double(_ value: Any?, _ key: String) -> Double? {
        (object(value)[key] as? NSNumber)?.doubleValue
    }
}

/// Idioma de la app (Lang.kt): "auto" o uno de los idiomas traducidos. La elección se guarda en UserDefaults
/// con la clave "uiLang", como la preferencia "uiLang" de Android.
enum BridgeLanguage {
    /// Mismos códigos que Lang.LANGS en Android.
    static let langs = ["es", "en", "fr", "pt", "ru", "vi", "ja", "de", "it"]
    /// El idioma de base de los recursos (values/ sin sufijo) es el inglés, así que es el respaldo.
    static let fallback = "en"
    private static let key = "uiLang"

    /// El idioma del dispositivo si está entre los traducidos; si no, el respaldo.
    static var deviceLang: String {
        let code = String((Locale.preferredLanguages.first ?? fallback).prefix(2)).lowercased()
        return langs.contains(code) ? code : fallback
    }

    /// Lang.forHer: el idioma que ve la página. Si la app ya tiene uno elegido, manda ese; si no, se toma el de
    /// config.json. Un "auto" se resuelve con el idioma del dispositivo.
    static func forHer(saved: String) -> String {
        let defaults = UserDefaults.standard
        let lang: String
        if let picked = defaults.string(forKey: key) {
            lang = picked
        } else if langs.contains(saved) {
            defaults.set(saved, forKey: key)
            lang = saved
        } else {
            lang = "auto"
        }
        return lang == "auto" ? deviceLang : lang
    }

    /// Lang.setApp: solo acepta "auto" o un idioma de la lista.
    static func setApp(_ lang: String) {
        guard lang == "auto" || langs.contains(lang) else { return }
        UserDefaults.standard.set(lang, forKey: key)
    }
}

private let coreLogger = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "core")

/// Modelo como "iPhone16,1" (el identificador del hardware, como Build.MODEL en Android).
private func machineIdentifier() -> String {
    var info = utsname()
    uname(&info)
    let bytes = withUnsafeBytes(of: &info.machine) { raw in
        Array(raw.prefix { $0 != 0 })
    }
    return String(decoding: bytes, as: UTF8.self)
}

/// Registra los handlers de CoreHandlers.handled. Cada uno responde al método con el mismo nombre que Android.
func registerCoreHandlers(_ bridge: CapriBridge) {
    bridge.register("log") { args in
        let level = BridgeArgs.string(args, "level")
        let text = BridgeArgs.string(args, "text")
        DiagLog.append(level: level, text: text)
        switch level {
        case "W": coreLogger.warning("\(text, privacy: .private)")
        case "I": coreLogger.info("\(text, privacy: .private)")
        default: coreLogger.error("\(text, privacy: .private)")
        }
        return NSNull()
    }

    bridge.register("config:load") { _ in
        var config = BridgeStorage.readConfig()
        let saved = config["lang"] as? String ?? "auto"
        config["lang"] = BridgeLanguage.forHer(saved: saved)
        return config
    }

    bridge.register("config:save") { args in
        // La página guarda su copia completa: los cambios hechos en nativo que aún no conoce se reaplican.
        try BridgeStorage.writeConfig(AppConfig.shared.overlayPending(onto: BridgeArgs.object(args)))
        await MainActor.run { ReminderScheduler.shared.askIfNeeded() } // (1.18) permiso de avisos al crear el primer recordatorio
        return NSNull()
    }

    bridge.register("lang:app") { args in
        BridgeLanguage.setApp(BridgeArgs.string(args, "lang"))
        return NSNull()
    }

    bridge.register("memory:load") { _ in
        if let memory = BridgeStorage.loadMemory() {
            return memory
        }
        return NSNull()
    }

    bridge.register("memory:save") { args in
        let data = try JSONSerialization.data(withJSONObject: BridgeArgs.object(args), options: [])
        try BridgeStorage.saveMemory(data)
        return NSNull()
    }

    bridge.register("keys:seal") { args in
        try BridgeStorage.seal(BridgeArgs.string(args, "value"))
    }

    bridge.register("keys:open") { args in
        BridgeStorage.open(BridgeArgs.string(args, "value"))
    }

    // "Pegar" en la caja de clave de la página: el texto copiado, sin espacios alrededor (como Android).
    bridge.register("clipboard:read") { _ in
        let text: String = await MainActor.run { UIPasteboard.general.string ?? "" }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    bridge.register("device:info") { _ in
        let model = machineIdentifier()
        let info: [String: Any] = await MainActor.run {
            let device = UIDevice.current
            let size = UIScreen.main.bounds.size
            return [
                "lang": Locale.preferredLanguages.first ?? BridgeLanguage.fallback,
                "platform": "ios",
                "model": model,
                "device": device.model,
                "ios": device.systemVersion,
                "width": Double(size.width),
                "height": Double(size.height),
                "scale": Double(UIScreen.main.scale),
                "ram": Int(ProcessInfo.processInfo.physicalMemory),
                "termux": false,
                "roblox": false,
            ]
        }
        return info
    }

    // La batería se responde con el evento de Android: "battery:update" {percent, charging, full}.
    bridge.register("battery:now") { _ in
        let payload: [String: Any]? = await MainActor.run {
            let device = UIDevice.current
            device.isBatteryMonitoringEnabled = true
            let level = device.batteryLevel
            guard level >= 0 else { return nil }
            let state = device.batteryState
            return [
                "percent": Int((level * 100).rounded()),
                "charging": state == .charging || state == .full,
                "full": state == .full,
            ]
        }
        if let payload {
            bridge.emit("battery:update", payload)
        }
        return NSNull()
    }

    // Enlaces como en Actions.openUrl: sin esquema, javascript:, file: ni content: (esquemas que no se abren).
    bridge.register("open:url") { args in
        let raw = BridgeArgs.string(args, "url").trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: raw),
              let scheme = url.scheme?.lowercased(),
              !scheme.isEmpty,
              !["javascript", "file", "content"].contains(scheme) else {
            throw CapriBridgeError(message: "not a link", code: "bad_url")
        }
        let opened: Bool = await withCheckedContinuation { continuation in
            Task { @MainActor in
                UIApplication.shared.open(url, options: [:]) { success in
                    continuation.resume(returning: success)
                }
            }
        }
        if !opened {
            throw CapriBridgeError(message: "could not open", code: "open_failed")
        }
        return NSNull()
    }

    bridge.register("overlay:ready") { _ in true }
    bridge.register("overlay:alive") { _ in true }

    // Un toque de háptica como el de Android (overlay.haptic).
    bridge.register("overlay:haptic") { _ in
        await MainActor.run {
            let generator = UIImpactFeedbackGenerator(style: .medium)
            generator.impactOccurred()
        }
        return NSNull()
    }

    // El ahorro de batería de Android no tiene equivalente que la app pueda activar en iOS: se acepta y no hace nada.
    bridge.register("saver:set") { _ in NSNull() }

    // El registro de diagnóstico (DiagLog): lo lee DiagnosticView y la página puede pedirlo.
    bridge.register("diag:read") { _ in
        DiagLog.lines()
    }

    bridge.register("diag:clear") { _ in
        DiagLog.clear()
        return NSNull()
    }

    bridge.register("chatlog:add") { args in
        let at = BridgeArgs.double(args, "at").map { Int64($0) } ?? Int64(Date().timeIntervalSince1970 * 1000)
        let answer = BridgeArgs.string(args, "a")
        // Como ChatLog.add (Android): va a su conversación («c»; si no viene, la abierta) y esa sube arriba de la lista.
        let asked = BridgeArgs.string(args, "c")
        let conv = await MainActor.run { () -> String in
            let id = asked.isEmpty ? Conversations.shared.activeId : asked
            if !answer.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Conversations.shared.touch(id, at: at)
            }
            return id
        }
        try BridgeStorage.addChat(q: BridgeArgs.string(args, "q"), a: answer, at: at, conv: conv)
        return NSNull()
    }

    // iOS no da acceso a las notificaciones de otras apps: nunca está permitido.
    bridge.register("notes:allowed") { _ in false }

    registerConversationHandlers(bridge)
}
