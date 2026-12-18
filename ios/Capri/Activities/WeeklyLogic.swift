import Foundation

// «Tu semana con Capri»: el resumen de los últimos 7 días y las rachas. Port directo de
// assets/android/weekly-core.js (summarizeWeek) y de Weekly.kt: si una regla cambia, cámbiala en los tres.
// Sin SwiftUI ni red. Los días son días naturales del calendario que se pasa (una noche cuenta el día en que despiertas).

/// Una noche de sueño (sleep.json): dormiste = fin - inicio - tiempo despierta.
struct WeekNight: Equatable {
    let start: Date
    let end: Date
    let awake: TimeInterval
}

/// Las veces que volviste a abrir (o desbloqueaste) en un día de modo zen.
struct WeekZenDay: Equatable {
    let unlocks: Int
    let opens: Int
}

/// Una sesión de modo zen terminada.
struct WeekZenSession: Equatable {
    let end: Date
    let clean: Bool
}

/// Las mejores rachas guardadas hasta ahora.
struct WeekBest: Equatable {
    var activity: Int = 0
    var sleep: Int = 0
    var zen: Int = 0
}

struct WeekDay: Equatable {
    let key: String
    let focusMinutes: Int
    let done: Int
    let sleepHours: Double?
    let unlocks: Int
}

struct WeekNightMark: Equatable {
    let key: String
    let hours: Double
}

enum WeekTone: Equatable {
    case good
    case normal
    case low
}

struct WeekSummary: Equatable {
    let days: [WeekDay]
    let sleepCount: Int
    let avgHours: Double?
    let bestNight: WeekNightMark?
    let worstNight: WeekNightMark?
    let unlocks: Int
    let unlocksAverage: Double
    let opens: Int
    let sessions: Int
    let clean: Int
    let zenStreak: Int
    let minutes: Int
    let done: Int
    let byKind: [String: Int]
    let activeDays: Int
    let streakActivity: Int
    let streakSleep: Int
    let best: WeekBest
    let tone: WeekTone
}

enum WeeklyLogic {
    /// Horas que cuentan como una buena noche.
    static let sleepGoalHours: Double = 7

    // MARK: Días

