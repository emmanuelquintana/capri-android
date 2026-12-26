import Foundation
import UserNotifications

/// Con Capri abierta, el aviso de una actividad (inicio, foco, descanso, fin) se muestra igual y además llega a la capa web
/// como «agenda:remind» (agenda.js): su burbuja y, si tiene el paquete de voz 9.4.0, la frase grabada del foco.
final class ActivityNoticeDelegate: NSObject, UNUserNotificationCenterDelegate {
    static let shared = ActivityNoticeDelegate()

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        let content = notification.request.content
        if let phase = content.userInfo["capri.phase"] as? String, !phase.isEmpty {
            let kind = content.userInfo["capri.kind"] as? String ?? "act"
            let payload: [String: Any] = ["kind": kind, "phase": phase, "title": content.title, "text": content.body]
            Task { @MainActor in
                CapriBridge.shared.emit("agenda:remind", payload)
            }
        }
        completionHandler([.banner, .list, .sound])
    }

    /// Un recordatorio (ReminderScheduler): al tocar el aviso o «Ya lo hice», se quitan sus avisos de insistencia pendientes.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let info = response.notification.request.content.userInfo
        guard let reminderId = info["capri.rem"] as? String, !reminderId.isEmpty else {
            completionHandler()
            return
        }
        // (1.18) «Ya lo hice» con la app cerrada: se anota la toma o el hábito antes de quitar las insistencias.
        if response.actionIdentifier == "capri.rem.done" {
            ReminderDone.record(reminderId: reminderId, ringIdentifier: response.notification.request.identifier)
        }
        let prefix = "capri.rem.\(reminderId)."
        center.getPendingNotificationRequests { requests in
            let ids = requests.map { $0.identifier }.filter { $0.hasPrefix(prefix) && $0.hasSuffix(".nag") }
            if !ids.isEmpty {
                center.removePendingNotificationRequests(withIdentifiers: ids)
            }
            completionHandler()
        }
    }
}
