import Foundation

/// Un micrófono que iOS puede usar como entrada (sin AVFoundation: se lee desde la app).
public struct MicPort: Equatable, Sendable {
    public let uid: String
    public let name: String
    /// Etiqueta corta en español: Integrado, Bluetooth, Auriculares, USB u Otro.
    public let kind: String

    public init(uid: String, name: String, kind: String) {
        self.uid = uid
        self.name = name
        self.kind = kind
    }
}

/// La elección del micrófono: el guardado si sigue conectado; si no (o nunca se eligió), automático (nil).
public enum MicChoice {
    public static func resolve(saved: String?, available: [MicPort]) -> MicPort? {
        guard let saved else { return nil }
        return available.first { $0.uid == saved }
    }
}
