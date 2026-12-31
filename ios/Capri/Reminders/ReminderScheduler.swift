import CapriCore
import Foundation
import UserNotifications

/// Los recordatorios (medicinas, «hora de salir», pausas, «recuérdame…») con Capri cerrada: al pasar a segundo plano
/// se programan como avisos locales (UNUserNotificationCenter) con ReminderPlan; al volver a la app, la propia
/// página los hace sonar y se quitan los avisos para que no se dupliquen.
@MainActor
final class ReminderScheduler {
    static let shared = ReminderScheduler()

    static let prefix = "capri.rem."
    static let category = "capri.reminder"
    static let doneAction = "capri.rem.done"
    /// iOS guarda como máximo 64 avisos pendientes; dejamos hueco para los que no son de Capri.
    private static let maxPending = 60

    private static let strings: [String: [String: String]] = [
        "nag": [
            "es": "Sigue pendiente: %@. Dime “ya lo hice” cuando termines.",
            "en": "Still pending: %@. Tell me “I did it” when you finish.",
            "fr": "Toujours à faire : %@. Dis-moi « c'est fait » quand tu as fini.",
            "pt": "Ainda pendente: %@. Diga “já fiz” quando terminar.",
            "ru": "Всё ещё в планах: %@. Скажи «уже сделал», когда закончишь.",
            "vi": "Vẫn chưa xong: %@. Nói “xong rồi” khi bạn làm xong nhé.",
            "ja": "まだ残っています：%@。終わったら「やった」と教えてね。",
            "de": "Noch offen: %@. Sag „erledigt“, wenn du fertig bist.",
            "it": "Ancora in sospeso: %@. Dimmi “fatto” quando hai finito.",
        ],
        "done": [
            "es": "Ya lo hice",
            "en": "I did it",
            "fr": "C'est fait",
            "pt": "Já fiz",
            "ru": "Уже сделал",
            "vi": "Xong rồi",
            "ja": "やった",
            "de": "Erledigt",
            "it": "Fatto",
        ],
        "default": [
            "es": "Recordatorio",
            "en": "Reminder",
            "fr": "Rappel",
            "pt": "Lembrete",
            "ru": "Напоминание",
            "vi": "Nhắc nhở",
            "ja": "リマインダー",
            "de": "Erinnerung",
            "it": "Promemoria",
        ],
    ]

    private static func text(_ key: String, _ lang: String) -> String {
        guard let row = strings[key] else { return "" }
        return row[lang] ?? row["en"] ?? row["es"] ?? ""
    }

    private init() {}

    /// Al pasar a segundo plano: quita los avisos de recordatorios anteriores y programa los de ahora.
    func syncForBackground() async {
        registerCategory()
        let center = UNUserNotificationCenter.current()
        let specs = ReminderSpec.parse(BridgeStorage.readConfig()["reminders"])

        let pending = await center.pendingNotificationRequests()
        let ours = pending.map { $0.identifier }.filter { $0.hasPrefix(Self.prefix) }
        if !ours.isEmpty {
            center.removePendingNotificationRequests(withIdentifiers: ours)
        }
        guard !specs.isEmpty else { return }

        guard await LocalNotice.allowed(askIfNeeded: true) else { return }

        let others = pending.filter { !$0.identifier.hasPrefix(Self.prefix) }.count
        let cap = max(0, Self.maxPending - others)
        let lang = L10n.lang()
        let notices = ReminderPlan.plan(specs, now: Date(), cap: cap)

        for notice in notices {
            let content = UNMutableNotificationContent()
            content.title = "⏰ Capri"
            if notice.isNag {
                content.body = Self.text("nag", lang).replacingOccurrences(of: "%@", with: notice.text)
            } else {
                content.body = notice.text.isEmpty ? Self.text("default", lang) : notice.text
            }
            content.sound = .default
            content.categoryIdentifier = Self.category
            content.userInfo = ["capri.rem": notice.reminderId]

            let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: notice.fire)
            let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
            let request = UNNotificationRequest(identifier: notice.identifier, content: content, trigger: trigger)
            try? await center.add(request)
        }
    }

    /// Con la app abierta, si ya hay algún recordatorio, pide el permiso de avisos (iOS no lo muestra desde segundo plano).
    func askIfNeeded() {
        guard !ReminderSpec.parse(BridgeStorage.readConfig()["reminders"]).isEmpty else { return }
        Task { _ = await LocalNotice.allowed(askIfNeeded: true) }
    }

    /// Al abrir la app: la página de Capri hace sonar sus propios recordatorios, así que se quitan los avisos programados.
    func clearForForeground() {
        let center = UNUserNotificationCenter.current()
        Task {
            let pending = await center.pendingNotificationRequests()
            let ours = pending.map { $0.identifier }.filter { $0.hasPrefix(Self.prefix) }
            if !ours.isEmpty {
                center.removePendingNotificationRequests(withIdentifiers: ours)
            }
        }
    }

    /// La categoría «capri.reminder» con el botón «Ya lo hice» (se registra al programar; el texto sigue el idioma).
    private func registerCategory() {
        let lang = L10n.lang()
        let action = UNNotificationAction(identifier: Self.doneAction, title: Self.text("done", lang), options: [])
        let category = UNNotificationCategory(identifier: Self.category, actions: [action], intentIdentifiers: [], options: [])
        UNUserNotificationCenter.current().setNotificationCategories([category])
    }
}
