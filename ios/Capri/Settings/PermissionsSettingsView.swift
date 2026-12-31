import AVFoundation
import MediaPlayer
import Speech
import SwiftUI
import UIKit
import UserNotifications

/// Ajustes › Permisos (permsPage de MainActivity.kt) con los permisos reales de iPhone: micrófono, reconocimiento de voz,
/// notificaciones, música y red local. Cada uno muestra su estado y lleva a Ajustes del sistema.
struct PermissionsSettingsView: View {
    @State private var microphone: PermStatus = .pending
    @State private var speech: PermStatus = .pending
    @State private var notifications: PermStatus = .pending
    @State private var music: PermStatus = .pending
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        SettingsScreen(title: T("Permisos"), intro: T("Lo que Capri puede hacer en tu iPhone y por qué lo necesita.")) {
            SettingsCard(frame: Hud.green) {
                SettingsTitle(text: "\(grantedCount) de 4 concedidos", color: grantedCount == 4 ? Hud.green : Hud.yellow)

                PermissionRow(
                    title: T("Micrófono"),
                    how: T("Solo mientras mantienes pulsado el botón de dictado del chat."),
                    status: microphone,
                    request: requestMicrophone
                )
                PermissionRow(
                    title: T("Reconocimiento de voz"),
                    how: T("Convierte tu voz en texto para escribir en el chat. Si el dispositivo lo permite, el reconocimiento se hace en el propio iPhone."),
                    status: speech,
                    request: requestSpeech
                )
                PermissionRow(
                    title: T("Notificaciones"),
                    how: T("Avisos de la alarma, el temporizador y las neurodanzas."),
                    status: notifications,
                    request: requestNotifications
                )
                PermissionRow(
                    title: T("Música"),
                    how: T("Lee tu biblioteca de música para poder ponerte tus canciones."),
                    status: music,
                    request: requestMusic
                )
                PermissionRow(
                    title: T("Red local"),
                    how: T("Se pide la primera vez que Capri habla con Ollama en tu PC o con tu Home Assistant por el Wi-Fi. iPhone no deja a la app consultar este permiso: si lo quitaste, vuelve a dártelo en Ajustes."),
                    status: nil,
                    request: nil
                )
            }

            SettingsCard(frame: Hud.lineStrong) {
                SettingsTitle(text: T("Solo en Android"))
                SettingsUnavailable(text: T("Los permisos de superposición, de accesibilidad, de acceso a las notificaciones de otras apps y de uso de apps son de Android. iPhone no deja a una app hacer eso, así que Capri no los pide."))
            }
        }
        .task {
            await refresh()
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active {
                Task { await refresh() }
            }
        }
    }

    private var grantedCount: Int {
        [microphone, speech, notifications, music].filter { $0 == .granted }.count
    }

    /// Lee el estado de cada permiso (la notificación es asíncrona).
    private func refresh() async {
        microphone = Self.microphoneStatus()
        speech = Self.speechStatus()
        music = Self.musicStatus()
        notifications = await Self.notificationStatus()
    }

    private func requestMicrophone() {
        AVAudioApplication.requestRecordPermission { _ in
            Task { await refresh() }
        }
    }

    private func requestSpeech() {
        SFSpeechRecognizer.requestAuthorization { _ in
            Task { await refresh() }
        }
    }

    private func requestNotifications() {
        Task {
            _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
            await refresh()
        }
    }

    private func requestMusic() {
        MPMediaLibrary.requestAuthorization { _ in
            Task { await refresh() }
        }
    }

    private static func microphoneStatus() -> PermStatus {
        switch AVAudioApplication.shared.recordPermission {
        case .granted:
            return .granted
        case .denied:
            return .denied
        default:
            return .pending
        }
    }

    private static func speechStatus() -> PermStatus {
        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized:
            return .granted
        case .denied, .restricted:
            return .denied
        default:
            return .pending
        }
    }

    private static func musicStatus() -> PermStatus {
        switch MPMediaLibrary.authorizationStatus() {
        case .authorized:
            return .granted
        case .denied, .restricted:
            return .denied
        default:
            return .pending
        }
    }

    private static func notificationStatus() async -> PermStatus {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral:
            return .granted
        case .denied:
            return .denied
        default:
            return .pending
        }
    }
}

/// Estado de un permiso. `nil` en la fila significa que iOS no deja consultarlo (red local).
private enum PermStatus {
    case granted
    case denied
    case pending
}

/// Una fila de permiso: nombre, estado, explicación y los botones (pedir, o ir a Ajustes del sistema).
private struct PermissionRow: View {
    let title: String
    let how: String
    let status: PermStatus?
    let request: (() -> Void)?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(title.uppercased())
                    .font(HudFont.head(16))
                    .foregroundStyle(Hud.paper)
                Spacer(minLength: 8)
                Text(badgeText)
                    .font(HudFont.mono(11))
                    .tracking(0.8)
                    .foregroundStyle(badgeColor)
            }

            SettingsBody(text: how, color: Hud.paper2, size: 13)

            if let status = status, status == .pending, let request = request {
                Button(T("Permitir ›")) {
                    request()
                }
                .buttonStyle(HudButtonStyle(.green))
            }

            Button(T("Ajustes del sistema ›")) {
                SettingsKit.openAppSettings()
            }
            .buttonStyle(HudButtonStyle(.line))
        }
        .padding(.vertical, 6)
    }

    private var badgeText: String {
        switch status {
        case .granted:
            return "CONCEDIDO"
        case .denied:
            return "DENEGADO"
        case .pending:
            return "PENDIENTE"
        case .none:
            return T("SE PIDE AL USAR")
        }
    }

    private var badgeColor: Color {
        switch status {
        case .granted:
            return Hud.green
        case .denied:
            return Hud.red
        case .pending, .none:
            return Hud.paper2
        }
    }
}
