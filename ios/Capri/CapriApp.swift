import CapriCore
import SwiftUI
import UserNotifications

@main
struct CapriApp: App {
    @StateObject private var model = AppModel()

    init() {
        // Antes de que cargue la página: re-sella claves antiguas o en texto plano (ver BridgeStorage.upgradeSecrets).
        BridgeStorage.upgradeSecrets()
        UNUserNotificationCenter.current().delegate = ActivityNoticeDelegate.shared
    }

    var body: some Scene {
        WindowGroup {
            RootView().appLockGate()
                .environmentObject(model)
        }
    }
}

/// Estado compartido de la app: ajustes, historial, secretos y voz.
@MainActor
final class AppModel: ObservableObject {
    @Published private(set) var settings: CapriSettings
    let settingsStore: SettingsStore
    let secrets: SecretStore
    let history: ChatHistory
    let voice: VoiceService

    init() {
        let store = SettingsStore(defaults: .standard)
        settingsStore = store
        settings = store.load()
        secrets = KeychainSecretStore()

        let support = (try? FileManager.default.url(
            for: .applicationSupportDirectory,
            in: .userDomainMask,
            appropriateFor: nil,
            create: true)) ?? FileManager.default.temporaryDirectory
        let root = support.appendingPathComponent("Capri", isDirectory: true)
        try? FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
        history = ChatHistory(fileURL: root.appendingPathComponent("chat-history.json"))
        voice = VoiceService(root: VoiceHandlers.packRoot)
    }

    /// Cambia un ajuste y lo guarda en disco.
    func update(_ change: (inout CapriSettings) -> Void) {
        var copy = settings
        change(&copy)
        settings = copy
        settingsStore.save(copy)
    }
}
