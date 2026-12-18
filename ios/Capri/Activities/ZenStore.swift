import Foundation
import UserNotifications

// Modo Zen en iPhone (Zen.kt). Una sesión que enciendes tú: 30 min, 1 h, 2 h o hasta apagarlo.
// iOS NO puede contar desbloqueos del teléfono ni saber qué apps abres: esas cuentas no existen aquí (en Android sí).
// Lo que sí se cuenta: cuántas veces volviste a abrir Capri durante la sesión (scenePhase). Al terminar, sin
// interrupciones, te felicita con un aviso local (programado al empezar; se reescribe cada vez que vuelves).

/// Una sesión terminada (se guardan 14 días).
struct ZenSessionRecord: Codable, Equatable {
    let start: Double
    let end: Double
    let opens: Int
    let clean: Bool
}

/// Un día del historial: desbloqueos (iOS: siempre 0) y veces que volviste a abrir Capri.
struct ZenDayRecord: Codable, Equatable {
    var unlocks: Int
    var opens: Int
}

/// Todo el modo zen. Las fechas son segundos desde 1970. `until` = 0 significa «hasta apagarlo».
struct ZenState: Codable, Equatable {
    var on: Bool = false
    var start: Double = 0
    var until: Double = 0
    var opens: Int = 0
    var days: [String: ZenDayRecord] = [:]
    var sessions: [ZenSessionRecord] = []
}

/// Lectura y escritura del modo zen, sin aislamiento de actor (lo usa también «Tu semana»).
enum ZenLog {
    static let defaultsKey = "capri.zen.state"
    static let keepDays = 14
    static let endNotificationId = "capri.zen.end"

    static func load(_ defaults: UserDefaults = .standard) -> ZenState {
        guard let data = defaults.data(forKey: defaultsKey),
              let state = try? JSONDecoder().decode(ZenState.self, from: data) else { return ZenState() }
        return state
    }

    static func save(_ state: ZenState, _ defaults: UserDefaults = .standard) {
        guard let data = try? JSONEncoder().encode(state) else { return }
        defaults.set(data, forKey: defaultsKey)
    }

    /// Las sesiones en la forma que lee «Tu semana».
    static func weekSessions(_ sessions: [ZenSessionRecord]) -> [WeekZenSession] {
        sessions.map { WeekZenSession(end: Date(timeIntervalSince1970: $0.end), clean: $0.clean) }
    }

    /// El día más antiguo que se guarda (14 días, hoy incluido).
    static func cutoff(now: Date, calendar: Calendar) -> Date {
        calendar.date(byAdding: .day, value: -keepDays, to: now) ?? now
    }
}

@MainActor
final class ZenStore: ObservableObject {
    static let shared = ZenStore()

    @Published private(set) var state: ZenState

    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        state = ZenLog.load(defaults)
    }

    var on: Bool { state.on }

    /// Hasta cuándo (nil = hasta apagarlo).
    var until: Date? {
        state.until > 0 ? Date(timeIntervalSince1970: state.until) : nil
    }

    /// Veces que volviste a abrir Capri en esta sesión.
    var opens: Int { state.opens }

    /// Enciende el modo zen. Con `minutes` > 0 dura ese tiempo (máximo 720); con 0 queda hasta apagarlo.
    func start(minutes: Int, now: Date = Date()) async {
        let wasOn = state.on
        if !wasOn {
            state.on = true
            state.start = now.timeIntervalSince1970
            state.opens = 0
        }
        if minutes > 0 {
            state.until = now.addingTimeInterval(TimeInterval(min(minutes, 720) * 60)).timeIntervalSince1970
        } else if !wasOn {
            state.until = 0
        }
        save()
        await scheduleEnd(now: now, askIfNeeded: true)
    }

    /// Apaga el modo zen: la sesión se guarda y, si lo pides, te felicito (o te cuento tus aperturas) con un aviso.
    @discardableResult
    func stop(now: Date = Date(), notify: Bool = true) async -> ZenSessionRecord? {
        guard state.on else { return nil }
        cancelEnd()
        let record = ZenSessionRecord(start: state.start, end: now.timeIntervalSince1970,
                                      opens: state.opens, clean: state.opens == 0)
        let cutoff = ZenLog.cutoff(now: now, calendar: Calendar.current).timeIntervalSince1970
        state.sessions = (state.sessions + [record]).filter { $0.end >= cutoff }
        state.on = false
        state.until = 0
        let opens = state.opens
        state.opens = 0
        save()
        if notify {
            await Self.post(id: "capri.zen.stop.\(Int(now.timeIntervalSince1970))",
                            title: ActivityText.zenEndTitle, body: ActivityText.zenEnd(opens: opens),
                            trigger: UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false))
        }
        return record
    }

    /// Al volver a la app (desde segundo plano, o al abrirla): cuenta la vuelta si hay sesión, y si la sesión ya
    /// terminó mientras estabas fuera, la cierra sin avisar (su aviso ya salió).
    func didBecomeActive(fromBackground: Bool, now: Date = Date()) async {
        guard state.on else { return }
        if let until, now >= until {
            await stop(now: now, notify: false)
            return
        }
        guard fromBackground else { return }
        state.opens += 1
        let key = WeeklyLogic.dayKey(now, calendar: Calendar.current)
        var day = state.days[key] ?? ZenDayRecord(unlocks: 0, opens: 0)
        day.opens += 1
        state.days[key] = day
        let cutoffKey = WeeklyLogic.dayKey(ZenLog.cutoff(now: now, calendar: Calendar.current), calendar: Calendar.current)
        state.days = state.days.filter { $0.key >= cutoffKey }
        save()
        // El aviso de fin dice cuántas veces volviste: se reescribe con el número nuevo.
        await scheduleEnd(now: now, askIfNeeded: false)
    }

    /// Lo que se muestra del historial: aperturas y sesiones de 14 días, y la racha de sesiones limpias.
    func summary(now: Date = Date()) -> (opens: Int, sessions: Int, streak: Int) {
        let calendar = Calendar.current
        let cutoffKey = WeeklyLogic.dayKey(ZenLog.cutoff(now: now, calendar: calendar), calendar: calendar)
        let opens = state.days.filter { $0.key >= cutoffKey }.values.reduce(0) { $0 + $1.opens }
        let cutoff = ZenLog.cutoff(now: now, calendar: calendar).timeIntervalSince1970
        let recent = state.sessions.filter { $0.end >= cutoff }
        return (opens, recent.count, WeeklyLogic.cleanStreak(ZenLog.weekSessions(state.sessions)))
    }

    private func save() {
        ZenLog.save(state, defaults)
    }

    // MARK: - Aviso de fin

    private func cancelEnd() {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [ZenLog.endNotificationId])
    }

    /// Programa el aviso del final (una sola vez por cambio). Sin hora de fin no hay aviso.
    private func scheduleEnd(now: Date, askIfNeeded: Bool) async {
        cancelEnd()
        guard state.on, let until else { return }
        let seconds = until.timeIntervalSince(now)
        guard seconds >= 1, await LocalNotice.allowed(askIfNeeded: askIfNeeded) else { return }
        await Self.post(id: ZenLog.endNotificationId, title: ActivityText.zenEndTitle,
                        body: ActivityText.zenEnd(opens: state.opens),
                        trigger: UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false))
    }

    private static func post(id: String, title: String, body: String, trigger: UNNotificationTrigger) async {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.threadIdentifier = "capri.zen"
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
    }
}
