import Foundation
import OSLog
import SwiftUI

// Ajustes de Capri sobre config.json (BridgeStorage), con las mismas claves y lecturas que Store.kt en
// Android: configString devuelve nil si la clave está vacía; configFlag usa el valor por defecto si la
// clave falta o no es booleana. Cada cambio se escribe de forma atómica y se envía a la página con
// `settings:apply` (config completo), como hace host.js al guardar la configuración.

final class AppConfig: ObservableObject {
    static let shared = AppConfig()

    private static let log = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "config")
    /// Serializa las lecturas-modificaciones-escrituras de set (la página también escribe config.json con config:save).
    private let lock = NSLock()

    /// Cambios hechos en nativo que la página todavía no tiene. NSNull = clave quitada.
    /// Protegido por `lock`. Se descarta cuando la página ya trae el mismo valor, o a los 120 s.
    private var pendingNative: [String: Any] = [:]
    private var pendingDates: [String: Date] = [:]
    private static let pendingTTL: TimeInterval = 120

    // MARK: - Lectura

    /// Valor booleano; el por defecto si falta o no es un booleano.
    func flag(_ key: String, _ def: Bool) -> Bool {
        BridgeStorage.readConfig()[key] as? Bool ?? def
    }

    /// Texto no vacío; nil si falta o está vacío (como Store.configString).
    func string(_ key: String) -> String? {
        guard let value = BridgeStorage.readConfig()[key] as? String, !value.isEmpty else { return nil }
        return value
    }

    func int(_ key: String, _ def: Int) -> Int {
        (BridgeStorage.readConfig()[key] as? NSNumber)?.intValue ?? def
    }

    func double(_ key: String, _ def: Double) -> Double {
        (BridgeStorage.readConfig()[key] as? NSNumber)?.doubleValue ?? def
    }

    // MARK: - Escritura

    /// Cambia una clave (nil la quita), guarda config.json de forma atómica, avisa a SwiftUI y a la página.
    func set(_ key: String, _ value: Any?) {
        // Se recuerda antes de escribir: si la página guarda su copia entre medias, no pisa este cambio.
        remember(key, value)
        guard update(key, value) != nil else {
            forget(key)
            return
        }
        notifyObservers()
        // solo el cambio (como CapriSettings.kt): la página no recibe ni reaplica todo config.json
        CapriBridge.shared.emit("settings:apply", [key: value ?? NSNull()])
    }

    /// Lo que la página necesita: texto sellado (BridgeStorage.seal/open, como las claves de API). nil si no hay o no se puede abrir.
    func sealedString(_ key: String) -> String? {
        guard let stored = string(key) else { return nil }
        let plain = BridgeStorage.open(stored)
        return plain.isEmpty ? nil : plain
    }

    /// Guarda un texto sellado. Un texto vacío quita la clave. Lanza si la Keychain no puede sellar.
    func setSealed(_ key: String, _ plain: String) throws {
        let sealed = try BridgeStorage.seal(plain)
        set(key, sealed.isEmpty ? nil : sealed)
    }

    // MARK: - Enlaces para SwiftUI

    func binding(_ key: String, default def: Bool) -> Binding<Bool> {
        Binding(
            get: { self.flag(key, def) },
            set: { self.set(key, $0) }
        )
    }

    func stringBinding(_ key: String, default def: String) -> Binding<String> {
        Binding(
            get: { self.string(key) ?? def },
            set: { self.set(key, $0) }
        )
    }

    // MARK: - Cambios pendientes frente a la página

    /// Aplica a un config.json que llega de la página (config:save) los cambios hechos en nativo que
    /// la página aún no tiene. Quita de pendientes las claves que ya llegan con el mismo valor.
    func overlayPending(onto config: [String: Any]) -> [String: Any] {
        overlay(onto: config, now: Date())
    }

    /// Recuerda un cambio nativo (NSNull si se quita la clave).
    func remember(_ key: String, _ value: Any?, now: Date = Date()) {
        lock.lock()
        defer { lock.unlock() }
        pendingNative[key] = value ?? NSNull()
        pendingDates[key] = now
    }

    /// Olvida un cambio nativo que no llegó a guardarse.
    func forget(_ key: String) {
        lock.lock()
        defer { lock.unlock() }
        pendingNative[key] = nil
        pendingDates[key] = nil
    }

    /// Lo mismo que overlayPending, con la hora como parámetro (para las pruebas).
    func overlay(onto config: [String: Any], now: Date) -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        // Se descartan los pendientes viejos para no fijar una clave para siempre.
        for key in Array(pendingDates.keys) where now.timeIntervalSince(pendingDates[key] ?? now) > Self.pendingTTL {
            pendingNative[key] = nil
            pendingDates[key] = nil
        }
        var result = config
        for key in Array(pendingNative.keys) {
            let pending = pendingNative[key]
            if Self.sameValue(config[key], pending) {
                // La página ya tiene este valor: deja de forzarlo.
                pendingNative[key] = nil
                pendingDates[key] = nil
                continue
            }
            if let pending, !(pending is NSNull) {
                result[key] = pending
            } else {
                result.removeValue(forKey: key)
            }
        }
        return result
    }

    /// Igualdad de valores JSON (nil y NSNull cuentan como «sin valor»).
    private static func sameValue(_ a: Any?, _ b: Any?) -> Bool {
        let aMissing = a == nil || a is NSNull
        let bMissing = b == nil || b is NSNull
        if aMissing || bMissing { return aMissing && bMissing }
        guard let a, let b else { return false }
        return (a as AnyObject).isEqual(b)
    }

    // MARK: - Privado

    /// Aplica el cambio bajo el lock y devuelve el config completo escrito, o nil si no se pudo guardar.
    private func update(_ key: String, _ value: Any?) -> [String: Any]? {
        lock.lock()
        defer { lock.unlock() }
        var config = BridgeStorage.readConfig()
        if let value, !(value is NSNull) {
            config[key] = value
        } else {
            config.removeValue(forKey: key)
        }
        do {
            try BridgeStorage.writeConfig(config)
            return config
        } catch {
            Self.log.error("No se pudo guardar config.json: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }

    /// objectWillChange debe salir en el hilo principal (SwiftUI); set puede llamarse desde cualquier hilo.
    private func notifyObservers() {
        if Thread.isMainThread {
            objectWillChange.send()
        } else {
            DispatchQueue.main.async { self.objectWillChange.send() }
        }
    }
}
