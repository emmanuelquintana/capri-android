import Foundation

/// Un recordatorio de la config `reminders` (lo que guarda reminders-plus-core.js), listo para planear sus avisos.
/// `at` es el próximo timbre en epoch ms. Igual que Agenda.kt (Android): `rep` repite, `insist` avisa de nuevo
/// («hasta que digas ya lo hice») y `nags` cuenta los avisos de insistencia ya dados.
/// `insistEvery` y `insistMax` solo tienen valor cuando hay `insist` (con los valores por defecto 10 y 6).
public struct ReminderSpec: Equatable {
    public let id: String
    public let text: String
    public let at: Double
    public let repKind: String?
    public let repH: Int?
    public let repM: Int?
    public let repDays: [Int]
    public let repMs: Double?
    public let insistEvery: Int?
    public let insistMax: Int?
    public let nags: Int
    public let due0: Double?

    public init(id: String, text: String = "", at: Double, repKind: String? = nil, repH: Int? = nil, repM: Int? = nil,
                repDays: [Int] = [], repMs: Double? = nil, insistEvery: Int? = nil, insistMax: Int? = nil,
                nags: Int = 0, due0: Double? = nil) {
        self.id = id
        self.text = text
        self.at = at
        self.repKind = repKind
        self.repH = repH
        self.repM = repM
        self.repDays = repDays
        self.repMs = repMs
        self.insistEvery = insistEvery
        self.insistMax = insistMax
        self.nags = nags
        self.due0 = due0
    }

    /// La lista `reminders` tal como sale del JSON. Se saltan los que no tienen id, tienen `at` <= 0 o no son objetos.
    public static func parse(_ value: Any?) -> [ReminderSpec] {
        guard let items = value as? [Any] else { return [] }
        var out: [ReminderSpec] = []
        for item in items {
            guard let obj = item as? [String: Any] else { continue }
            guard let id = obj["id"] as? String,
                  !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { continue }
            guard let at = double(obj["at"]), at > 0, at < 1e15 else { continue }
            let rawText = (obj["text"] as? String) ?? ""
            let text = String(rawText.trimmingCharacters(in: .whitespacesAndNewlines).prefix(140))

            var repKind: String? = nil
            var repH: Int? = nil
            var repM: Int? = nil
            var repMs: Double? = nil
            var repDays: [Int] = []
            if let rep = obj["rep"] as? [String: Any] {
                repKind = (rep["k"] as? String) ?? ""
                repH = int(rep["h"])
                repM = int(rep["m"])
                repMs = double(rep["ms"])
                if let days = rep["days"] as? [Any] {
                    repDays = days.compactMap { int($0) }
                }
            }

            var insistEvery: Int? = nil
            var insistMax: Int? = nil
            if let ins = obj["insist"] as? [String: Any] {
                insistEvery = int(ins["every"]) ?? 10
                insistMax = int(ins["max"]) ?? 6
            }

            let nags = max(0, int(obj["nags"]) ?? 0)
            let due0 = double(obj["due0"])

            out.append(ReminderSpec(id: id, text: text, at: at, repKind: repKind, repH: repH, repM: repM,
                                    repDays: repDays, repMs: repMs, insistEvery: insistEvery, insistMax: insistMax,
                                    nags: nags, due0: due0))
        }
        return out
    }

    private static func double(_ v: Any?) -> Double? {
        if let d = v as? Double { return d.isFinite ? d : nil }
        if let i = v as? Int { return Double(i) }
        if let n = v as? NSNumber { return n.doubleValue.isFinite ? n.doubleValue : nil }
        return nil
    }

    private static func int(_ v: Any?) -> Int? {
        if let i = v as? Int { return i }
        if let d = double(v), abs(d) < 1e15 { return Int(d) }
        return nil
    }
}

/// Un aviso ya planeado: un timbre («ring») o un aviso de insistencia («nag»).
public struct PlannedNotice: Equatable {
    /// "capri.rem.<id>.<epochms>" para un timbre; "capri.rem.<id>.<epochms>.nag" para un aviso de insistencia.
    public let identifier: String
    public let reminderId: String
    public let fire: Date
    public let text: String
    public let isNag: Bool

    public init(identifier: String, reminderId: String, fire: Date, text: String, isNag: Bool) {
        self.identifier = identifier
        self.reminderId = reminderId
        self.fire = fire
        self.text = text
        self.isNag = isNag
    }
}

