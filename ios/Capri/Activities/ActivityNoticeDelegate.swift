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
}
