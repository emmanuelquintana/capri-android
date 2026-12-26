import Foundation
import OSLog

/// (1.18) «Ya lo hice» en el aviso de un recordatorio, con Capri cerrada: anota la toma de la medicina (medsDone) o el
/// hábito (habitsDone) en config.json. Al cargar, la página los drena y los cuenta una sola vez (app.js), igual que en
/// Android. La clave k = "id:due0" (o "id:at") es la misma para el aviso y sus insistencias, así no se cuenta dos veces.
enum ReminderDone {
    private static let log = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "reminders")

    /// Registra «Ya lo hice» para el recordatorio `reminderId`. `ringIdentifier` es el aviso tocado
    /// (capri.rem.<id>.<ms> o capri.rem.<id>.<ms>.nag); solo se usa para el registro, la clave no depende de él.
    static func record(reminderId: String, ringIdentifier: String, now: Date = Date()) {
        let config = BridgeStorage.readConfig()
        let out = merged(config: config, reminderId: reminderId, now: now)

        // Solo las listas que de verdad cambiaron: así no se pisan con la copia vieja de una página abierta.
        let changed = ["medsDone", "habitsDone"].filter { count(out[$0]) != count(config[$0]) }
        guard !changed.isEmpty else { return }

        do {
            try BridgeStorage.writeConfig(out)
        } catch {
            log.error("no se pudo guardar «Ya lo hice»: \(error.localizedDescription, privacy: .public)")
            return
        }
        for key in changed {
            AppConfig.shared.remember(key, out[key])
        }
        log.info("«Ya lo hice» de \(ringIdentifier, privacy: .public): \(changed.joined(separator: ","), privacy: .public)")
    }

    /// La parte pura: devuelve la config con las tomas y hábitos añadidos. Si el id no existe, la devuelve igual.
    /// Una medicina añade {m, s, k, t} a medsDone; un hábito añade {h, k, t} a habitsDone. No repite una k ya guardada.
    static func merged(config: [String: Any], reminderId: String, now: Date = Date()) -> [String: Any] {
        guard let reminder = reminder(in: config, id: reminderId) else { return config }

        var out = config
        let nowMs = Int((now.timeIntervalSince1970 * 1000).rounded())
        let base = number(reminder["due0"]) ?? number(reminder["at"]) ?? 0
        let stamp = abs(base) < 1e18 ? Int(base) : 0
        let k = "\(reminderId):\(stamp)"

        if let med = text(reminder["med"]) {
            var list = config["medsDone"] as? [Any] ?? []
            if !list.contains(where: { ($0 as? [String: Any])?["k"] as? String == k }) {
                let slot = text(reminder["slot"]) ?? ""
                list.append(["m": med, "s": slot, "k": k, "t": nowMs] as [String: Any])
            }
            out["medsDone"] = list
        }

        if let habit = text(reminder["habit"]) {
            var list = config["habitsDone"] as? [Any] ?? []
            if !list.contains(where: { ($0 as? [String: Any])?["k"] as? String == k }) {
                list.append(["h": habit, "k": k, "t": nowMs] as [String: Any])
            }
            out["habitsDone"] = list
        }

        return out
    }

    private static func reminder(in config: [String: Any], id: String) -> [String: Any]? {
        guard let items = config["reminders"] as? [Any] else { return nil }
        for item in items {
            if let obj = item as? [String: Any], obj["id"] as? String == id {
                return obj
            }
        }
        return nil
    }

    /// Un texto no vacío, o nil.
    private static func text(_ value: Any?) -> String? {
        guard let s = value as? String, !s.isEmpty else { return nil }
        return s
    }

    /// Un número (Double, Int o NSNumber) finito, o nil.
    private static func number(_ value: Any?) -> Double? {
        if let d = value as? Double { return d.isFinite ? d : nil }
        if let i = value as? Int { return Double(i) }
        if let n = value as? NSNumber { return n.doubleValue.isFinite ? n.doubleValue : nil }
        return nil
    }

    private static func count(_ value: Any?) -> Int {
        (value as? [Any])?.count ?? 0
    }
}