public enum ReminderPlan {
    /// Los avisos de insistencia se acaban tres horas después del primer timbre (NAG_WINDOW en Agenda.kt).
    static let nagWindowMs: Double = 3 * 60 * 60 * 1000
    static let minuteMs: Double = 60_000

    /// Los avisos de todos los recordatorios, por fecha, con los primeros `cap`.
    /// Un timbre futuro sale en `at`. Si repite, las dos rondas siguientes (por el reloj de pared, como repeatAfter()).
    /// Cada timbre con `insist` añade sus avisos cada `insistEvery` minutos, hasta `insistMax` menos los ya dados
    /// (solo para el primer timbre), y nunca más de tres horas después de su primer timbre.
    public static func plan(_ specs: [ReminderSpec], now: Date, cap: Int, calendar: Calendar = .current) -> [PlannedNotice] {
        let nowMs = now.timeIntervalSince1970 * 1000
        var notices: [PlannedNotice] = []

        for s in specs {
            let insisting = s.insistEvery != nil
            let every = Double(clamp(s.insistEvery ?? 10, 2, 60)) * minuteMs
            let maxNags = clamp(s.insistMax ?? 6, 1, 12)

            // Los timbres a considerar: el de `at` (aunque ya pasó, por sus avisos) y, si repite, las dos rondas siguientes.
            var rings: [Ring] = [Ring(ms: s.at, nagsLeft: insisting ? maxNags - s.nags : 0, due0: s.due0 ?? s.at)]
            if s.repKind != nil {
                let anchor = s.at > nowMs ? s.at : nowMs
                var next = nextRound(s, after: anchor, calendar: calendar)
                for _ in 0..<2 {
                    guard let round = next else { break }
                    rings.append(Ring(ms: round, nagsLeft: insisting ? maxNags : 0, due0: round))
                    next = nextRound(s, after: round, calendar: calendar)
                }
            }

            for ring in rings {
                if ring.ms > nowMs {
                    notices.append(PlannedNotice(identifier: "capri.rem.\(s.id).\(epoch(ring.ms))", reminderId: s.id,
                                                 fire: date(ring.ms), text: s.text, isNag: false))
                }
                guard insisting, ring.nagsLeft > 0 else { continue }
                for k in 1...ring.nagsLeft {
                    let n = ring.ms + Double(k) * every
                    if n - ring.due0 > nagWindowMs { break }
                    if n > nowMs {
                        notices.append(PlannedNotice(identifier: "capri.rem.\(s.id).\(epoch(n)).nag", reminderId: s.id,
                                                     fire: date(n), text: s.text, isNag: true))
                    }
                }
            }
        }

        let sorted = notices.sorted { a, b in
            if a.fire != b.fire { return a.fire < b.fire }
            return a.identifier < b.identifier
        }
        return Array(sorted.prefix(max(0, cap)))
    }

    private struct Ring {
        let ms: Double
        let nagsLeft: Int
        let due0: Double
    }

    /// La siguiente ronda de un recordatorio que repite, estrictamente después de `after` (ms). Igual que repeatAfter() en Agenda.kt.
    private static func nextRound(_ s: ReminderSpec, after: Double, calendar: Calendar) -> Double? {
        guard let kind = s.repKind else { return nil }
        if kind == "every" {
            guard let ms = s.repMs, ms >= minuteMs else { return nil }
            if after < s.at { return s.at }
            return s.at + (((after - s.at) / ms).rounded(.down) + 1) * ms
        }
        guard let h = s.repH, let m = s.repM else { return nil }
        let base = Date(timeIntervalSince1970: after / 1000)
        for i in 0...14 {
            guard let day = calendar.date(byAdding: .day, value: i, to: base) else { continue }
            var parts = calendar.dateComponents([.year, .month, .day], from: day)
            parts.hour = h
            parts.minute = m
            parts.second = 0
            parts.nanosecond = 0
            guard let when = calendar.date(from: parts) else { continue }
            let whenMs = when.timeIntervalSince1970 * 1000
            if whenMs <= after { continue }
            if !s.repDays.isEmpty {
                let weekday = calendar.component(.weekday, from: when) - 1
                if !s.repDays.contains(weekday) { continue }
            }
            return whenMs
        }
        return nil
    }

    private static func clamp(_ v: Int, _ lo: Int, _ hi: Int) -> Int {
        min(max(v, lo), hi)
    }

    private static func date(_ ms: Double) -> Date {
        Date(timeIntervalSince1970: ms / 1000)
    }

    private static func epoch(_ ms: Double) -> String {
        String(Int64(ms.rounded()))
    }
}
