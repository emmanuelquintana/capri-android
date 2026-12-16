import Foundation
import UserNotifications

// Tus actividades en iPhone (Agenda.kt): la lista, «Empezar ahora», lo que terminaste (para «Tu semana») y los avisos
// locales. Todo se queda en este teléfono (UserDefaults). Lo que cambia en vivo se publica con @Published.
//
// iOS: no hay proceso que corra a la hora exacta, así que los avisos de cada semana son de calendario (se repiten)
// y los de «Empezar ahora» son de intervalo de tiempo. Lo que terminó se anota al abrir la app (reconcile), no al
// sonar el aviso. iOS deja 64 avisos pendientes por app: se programan como mucho `ActivityDefaults.maxPending`.

/// Claves de UserDefaults de las actividades. «focusOn» la lee el handler `focus:state` (otro agente).
enum ActivityDefaults {
    static let list = "capri.activities.list"
    static let migrated = "capri.activities.migrated"
    static let rush = "capri.activities.rush"
    static let log = "capri.activities.log"
    static let reconciled = "capri.activities.reconciled"
    static let notificationIds = "capri.activities.notificationIds"
    /// Bandera de foco: true mientras corre un bloque de foco (programado o «Empezar ahora»).
    static let focusOn = "focusOn"
    /// Lo último que empezaste con «Empezar ahora» (el widget de Pomodoro lo vuelve a empezar; Agenda.lastKind).
    static let lastKind = "capri.activities.lastKind"
    /// Como Agenda.kt: lo terminado que se guarda, lo más nuevo.
    static let maxLog = 400
    /// Avisos pendientes que se programan (iOS admite 64 por app; dejamos hueco para el aviso del domingo y el modo zen).
    static let maxPending = 60
}

/// «Empezar ahora»: una actividad que empezó aquí (no programada).
struct ActivityRush: Equatable {
    let activity: Activity
    let started: Date

    /// Cuándo termina (todas sus fases).
    var end: Date { started.addingTimeInterval(TimeInterval(activity.lengthMinutes * 60)) }
}

/// Lectura y escritura de la lista, sin aislamiento de actor (UserDefaults es seguro entre hilos).
enum ActivityListStore {
    /// La lista. La primera vez, trae las clases que ya estaban en config.json («classes»: mismo formato).
    static func load(_ defaults: UserDefaults = .standard) -> [Activity] {
        if let data = defaults.data(forKey: ActivityDefaults.list),
           let objects = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] {
            return objects.compactMap { Activity(json: $0) }
        }
        guard !defaults.bool(forKey: ActivityDefaults.migrated) else { return [] }
        defaults.set(true, forKey: ActivityDefaults.migrated)
        let old = (BridgeStorage.readConfig()["classes"] as? [[String: Any]] ?? []).compactMap { Activity(json: $0) }
        if !old.isEmpty { save(old, defaults) }
        return old
    }

    static func save(_ list: [Activity], _ defaults: UserDefaults = .standard) {
        let objects = list.map { $0.json() }
        guard let data = try? JSONSerialization.data(withJSONObject: objects, options: []) else { return }
        defaults.set(data, forKey: ActivityDefaults.list)
    }

    static func loadRush(_ defaults: UserDefaults = .standard) -> ActivityRush? {
        guard let data = defaults.data(forKey: ActivityDefaults.rush),
              let object = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let inner = object["a"] as? [String: Any],
              let activity = Activity(json: inner) else { return nil }
        let started = Date(timeIntervalSince1970: (object["s"] as? Double ?? 0) / 1000)
        return ActivityRush(activity: activity, started: started)
    }

    /// Lo último que empezaste con «Empezar ahora» (sin clase ni gym: como Agenda.lastKind; por defecto, Concentrarse).
    static func lastKind(_ defaults: UserDefaults = .standard) -> ActivityKind {
        guard let raw = defaults.string(forKey: ActivityDefaults.lastKind),
              let kind = ActivityKind(rawValue: raw), kind != .lesson, kind != .gym else {
            return .focus
        }
        return kind
    }

    static func saveRush(_ rush: ActivityRush?, _ defaults: UserDefaults = .standard) {
        guard let rush else {
            defaults.removeObject(forKey: ActivityDefaults.rush)
            return
        }
        let object: [String: Any] = ["a": rush.activity.json(), "s": rush.started.timeIntervalSince1970 * 1000]
        if let data = try? JSONSerialization.data(withJSONObject: object, options: []) {
            defaults.set(data, forKey: ActivityDefaults.rush)
        }
    }

    /// Lo terminado (k, min, at en ms), lo más viejo primero.
    static func entries(_ defaults: UserDefaults = .standard) -> [ActivityEnding] {
        guard let data = defaults.data(forKey: ActivityDefaults.log),
              let objects = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else { return [] }
        return objects.map { object in
            ActivityEnding(kind: object["k"] as? String ?? "other",
                           minutes: object["min"] as? Int ?? 0,
                           at: Date(timeIntervalSince1970: (object["at"] as? Double ?? 0) / 1000))
        }
    }

    /// Anota lo que terminó (como Agenda.logDone): se guardan los últimos `maxLog`.
    static func append(_ items: [ActivityEnding], _ defaults: UserDefaults = .standard) {
        guard !items.isEmpty else { return }
        var all = entries(defaults) + items
        all.sort { $0.at < $1.at }
        all = Array(all.suffix(ActivityDefaults.maxLog))
        let objects: [[String: Any]] = all.map { item in
            ["k": item.kind, "min": item.minutes, "at": item.at.timeIntervalSince1970 * 1000]
        }
        if let data = try? JSONSerialization.data(withJSONObject: objects, options: []) {
            defaults.set(data, forKey: ActivityDefaults.log)
        }
    }
}

