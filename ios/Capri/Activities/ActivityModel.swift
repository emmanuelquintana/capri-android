import Foundation

// Tus actividades (Agenda.kt de Android): reglas puras, sin SwiftUI ni notificaciones, para probarlas con XCTest.
// El JSON es el mismo que Android guarda en «classes»: d (días), h, m, n (nombre), k (tipo; ausente = clase),
// dur (minutos), pf y pb (pomodoro de foco y descanso; solo si los dos son mayores que 0).
// Los días son los de Calendar: 1 = domingo … 7 = sábado.

/// Tipo de actividad. «class» es lo que Android escribe para las clases (y no escribe `k` para ellas).
enum ActivityKind: String, CaseIterable {
    case lesson = "class"
    case study
    case work
    case gym
    case focus
    case other

    /// El nombre que ve la persona, como strings_act.xml en español.
    var title: String {
        switch self {
        case .lesson: return "Clase"
        case .study: return "Estudiar"
        case .work: return "Trabajar"
        case .gym: return "Gym"
        case .focus: return "Concentrarse"
        case .other: return "Otra"
        }
    }
}

/// Un momento de la actividad: `soon` = aviso una hora antes; el resto, fases del pomodoro y el final.
enum ActivityPhase: String, Equatable {
    case soon
    case start
    case focus
    case rest = "break"
    case end
}

/// Un momento en minutos desde el inicio de la actividad (negativo = antes de empezar).
struct ActivityMoment: Equatable {
    let offset: Int
    let phase: ActivityPhase
}

struct Activity: Equatable {
    var days: Set<Int>
    var hour: Int
    var minute: Int
    var name: String
    var kind: ActivityKind
    /// Minutos de duración; 0 = sin duración (una clase sin duración solo tiene su aviso de una hora antes).
    var durationMinutes: Int
    /// Pomodoro: minutos de foco y de descanso (0 y 0 = sin pomodoro).
    var focusMinutes: Int
    var breakMinutes: Int

    init(days: Set<Int>, hour: Int, minute: Int, name: String = "", kind: ActivityKind = .lesson,
         durationMinutes: Int = 0, focusMinutes: Int = 0, breakMinutes: Int = 0) {
        self.days = days.filter { (1...7).contains($0) }
        self.hour = min(max(hour, 0), 23)
        self.minute = min(max(minute, 0), 59)
        self.name = String(name.prefix(40))
        self.kind = kind
        self.durationMinutes = min(max(durationMinutes, 0), 1440)
        self.focusMinutes = min(max(focusMinutes, 0), 240)
        self.breakMinutes = min(max(breakMinutes, 0), 240)
    }

    /// Como Agenda.parse: un tipo desconocido es «otra»; los números se acotan; sin días válidos, no es actividad.
    init?(json object: [String: Any]) {
        guard let raw = object["d"] as? [Int] else { return nil }
        let days = Set(raw.filter { (1...7).contains($0) })
        guard !days.isEmpty else { return nil }
        let kindRaw = (object["k"] as? String) ?? ActivityKind.lesson.rawValue
        let kind = ActivityKind(rawValue: kindRaw) ?? .other
        self.init(days: days,
                  hour: object["h"] as? Int ?? 0,
                  minute: object["m"] as? Int ?? 0,
                  name: object["n"] as? String ?? "",
                  kind: kind,
                  durationMinutes: object["dur"] as? Int ?? 0,
                  focusMinutes: object["pf"] as? Int ?? 0,
                  breakMinutes: object["pb"] as? Int ?? 0)
    }

    /// El JSON de Android (Lesson.json): `k` solo si no es clase; `pf`/`pb` solo si hay pomodoro.
    func json() -> [String: Any] {
        var object: [String: Any] = ["d": days.sorted(), "h": hour, "m": minute, "n": name]
        if kind != .lesson { object["k"] = kind.rawValue }
        if durationMinutes > 0 { object["dur"] = durationMinutes }
        if focusMinutes > 0 && breakMinutes > 0 { object["pf"] = focusMinutes; object["pb"] = breakMinutes }
        return object
    }

    /// Pomodoro: solo para los tipos que lo llevan (no clase, no gym), con foco y descanso.
    var hasPomodoro: Bool {
        kind != .lesson && kind != .gym && focusMinutes > 0 && breakMinutes > 0
    }

    /// Duración para el final (60 minutos si no se dio).
    var lengthMinutes: Int { durationMinutes > 0 ? durationMinutes : 60 }

