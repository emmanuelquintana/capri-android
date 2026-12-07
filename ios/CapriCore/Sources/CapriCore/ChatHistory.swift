import Foundation

/// Historial de chat persistido como JSON en disco.
///
/// - Escritura atómica (`Data.write(options: .atomic)`): un fallo a mitad no deja el archivo corrupto.
/// - Se conservan como máximo `maxMessages` mensajes; se descartan los más antiguos.
/// - Si el archivo no existe o no se puede leer, el historial empieza vacío.
public final class ChatHistory {
    public static let maxMessages = 500

    private let fileURL: URL
    private let lock = NSLock()
    private var storage: [ChatMessage]

    public init(fileURL: URL) {
        self.fileURL = fileURL
        self.storage = Self.load(from: fileURL)
    }

    public var messages: [ChatMessage] {
        lock.lock()
        defer { lock.unlock() }
        return storage
    }

    /// Añade un mensaje y guarda. Si la escritura falla, el historial en memoria no cambia.
    public func append(_ message: ChatMessage) throws {
        lock.lock()
        defer { lock.unlock() }

        var updated = storage
        updated.append(message)
        if updated.count > Self.maxMessages {
            updated.removeFirst(updated.count - Self.maxMessages)
        }
        try persist(updated)
        storage = updated
    }

    /// Borra todo el historial, también en disco.
    public func clear() throws {
        lock.lock()
        defer { lock.unlock() }

        try persist([])
        storage = []
    }

    // MARK: - Privado

    private func persist(_ items: [ChatMessage]) throws {
        let data = try JSONEncoder().encode(items)
        try FileManager.default.createDirectory(
            at: fileURL.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )
        try data.write(to: fileURL, options: .atomic)
    }

    private static func load(from url: URL) -> [ChatMessage] {
        guard
            let data = try? Data(contentsOf: url),
            let items = try? JSONDecoder().decode([ChatMessage].self, from: data)
        else {
            return []
        }
        return Array(items.suffix(maxMessages))
    }
}
