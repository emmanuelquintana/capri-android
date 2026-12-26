import Foundation

// Los enlaces capri://… de los widgets (CapriWidgets) hacen en la app lo mismo que su botón equivalente.
// iOS: el widget no puede ejecutar la acción sin abrir Capri (sin AppIntents interactivos), así que siempre
// abre la app y la acción ocurre aquí. Tocar «Capri» en el widget solo abre la app.
@MainActor
enum WidgetLinks {
    /// Hace la acción de `url` y avisa con `notice` (un texto breve para el banner de RootView).
    static func handle(_ url: URL, notice: @escaping (String) -> Void) {
        guard url.scheme == WidgetURL.scheme else { return }
        let route = (url.host ?? "") + url.path
        switch route {
        case "sleep/start":
            sleepStart(notice)
        case "sleep/stop":
            sleepStop(notice)
        case "pomodoro/start":
            pomodoroStart(notice)
        case "pomodoro/stop":
            pomodoroStop(notice)
        case "talk":
            // (1.18) Widgets a tu medida: «Hablar» abre el chat. look y dress (y open) solo abren la app.
            AppNavigator.shared.requestedTab = .chat
            notice("Aquí estoy, choom")
        default:
            break // capri://open, capri://look, capri://dress: solo abrir
        }
    }

    /// Igual que el botón «Buenas noches» de Sueño: con la última alarma guardada (sleep.lastAlarm, como SleepView).
    private static func sleepStart(_ notice: @escaping (String) -> Void) {
        if (SleepStore.state()["on"] as? Bool) == true {
            notice("Capri ya está durmiendo contigo")
            return
        }
        let lastAlarm = UserDefaults.standard.object(forKey: "sleep.lastAlarm") as? Int ?? 7 * 60
        let alarmMs: Double = lastAlarm < 0 ? 0 : nextAlarm(minutes: lastAlarm).timeIntervalSince1970 * 1000
        Task {
            _ = await SleepStore.start(alarmMs: alarmMs)
            notice("Buenas noches: Capri duerme contigo")
        }
    }

    /// Igual que «Ya desperté»: la noche se guarda y se cuenta.
    private static func sleepStop(_ notice: @escaping (String) -> Void) {
        guard let night = SleepStore.stop() else {
            notice("Capri no estaba durmiendo")
            return
        }
        var values: [String: Double] = [:]
        for (key, value) in night {
            if let number = value as? NSNumber {
                values[key] = number.doubleValue
            }
        }
        notice(SleepView.summary(values))
    }

    /// «Empezar» del pomodoro: «Empezar ahora» con el último tipo que empezaste (25 y 5), como Agenda.lastKind.
    private static func pomodoroStart(_ notice: @escaping (String) -> Void) {
        if ActivityStore.shared.rush != nil {
            notice("Ya hay una actividad en marcha")
            return
        }
        let kind = ActivityListStore.lastKind()
        Task {
            await ActivityStore.shared.startNow(kind)
            notice("Pomodoro en marcha: \(kind.title)")
        }
    }

    /// «Parar»: quita «Empezar ahora», como Agenda.stopNow.
    private static func pomodoroStop(_ notice: @escaping (String) -> Void) {
        guard ActivityStore.shared.rush != nil else {
            notice("No hay un pomodoro en marcha")
            return
        }
        Task {
            await ActivityStore.shared.stopNow()
            notice("Pomodoro parado")
        }
    }

    /// La próxima vez que sea esa hora (como SleepView.nextAlarmDate: si ya pasó, mañana).
    private static func nextAlarm(minutes: Int) -> Date {
        let calendar = Calendar.current
        var parts = calendar.dateComponents([.year, .month, .day], from: Date())
        parts.hour = minutes / 60
        parts.minute = minutes % 60
        parts.second = 0
        var date = calendar.date(from: parts) ?? Date()
        if date.timeIntervalSinceNow < 60 {
            date = calendar.date(byAdding: .day, value: 1, to: date) ?? date
        }
        return date
    }
}
