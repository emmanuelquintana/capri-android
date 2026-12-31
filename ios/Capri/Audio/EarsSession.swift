import AVFoundation
import Foundation

/// La sesión de audio mientras Capri escucha: micrófono y altavoz a la vez (playAndRecord), con la entrada elegida.
/// La voz y el dictado la usan para volver a esta sesión en vez de soltar el micrófono.
enum EarsSession {
    private static let lock = NSLock()
    private static var isActive = false

    /// Verdadero desde que el oído arranca hasta que se para.
    static var active: Bool {
        get {
            lock.lock()
            defer { lock.unlock() }
            return isActive
        }
        set {
            lock.lock()
            isActive = newValue
            lock.unlock()
        }
    }

    /// Deja la sesión como la quiere el oído y aplica la entrada elegida.
    static func configure() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth, .mixWithOthers])
        try session.setActive(true)
        MicInput.apply()
    }

    /// Si el oído está activo, vuelve a dejar la sesión de escucha. Si no, no hace nada.
    static func restoreIfActive() {
        guard active else { return }
        try? configure()
    }
}
