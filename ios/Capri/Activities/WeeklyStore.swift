import Foundation
import UserNotifications

// «Tu semana con Capri» en iPhone (Weekly.kt): lee lo que el teléfono ya guarda (sleep.json, el modo zen y las
// actividades terminadas), calcula el resumen con WeeklyLogic y programa el aviso del domingo a las 20:00.
// El aviso del domingo es genérico: iOS no puede calcular la semana cuando suena. Al abrir la app, la tarjeta
// muestra el resumen real.

enum WeeklyStore {
    static let bestKey = "capri.weekly.best"
    static let remindKey = "capri.weekly.remind"
    static let sundayNoticeId = "capri.weekly.sunday"

    /// El aviso del domingo está encendido (por defecto, sí, como en Android).
    static func remindOn(_ defaults: UserDefaults = .standard) -> Bool {
        defaults.object(forKey: remindKey) == nil ? true : defaults.bool(forKey: remindKey)
    }

    /// La semana tal como está en el teléfono ahora. Guarda las mejores rachas que ha visto.
    static func compute(now: Date = Date(), calendar: Calendar = .current, defaults: UserDefaults = .standard) -> WeekSummary {
        let zen = ZenLog.load(defaults)
        let zenDays = zen.days.mapValues { WeekZenDay(unlocks: $0.unlocks, opens: $0.opens) }
        let sessions = ZenLog.weekSessions(zen.sessions)
        let activities = ActivityListStore.entries(defaults)
        let best = savedBest(defaults)
        let summary = WeeklyLogic.summarize(now: now, nights: sleepNights(), zenDays: zenDays, sessions: sessions,
                                            activities: activities, best: best, calendar: calendar)
        defaults.set(["activity": summary.best.activity, "sleep": summary.best.sleep, "zen": summary.best.zen], forKey: bestKey)
        return summary
    }

    private static func savedBest(_ defaults: UserDefaults) -> WeekBest {
        let object = defaults.dictionary(forKey: bestKey) ?? [:]
        return WeekBest(activity: object["activity"] as? Int ?? 0, sleep: object["sleep"] as? Int ?? 0,
                        zen: object["zen"] as? Int ?? 0)
    }

    /// Las noches de sleep.json (SleepStore.stop las escribe con start, end y awakeMs en ms).
    static func sleepNights() -> [WeekNight] {
        guard let data = BridgeStorage.readData(SleepStore.fileName),
              let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let nights = object["nights"] as? [[String: Any]] else { return [] }
        return nights.map { night in
            WeekNight(start: Date(timeIntervalSince1970: (night["start"] as? Double ?? 0) / 1000),
                      end: Date(timeIntervalSince1970: (night["end"] as? Double ?? 0) / 1000),
                      awake: (night["awakeMs"] as? Double ?? 0) / 1000)
        }
    }

    /// Enciende o apaga el aviso del domingo a las 20:00 (UNCalendarNotificationTrigger repetitivo, día 1 = domingo).
    static func setRemind(_ on: Bool, defaults: UserDefaults = .standard) async {
        defaults.set(on, forKey: remindKey)
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [sundayNoticeId])
        guard on, await LocalNotice.allowed(askIfNeeded: true) else { return }
        let content = UNMutableNotificationContent()
        content.title = "Tu semana con Capri"
        content.body = "Ábreme y te cuento cómo fue tu semana. Sin regaños, choom."
        content.sound = .default
        var parts = DateComponents()
        parts.weekday = 1
        parts.hour = 20
        parts.minute = 0
        let request = UNNotificationRequest(identifier: sundayNoticeId, content: content,
                                            trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: true))
        try? await center.add(request)
    }
}