    /// «yyyy-MM-dd» del día natural de `date` en `calendar`.
    static func dayKey(_ date: Date, calendar: Calendar) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04ld-%02ld-%02ld", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    /// El día `n` días después (o antes) de una clave «yyyy-MM-dd». Al mediodía, así un cambio de hora no lo mueve.
    static func addDays(_ key: String, _ n: Int, calendar: Calendar) -> String {
        let parts = key.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return key }
        var components = DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12)
        components.calendar = calendar
        guard let date = calendar.date(from: components),
              let moved = calendar.date(byAdding: .day, value: n, to: date) else { return key }
        return dayKey(moved, calendar: calendar)
    }

    /// Días seguidos con algo, contados hacia atrás desde hoy (o desde ayer, si hoy aún no tiene nada).
    static func dayStreak(_ days: Set<String>, today: String, calendar: Calendar) -> Int {
        var key = days.contains(today) ? today : addDays(today, -1, calendar: calendar)
        var count = 0
        while days.contains(key) {
            count += 1
            key = addDays(key, -1, calendar: calendar)
        }
        return count
    }

    /// Sesiones limpias seguidas, desde la última hacia atrás (una sesión con aperturas la corta).
    static func cleanStreak(_ sessions: [WeekZenSession]) -> Int {
        var count = 0
        for session in sessions.sorted(by: { $0.end < $1.end }).reversed() {
            if !session.clean { break }
            count += 1
        }
        return count
    }

    // MARK: Resumen

    static func summarize(now: Date, nights: [WeekNight], zenDays: [String: WeekZenDay], sessions: [WeekZenSession],
                          activities: [ActivityEnding], best: WeekBest, calendar: Calendar) -> WeekSummary {
        let today = dayKey(now, calendar: calendar)
        let keys = (0...6).reversed().map { addDays(today, -$0, calendar: calendar) }
        let week = Set(keys)

        // Sueño: por el día en que despertaste (la última noche de ese día, si hay dos).
        var sleepByDay: [String: Double] = [:]
        for night in nights where night.end > Date(timeIntervalSince1970: 0) {
            let hours = max(0, night.end.timeIntervalSince(night.start) - night.awake) / 3600
            sleepByDay[dayKey(night.end, calendar: calendar)] = hours
        }

        // Actividades terminadas: la historia entera para la racha; la semana para las sumas.
        var activityDays = Set<String>()
        var byKind: [String: Int] = [:]
        var minByDay: [String: Int] = [:]
        var doneByDay: [String: Int] = [:]
        var done = 0
        var minutes = 0
        for item in activities {
            let key = dayKey(item.at, calendar: calendar)
            activityDays.insert(key)
            guard week.contains(key) else { continue }
            let min = max(0, item.minutes)
            done += 1
            minutes += min
            minByDay[key, default: 0] += min
            doneByDay[key, default: 0] += 1
            byKind[item.kind, default: 0] += min
        }

        // Modo zen: desbloqueos y aperturas de la semana, y sus sesiones.
        var unlocks = 0
        var opens = 0
        var unlocksByDay: [String: Int] = [:]
        for key in keys {
            guard let record = zenDays[key] else { continue }
            unlocks += record.unlocks
            opens += record.opens
            unlocksByDay[key] = record.unlocks
        }
        let weekSessions = sessions.filter { week.contains(dayKey($0.end, calendar: calendar)) }
        let clean = weekSessions.filter { $0.clean }.count

        // Las noches de la semana.
        let weekNights: [WeekNightMark] = keys.compactMap { key in
            sleepByDay[key].map { WeekNightMark(key: key, hours: $0) }
        }
        var avg: Double?
        var bestNight: WeekNightMark?
        var worstNight: WeekNightMark?
        if !weekNights.isEmpty {
            avg = weekNights.reduce(0) { $0 + $1.hours } / Double(weekNights.count)
            bestNight = weekNights.reduce(weekNights[0]) { $1.hours > $0.hours ? $1 : $0 }
            worstNight = weekNights.reduce(weekNights[0]) { $1.hours < $0.hours ? $1 : $0 }
        }

        let sleepGood = Set(sleepByDay.filter { $0.value >= sleepGoalHours }.keys)
        let streakActivity = dayStreak(activityDays, today: today, calendar: calendar)
        let streakSleep = dayStreak(sleepGood, today: today, calendar: calendar)
        let streakZen = cleanStreak(sessions)
        let bestNow = WeekBest(activity: max(best.activity, streakActivity),
                               sleep: max(best.sleep, streakSleep),
                               zen: max(best.zen, streakZen))

        let days = keys.map { key in
            WeekDay(key: key, focusMinutes: minByDay[key] ?? 0, done: doneByDay[key] ?? 0,
                    sleepHours: sleepByDay[key], unlocks: unlocksByDay[key] ?? 0)
        }
        let activeDays = days.filter { $0.done > 0 || $0.sleepHours != nil }.count
        let tone: WeekTone
        if activeDays >= 5 && (avg == nil || (avg ?? 0) >= sleepGoalHours) {
            tone = .good
        } else if activeDays <= 2 {
            tone = .low
        } else {
            tone = .normal
        }

        return WeekSummary(
            days: days,
            sleepCount: weekNights.count,
            avgHours: avg,
            bestNight: bestNight,
            worstNight: worstNight,
            unlocks: unlocks,
            unlocksAverage: Double(unlocks) / 7,
            opens: opens,
            sessions: weekSessions.count,
            clean: clean,
            zenStreak: streakZen,
            minutes: minutes,
            done: done,
            byKind: byKind,
            activeDays: activeDays,
            streakActivity: streakActivity,
            streakSleep: streakSleep,
            best: bestNow,
            tone: tone)
    }
}