    /// Una actividad tiene final, salvo una clase sin duración.
    var hasEnd: Bool { kind != .lesson || durationMinutes > 0 }

    /// Cómo se llama: la materia de una clase, el nombre de «otra», o el tipo.
    var label: String {
        switch kind {
        case .lesson: return name.isEmpty ? "Tu clase" : name
        case .other: return name.isEmpty ? ActivityKind.other.title : name
        default: return kind.title
        }
    }

    /// Minutos de foco de la actividad (Agenda.focusMinutes): con pomodoro, los bloques de foco; sin él, todo
    /// salvo en gym y clases, que no cuentan.
    var focusTotal: Int {
        if kind == .lesson || kind == .gym { return 0 }
        let total = lengthMinutes
        guard hasPomodoro else { return total }
        var t = 0
        var focusing = true
        var sum = 0
        while t < total {
            let length = focusing ? focusMinutes : breakMinutes
            if focusing { sum += min(length, total - t) }
            t += length
            focusing.toggle()
        }
        return sum
    }

    /// Los momentos desde el inicio, con el final (Agenda.beats): inicio (salvo clase), cada cambio de foco y
    /// descanso con pomodoro, y el final.
    func beats() -> [ActivityMoment] {
        var out: [ActivityMoment] = []
        if kind != .lesson { out.append(ActivityMoment(offset: 0, phase: .start)) }
        if hasPomodoro {
            var t = 0
            var focusing = true
            while true {
                t += focusing ? focusMinutes : breakMinutes
                if t >= lengthMinutes { break }
                out.append(ActivityMoment(offset: t, phase: focusing ? .rest : .focus))
                focusing.toggle()
            }
        }
        if hasEnd { out.append(ActivityMoment(offset: lengthMinutes, phase: .end)) }
        return out
    }

    /// Todos los avisos: una hora antes, y luego los de `beats()`.
    func moments() -> [ActivityMoment] {
        [ActivityMoment(offset: -60, phase: .soon)] + beats()
    }
}

/// Lo que está en marcha ahora (Agenda.Now).
struct ActivityNow: Equatable {
    let label: String
    let phase: ActivityPhase
    /// ¿Es un bloque de foco? Mientras corre, Capri se calla.
    let focus: Bool
    /// Cuándo cambia la fase (o termina).
    let next: Date
}

/// Un aviso que se repite cada semana: día (1 = domingo…), minuto del día y fase.
struct WeeklyMoment: Equatable {
    let weekday: Int
    let hour: Int
    let minute: Int
    let phase: ActivityPhase
    let activityIndex: Int
}

/// Una actividad terminada (lo que lee «Tu semana»): tipo como texto, minutos de foco y cuándo acabó.
struct ActivityEnding: Equatable {
    let kind: String
    let minutes: Int
    let at: Date
}

/// Las cuentas de las actividades programadas. Todo con un Calendar que se pasa (en la app, el del teléfono).
enum ActivityPlanner {
    /// Inicio de la actividad en `day` (la hora y el minuto de la actividad).
    static func start(of activity: Activity, on day: Date, calendar: Calendar) -> Date {
        calendar.date(bySettingHour: activity.hour, minute: activity.minute, second: 0, of: day) ?? day
    }

    /// Estado de una actividad en marcha en `now` (Agenda.nowOf). Nil si no está en marcha o es una clase.
    static func state(of activity: Activity, start: Date, now: Date) -> ActivityNow? {
        guard activity.kind != .lesson else { return nil }
        let end = start.addingTimeInterval(TimeInterval(activity.lengthMinutes * 60))
        guard now >= start, now < end else { return nil }
        let moments = activity.beats().map { (date: start.addingTimeInterval(TimeInterval($0.offset * 60)), phase: $0.phase) }
        guard let current = moments.last(where: { $0.date <= now }) else { return nil }
        // Gym nunca es foco; con pomodoro, foco es el inicio y los bloques de foco; sin pomodoro, todo es foco.
        let focus: Bool
        if activity.kind == .gym {
            focus = false
        } else if activity.hasPomodoro {
            focus = current.phase == .start || current.phase == .focus
        } else {
            focus = true
        }
        let next = moments.first(where: { $0.date > now })?.date ?? end
        return ActivityNow(label: activity.label, phase: current.phase, focus: focus, next: next)
    }

