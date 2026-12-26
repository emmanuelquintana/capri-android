import Foundation

/// (1.18) El estado del bloqueo de Capri (AppLock.kt): si está puesto, cuánto puede estar fuera antes de pedir el código
/// y hasta cuándo queda abierta. Solo vive en memoria: al abrir la app empieza bloqueada.
public struct AppLockState: Equatable {
    /// Los tiempos del botón, en minutos: al salir, 1, 5 y 15.
    public static let graceMinutes = [0, 1, 5, 15]
    /// Holgura: volver a los 2,5 s (girar el teléfono, abrir un aviso) no vuelve a pedir el código.
    public static let slackSeconds: TimeInterval = 2.5

    public var enabled: Bool
    /// Índice en graceMinutes (0...3). Lo que no cuadre se lleva al rango.
    public private(set) var graceIndex: Int
    /// Hasta cuándo queda abierta. .distantPast al empezar (bloqueada); .distantFuture mientras se usa.
    public private(set) var openUntil: Date

    public init(enabled: Bool, graceIndex: Int) {
        self.enabled = enabled
        self.graceIndex = min(max(graceIndex, 0), Self.graceMinutes.count - 1)
        self.openUntil = .distantPast
    }

    /// Segundos que puede estar fuera (nunca menos que la holgura).
    public var graceSeconds: TimeInterval {
        max(TimeInterval(Self.graceMinutes[graceIndex]) * 60, Self.slackSeconds)
    }

    public func isLocked(now: Date) -> Bool {
        enabled && now >= openUntil
    }

    /// La app está en primer plano y no hay código pendiente: queda abierta mientras se usa.
    public mutating func foreground(now: Date) {
        guard enabled, !isLocked(now: now) else { return }
        openUntil = .distantFuture
    }

    /// La app pasa a segundo plano. Solo cuenta la gracia si estaba abierta: una pantalla de bloqueo que tapa la app no cuenta.
    public mutating func leave(now: Date) {
        guard enabled, !isLocked(now: now) else { return }
        openUntil = now.addingTimeInterval(graceSeconds)
    }

    /// Se pasó la huella, la cara o el código del iPhone.
    public mutating func unlock() {
        openUntil = .distantFuture
    }

    /// Cambia si está puesto. Al encenderlo o apagarlo la persona está en la app, así que queda abierta.
    public mutating func setEnabled(_ on: Bool) {
        enabled = on
        openUntil = .distantFuture
    }

    /// Pasa al siguiente tiempo del botón (al salir → 1 → 5 → 15 → al salir).
    public mutating func nextGrace() {
        graceIndex = (graceIndex + 1) % Self.graceMinutes.count
    }

    /// Elige el tiempo del botón por su índice (fuera de rango, se lleva al más cercano).
    public mutating func setGrace(_ index: Int) {
        graceIndex = min(max(index, 0), Self.graceMinutes.count - 1)
    }
}
