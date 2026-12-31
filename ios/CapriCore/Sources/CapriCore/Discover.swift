import Foundation

/// (1.18) «Descubre a Capri» (Discover.kt de Android, la misma lógica): una vez por semana, UNA cosa que Capri puede
/// hacer y que no has probado, con un botón que la abre. «Ya la uso» (o abrirla desde ahí) la marca como probada y la
/// elección de la semana pasa a la siguiente. Nunca avisa: ni notificación, ni sonido. Parte pura, sin tipos de la app.
public enum Discover {
    /// Los ids, en el orden en que se ofrecen. Son también los nombres de pantalla que acepta AppNavigator.open.
    /// «easy» enciende el Modo fácil; «recap» es Tu recap.
    public static let order: [String] = [
        "calendar", "lists", "habits", "bills", "routines", "automations", "widgets", "meetings", "places",
        "moments", "easy", "cook", "mood", "journal", "breathe", "stories", "room", "recap",
    ]

    public static let weekMs: Int64 = 7 * 24 * 3600 * 1000

    /// El número de semana de `nowMs` (semanas desde la época; lo que importa es que cambia cada 7 días).
    /// División hacia abajo, como Math.floorDiv en Android (también para instantes anteriores a 1970).
    public static func week(_ nowMs: Int64) -> Int64 {
        let q = nowMs / weekMs
        return nowMs % weekMs < 0 ? q - 1 : q
    }

    /// La elección de esta semana. La elección guardada dura toda la semana (no cambia bajo el dedo) salvo que la
    /// hayas probado entretanto; una semana nueva toma el primer id de `order` que no está probado, no es el que se
    /// ofreció la semana pasada (un «luego» no se repite de inmediato) y `applies`. Nil cuando todo está probado.
    public static func pick(
        tried: Set<String>,
        storedId: String?,
        storedWeek: Int64,
        nowMs: Int64,
        order: [String] = Discover.order,
        applies: (String) -> Bool = { _ in true }
    ) -> String? {
        let w = week(nowMs)
        if let stored = storedId, storedWeek == w, order.contains(stored), !tried.contains(stored), applies(stored) {
            return stored
        }
        if let fresh = order.first(where: { !tried.contains($0) && $0 != storedId && applies($0) }) {
            return fresh
        }
        // solo queda una cosa y es la que se ofreció la semana pasada: ofrecerla otra vez antes que nada
        return order.first(where: { !tried.contains($0) && applies($0) })
    }

    /// Cuántas de `order` están probadas, para «3 de 18».
    public static func triedCount(tried: Set<String>, order: [String] = Discover.order) -> Int {
        order.filter { tried.contains($0) }.count
    }
}
