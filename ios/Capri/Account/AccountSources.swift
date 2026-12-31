import CapriCore
import Foundation

// (1.18) Lo que este iPhone tiene de tu cuenta y dónde se pone lo que trae una copia: config.json, memory.json,
// chatlog.json y conversations.json (BridgeStorage y Conversations). Igual que CopyBackup.swift, sin inventar nada nuevo.
// AccountService y AccountSnapshot los usan desde el hilo principal.

/// Lo que se lee de este iPhone para el snapshot.
struct BridgeAccountSource: AccountSource {
    func config() -> [String: Any] {
        BridgeStorage.readConfig()
    }

    func memory() -> [String: Any]? {
        BridgeStorage.loadMemory()
    }

    func chatLog() -> [[String: Any]] {
        BridgeStorage.chatLog()
    }

    func conversations() -> [String: Any]? {
        guard let data = BridgeStorage.readData(BridgeAccountSource.conversationsFile) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    /// El nombre del archivo lo guarda Conversations (clase @MainActor); se lee en el hilo principal.
    static var conversationsFile: String {
        MainActor.assumeIsolated { Conversations.fileName }
    }
}

/// Dónde se pone lo que trae una copia. Escribir ajustes avisa a la página y a SwiftUI, igual que CopyBackup.mergeConfig.
struct BridgeAccountSink: AccountSink {
    func writeConfig(_ config: [String: Any]) throws {
        try BridgeStorage.writeConfig(config)
        CapriBridge.shared.emit("settings:apply", config)
        AppConfig.shared.objectWillChange.send()
    }

    func writeMemory(_ memory: [String: Any]) throws {
        let data = try JSONSerialization.data(withJSONObject: memory, options: [.sortedKeys])
        try BridgeStorage.saveMemory(data)
    }

    /// El chat completo que debe quedar; se recorta a lo más nuevo que guarda la app (BridgeStorage.chatLogMax).
    func writeChat(_ entries: [[String: Any]]) throws {
        let kept = Array(entries.suffix(BridgeStorage.chatLogMax))
        let data = try JSONSerialization.data(withJSONObject: kept, options: [])
        try BridgeStorage.writeData(data, BridgeStorage.chatLogFile)
    }

    func writeConversations(_ conversations: [String: Any]) throws {
        let data = try JSONSerialization.data(withJSONObject: conversations, options: [.sortedKeys])
        try BridgeStorage.writeData(data, BridgeAccountSource.conversationsFile)
        MainActor.assumeIsolated {
            Conversations.shared.reloadFromDisk()
        }
    }
}