    /// Lo que está en marcha (Agenda.current): primero «Empezar ahora», luego las programadas, ayer incluido.
    static func current(_ activities: [Activity], rush: (activity: Activity, started: Date)?, now: Date,
                        calendar: Calendar) -> ActivityNow? {
        if let rush, let found = state(of: rush.activity, start: rush.started, now: now) {
            return found
        }
        let today = calendar.startOfDay(for: now)
        for plus in [-1, 0] {
            guard let day = calendar.date(byAdding: .day, value: plus, to: today) else { continue }
            let weekday = calendar.component(.weekday, from: day)
            for activity in activities where activity.days.contains(weekday) {
                let begin = start(of: activity, on: day, calendar: calendar)
                if let found = state(of: activity, start: begin, now: now) {
                    return found
                }
            }
        }
        return nil
    }

    /// ¿Hay un bloque de foco en marcha? (la bandera «focusOn» y el aviso a la capa web)
    static func focusing(_ activities: [Activity], rush: (activity: Activity, started: Date)?, now: Date,
                         calendar: Calendar) -> Bool {
        current(activities, rush: rush, now: now, calendar: calendar)?.focus == true
    }

    /// La próxima actividad programada dentro de una semana (Agenda.next).
    static func next(_ activities: [Activity], now: Date, calendar: Calendar) -> (activity: Activity, start: Date)? {
        let today = calendar.startOfDay(for: now)
        var best: (activity: Activity, start: Date)?
        for plus in 0...7 {
            guard let day = calendar.date(byAdding: .day, value: plus, to: today) else { continue }
            let weekday = calendar.component(.weekday, from: day)
            for activity in activities where activity.days.contains(weekday) {
                let begin = start(of: activity, on: day, calendar: calendar)
                guard begin > now else { continue }
                if best == nil || begin < best!.start {
                    best = (activity, begin)
                }
            }
        }
        return best
    }

    /// Las actividades programadas que terminaron entre `from` (sin incluirlo) y `to`. Para el registro de «Tu semana».
    static func endings(_ activities: [Activity], from: Date, to: Date, calendar: Calendar) -> [ActivityEnding] {
        guard to > from else { return [] }
        var out: [ActivityEnding] = []
        let first = calendar.startOfDay(for: from.addingTimeInterval(-86_400))
        let last = calendar.startOfDay(for: to)
        var day = first
        while day <= last {
            let weekday = calendar.component(.weekday, from: day)
            for activity in activities where activity.hasEnd && activity.days.contains(weekday) {
                let begin = start(of: activity, on: day, calendar: calendar)
                let end = begin.addingTimeInterval(TimeInterval(activity.lengthMinutes * 60))
                if end > from && end <= to {
                    out.append(ActivityEnding(kind: activity.kind.rawValue, minutes: activity.focusTotal, at: end))
                }
            }
            guard let next = calendar.date(byAdding: .day, value: 1, to: day) else { break }
            day = next
        }
        return out.sorted { $0.at < $1.at }
    }

    /// El final de una actividad que empezó en `started` (para «Empezar ahora»), si cae entre `from` y `to`.
    static func rushEnding(_ activity: Activity, started: Date, from: Date, to: Date) -> ActivityEnding? {
        let end = started.addingTimeInterval(TimeInterval(activity.lengthMinutes * 60))
        guard end > from, end <= to else { return nil }
        return ActivityEnding(kind: activity.kind.rawValue, minutes: activity.focusTotal, at: end)
    }

    /// Cada momento de cada actividad programada, por día de la semana: lo que se repite cada semana (los avisos).
    static func weeklyMoments(_ activities: [Activity]) -> [WeeklyMoment] {
        var out: [WeeklyMoment] = []
        for (index, activity) in activities.enumerated() {
            for day in activity.days.sorted() {
                for moment in activity.moments() {
                    let total = activity.hour * 60 + activity.minute + moment.offset
                    let shifted = shift(weekday: day, minute: total)
                    out.append(WeeklyMoment(weekday: shifted.weekday, hour: shifted.minute / 60, minute: shifted.minute % 60,
                                            phase: moment.phase, activityIndex: index))
                }
            }
        }
        return out
    }

    /// Un minuto del día que puede caer fuera de él (antes de medianoche o después): mueve el día.
    static func shift(weekday: Int, minute total: Int) -> (weekday: Int, minute: Int) {
        let days = Int((Double(total) / 1440).rounded(.down))
        let minute = total - days * 1440
        let weekday = ((weekday - 1 + days) % 7 + 7) % 7 + 1
        return (weekday, minute)
    }
}
