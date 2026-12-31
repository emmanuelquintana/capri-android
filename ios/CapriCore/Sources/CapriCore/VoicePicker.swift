import Foundation

/// Elige la frase que suena para un evento.
/// - Cooldown por evento: si no ha pasado el tiempo configurado desde la última frase de ese evento, devuelve nil.
/// - No repite: nunca devuelve el último clip elegido para ese evento. Si el evento solo tiene ese clip, devuelve nil.
public final class VoicePicker {
    private let cooldowns: [String: TimeInterval]
    private let now: () -> Date
    private let lock = NSLock()
    private var lastPlayedAt: [String: Date] = [:]
    private var lastClipId: [String: String] = [:]

    public init(cooldowns: [String: TimeInterval], now: @escaping () -> Date) {
        self.cooldowns = cooldowns
        self.now = now
    }

    public func pick(from clips: [VoiceClip], eventId: String) -> VoiceClip? {
        lock.lock()
        defer { lock.unlock() }

        let current = now()
        if let last = lastPlayedAt[eventId],
           current.timeIntervalSince(last) < (cooldowns[eventId] ?? 0) {
            return nil
        }
        let previous = lastClipId[eventId]
        let candidates = clips.filter { $0.eventId == eventId && $0.id != previous }
        guard let chosen = candidates.randomElement() else {
            return nil
        }
        lastPlayedAt[eventId] = current
        lastClipId[eventId] = chosen.id
        return chosen
    }
}