@MainActor
final class ActivityStore: ObservableObject {
    static let shared = ActivityStore()

    /// Tus actividades (clases incluidas), como Agenda.lessons().
    @Published private(set) var activities: [Activity]
    /// «Empezar ahora», si está en marcha.
    @Published private(set) var rush: ActivityRush?

    private let defaults: UserDefaults
    private var lastFocus: Bool?

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        activities = ActivityListStore.load(defaults)
        rush = ActivityListStore.loadRush(defaults)
    }

    private var calendar: Calendar { Calendar.current }

    /// Cambia la lista y programa sus avisos. Pide permiso de avisos la primera vez (como las alarmas de Sueño).
    func replaceActivities(_ list: [Activity]) async {
        activities = list
        ActivityListStore.save(list, defaults)
        await planNotifications(askIfNeeded: true, now: Date())
        publishFocus(now: Date())
    }

    /// «Empezar ahora»: un pomodoro de 25 y 5 minutos, cuatro vueltas (gym: una hora, sin pomodoro).
    func startNow(_ kind: ActivityKind, now: Date = Date()) async {
        guard kind != .lesson else { return }
        let pomodoro = kind != .gym
        let activity = Activity(days: [], hour: 0, minute: 0, kind: kind,
                                durationMinutes: pomodoro ? 4 * 30 : 60,
                                focusMinutes: pomodoro ? 25 : 0,
                                breakMinutes: pomodoro ? 5 : 0)
        rush = ActivityRush(activity: activity, started: now)
        ActivityListStore.saveRush(rush, defaults)
        defaults.set(kind.rawValue, forKey: ActivityDefaults.lastKind)
        await planNotifications(askIfNeeded: true, now: now)
        publishFocus(now: now)
    }

    /// «Parar»: se quita «Empezar ahora» y sus avisos pendientes.
    func stopNow(now: Date = Date()) async {
        rush = nil
        ActivityListStore.saveRush(nil, defaults)
        await planNotifications(askIfNeeded: false, now: now)
        publishFocus(now: now)
    }

    /// Al abrir la app o volver a ella: anota lo que terminó, quita «Empezar ahora» si ya acabó, avisa de foco y
    /// vuelve a programar los avisos (por si cambió algo fuera).
    func refresh(now: Date = Date()) async {
        reconcile(now: now)
        if let rush, rush.end <= now {
            self.rush = nil
            ActivityListStore.saveRush(nil, defaults)
        }
        publishFocus(now: now)
        await planNotifications(askIfNeeded: false, now: now)
    }

    /// Lo que terminaste (para «Tu semana»).
    func endings() -> [ActivityEnding] {
        ActivityListStore.entries(defaults)
    }

    /// Lo que está en marcha ahora (la tarjeta muestra su fase y la cuenta atrás).
    func current(now: Date = Date()) -> ActivityNow? {
        ActivityPlanner.current(activities, rush: rush.map { (activity: $0.activity, started: $0.started) }, now: now, calendar: calendar)
    }

    /// La próxima actividad programada dentro de una semana.
    func next(now: Date = Date()) -> (activity: Activity, start: Date)? {
        ActivityPlanner.next(activities, now: now, calendar: calendar)
    }

    // MARK: - Lo que terminó

    /// Anota las actividades que acabaron desde la última vez (no hace falta que la app corriera a la hora).
    /// La primera vez solo marca el momento: no anota el pasado.
    private func reconcile(now: Date) {
        let last = defaults.double(forKey: ActivityDefaults.reconciled)
        defaults.set(now.timeIntervalSince1970, forKey: ActivityDefaults.reconciled)
        guard last > 0 else { return }
        let from = max(Date(timeIntervalSince1970: last), now.addingTimeInterval(-7 * 86_400))
        var found = ActivityPlanner.endings(activities, from: from, to: now, calendar: calendar)
        if let rush, let ending = ActivityPlanner.rushEnding(rush.activity, started: rush.started, from: from, to: now) {
            found.append(ending)
        }
        ActivityListStore.append(found, defaults)
        for ending in found { // (1.16.0) Tu recap: lo que terminó y los minutos de concentración
            RecapStore.activityEnded(kind: ending.kind, minutes: ending.minutes, defaults: defaults)
        }
    }

    // MARK: - Bandera de foco

    /// Escribe «focusOn» y avisa a la capa web si cambió (focus.js: Capri se calla mientras dura el foco).
    private func publishFocus(now: Date) {
        let on = ActivityPlanner.focusing(activities, rush: rush.map { (activity: $0.activity, started: $0.started) }, now: now, calendar: calendar)
        defaults.set(on, forKey: ActivityDefaults.focusOn)
        // el widget de Pomodoro se redibuja si cambió lo que está en marcha (WidgetSync solo escribe si cambió)
        WidgetSync.activities(now: now)
        guard on != lastFocus else { return }
        lastFocus = on
        CapriBridge.shared.emit("focus:set", ["on": on])
    }

    // MARK: - Avisos

    /// Quita los avisos anteriores y programa los nuevos: «Empezar ahora» primero, luego cada semana.
    private func planNotifications(askIfNeeded: Bool, now: Date) async {
        let center = UNUserNotificationCenter.current()
        let previous = defaults.stringArray(forKey: ActivityDefaults.notificationIds) ?? []
        center.removePendingNotificationRequests(withIdentifiers: previous)
        defaults.set([], forKey: ActivityDefaults.notificationIds)

        guard await LocalNotice.allowed(askIfNeeded: askIfNeeded) else { return }
        let who = ActivityText.who(AppConfig.shared.string("userName"))
        var ids: [String] = []

        // «Empezar ahora»: cada cambio de foco, descanso y el final, contados desde ahora (intervalo de tiempo).
        if let rush {
            for moment in rush.activity.beats() where moment.phase != .start {
                let at = rush.started.addingTimeInterval(TimeInterval(moment.offset * 60))
                let seconds = at.timeIntervalSince(now)
                guard seconds >= 1, ids.count < ActivityDefaults.maxPending else { continue }
                let text = Self.phrase(moment.phase, activity: rush.activity, time: nil, who: who)
                let id = "capri.act.rush.\(moment.offset).\(moment.phase.rawValue)"
                await Self.add(id: id, title: text.title, body: text.text,
                               trigger: UNTimeIntervalNotificationTrigger(timeInterval: seconds, repeats: false),
                               phase: moment.phase.rawValue, lesson: rush.activity.kind == .lesson)
                ids.append(id)
            }
        }

        // Programadas: una hora antes, el inicio, foco y descanso, y el final, cada semana en su día.
        for moment in ActivityPlanner.weeklyMoments(activities) {
            guard ids.count < ActivityDefaults.maxPending else { break }
            let activity = activities[moment.activityIndex]
            let time = Self.clock(activity.hour, activity.minute)
            let text = Self.phrase(moment.phase, activity: activity, time: time, who: who)
            let id = "capri.act.\(moment.activityIndex).\(moment.weekday).\(moment.hour).\(moment.minute).\(moment.phase.rawValue)"
            var parts = DateComponents()
            parts.weekday = moment.weekday
            parts.hour = moment.hour
            parts.minute = moment.minute
            await Self.add(id: id, title: text.title, body: text.text,
                           trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: true),
                           phase: moment.phase.rawValue, lesson: activity.kind == .lesson)
            ids.append(id)
        }
        defaults.set(ids, forKey: ActivityDefaults.notificationIds)
    }

    /// El texto de cada fase (ActivityText). Una clase tiene su aviso especial.
    private static func phrase(_ phase: ActivityPhase, activity: Activity, time: String?, who: String) -> (title: String, text: String) {
        let label = activity.label
        switch phase {
        case .soon:
            if activity.kind == .lesson {
                return ActivityText.classSoon(name: label, time: time ?? "", who: who)
            }
            return ActivityText.soon(label: label, time: time ?? "")
        case .start:
            return ActivityText.start(label: label, focus: activity.focusMinutes, rest: activity.breakMinutes,
                                      length: activity.lengthMinutes, pomodoro: activity.hasPomodoro)
        case .focus:
            return ActivityText.focus(label: label, minutes: activity.focusMinutes)
        case .rest:
            return ActivityText.rest(minutes: activity.breakMinutes)
        case .end:
            return ActivityText.end(label: label, who: who)
        }
    }

    private static func clock(_ hour: Int, _ minute: Int) -> String {
        String(format: "%ld:%02ld", hour, minute)
    }

    private static func add(id: String, title: String, body: String, trigger: UNNotificationTrigger,
                            phase: String = "", lesson: Bool = false) async {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        // con la app abierta, ActivityNoticeDelegate se lo pasa a la capa web (agenda.js: burbuja + frase grabada del foco)
        content.userInfo = ["capri.phase": phase, "capri.kind": lesson ? "class" : "act"]
        content.sound = .default
        content.threadIdentifier = "capri.activities"
        let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
        try? await UNUserNotificationCenter.current().add(request)
    }
}
