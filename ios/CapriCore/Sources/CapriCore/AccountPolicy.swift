import Foundation

/// (1.18) Cuándo se guarda sola la cuenta (Account.kt: QUIET_MS, MIN_GAP_MS y QUOTA_RETRY_MS). Pura: no mira el reloj ni la red;
/// quien guarda le pasa la hora y la última copia.
///
/// - Tras el primer cambio, se espera el silencio (15 min) y se guarda una vez.
/// - Como mucho un guardado automático cada 2 horas (la cuota gratis de Firestore es de todos los usuarios).
/// - Si el servidor dice que la cuota del día se acabó, se reintenta a los 90 min; la copia se queda en el teléfono.
public enum AutosavePolicy {
    public static let quietInterval: TimeInterval = 15 * 60
    public static let minGap: TimeInterval = 2 * 60 * 60
    public static let quotaRetry: TimeInterval = 90 * 60

    /// Segundos hasta el próximo guardado: lo que pida [wait] (el silencio o el reintento), pero nunca antes de [minGap]
    /// desde [lastSaved]. Sin última copia, manda [wait].
    public static func delay(wait: TimeInterval, now: Date, lastSaved: Date?) -> TimeInterval {
        let nextAllowed = lastSaved.map { $0.addingTimeInterval(minGap).timeIntervalSince(now) } ?? 0
        return max(0, wait, nextAllowed)
    }

    /// Verdadero si al pasar a segundo plano ya toca guardar (pasaron las 2 horas desde la última copia).
    public static func mayFlushOnBackground(now: Date, lastSaved: Date?) -> Bool {
        delay(wait: 0, now: now, lastSaved: lastSaved) == 0
    }
}
