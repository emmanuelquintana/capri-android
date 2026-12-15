import Foundation
import WidgetKit

// Escribe en el App Group lo que muestran los widgets (sueño y pomodoro) y pide que se redibujen.
// Solo escribe cuando cambia algo (así no se gastan recargas). Sin App Group real, las escrituras no las ve el widget.
enum WidgetSync {
    private static let lock = NSLock()
    /// Última firma escrita por cada origen («sleep», «pomo»): sin cambio, no se escribe ni se recarga.
    private static var lastSignature: [String: String] = [:]

    /// El sueño cambió (Buenas noches / Ya desperté). Se llama antes de tomar el bloqueo de SleepStore.
    static func sleep(on: Bool, startMs: Double) {
        publish(source: "sleep", values: [
            WidgetShared.sleepOn: on,
            WidgetShared.sleepStart: startMs,
        ])
    }

    /// Lo que está en marcha y lo siguiente (Agenda.kt: current/next). Se llama cada vez que cambia el foco.
    static func activities(now: Date = Date()) {
        let calendar = Calendar.current
        let list = ActivityListStore.load()
        let rush = ActivityListStore.loadRush().map { (activity: $0.activity, started: $0.started) }
        var values: [String: Any] = [:]
        if let current = ActivityPlanner.current(list, rush: rush, now: now, calendar: calendar) {
            values[WidgetShared.pomoOn] = true
            values[WidgetShared.pomoTitle] = current.label
            values[WidgetShared.pomoFocus] = current.focus
            values[WidgetShared.pomoBreak] = current.phase == .rest
            values[WidgetShared.pomoEnd] = current.next.timeIntervalSince1970
        } else {
            values[WidgetShared.pomoOn] = false
            values[WidgetShared.pomoTitle] = ""
            values[WidgetShared.pomoFocus] = false
            values[WidgetShared.pomoBreak] = false
            values[WidgetShared.pomoEnd] = 0.0
        }
        if let next = ActivityPlanner.next(list, now: now, calendar: calendar) {
            values[WidgetShared.nextTitle] = next.activity.label
            values[WidgetShared.nextStart] = next.start.timeIntervalSince1970
        } else {
            values[WidgetShared.nextTitle] = ""
            values[WidgetShared.nextStart] = 0.0
        }
        publish(source: "pomo", values: values)
    }

    private static func publish(source: String, values: [String: Any]) {
        let signature = values.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: ";")
        lock.lock()
        guard lastSignature[source] != signature else {
            lock.unlock()
            return
        }
        lastSignature[source] = signature
        lock.unlock()

        // iOS: sin App Group en el entitlement este suite no es compartido; no es un error de la app.
        guard let defaults = UserDefaults(suiteName: WidgetShared.suite) else { return }
        for (key, value) in values {
            defaults.set(value, forKey: key)
        }
        defaults.set(Date().timeIntervalSince1970, forKey: WidgetShared.updated)
        DispatchQueue.main.async {
            WidgetCenter.shared.reloadAllTimelines()
        }
    }
}
