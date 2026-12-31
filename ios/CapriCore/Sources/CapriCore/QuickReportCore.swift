import Foundation

/// (1.18) «Reportar con un toque»: las reglas del cuerpo fijo del reporte, las mismas que QuickReport.kt y
/// bugreport-core.js. Puro (sin ventanas ni red), para probarlo en CapriCoreTests. El cuerpo nunca lleva texto libre:
/// el tipo sale de una lista cerrada y el código solo entra si es una palabra corta.
public enum QuickReportCore {
    /// De dónde viene el reporte: una respuesta que falló (key, busy, freebusy, other), los oídos, un cierre
    /// inesperado (crash) o Ajustes (manual). Cualquier otro tipo se vuelve «other».
    public static let kinds = ["key", "busy", "freebusy", "other", "ears", "crash", "manual"]

    /// Largo máximo del código.
    public static let maxCode = 20

    /// El tipo de la lista cerrada; si no está en ella, «other».
    public static func kindOf(_ kind: String) -> String {
        kinds.contains(kind) ? kind : "other"
    }

    /// Un código válido es una palabra corta: de 1 a 20 caracteres, letras minúsculas ASCII, dígitos o «_».
    public static func isValidCode(_ code: String) -> Bool {
        guard code.count >= 1, code.count <= maxCode else { return false }
        return code.allSatisfy { ch in
            ch == "_" || ("a" <= ch && ch <= "z") || ("0" <= ch && ch <= "9")
        }
    }

    /// El cuerpo fijo: «[Reporte de un toque] tipo: <kind>» y, si el código es válido, «· código: <code>».
    public static func quickText(kind: String, code: String) -> String {
        let c = isValidCode(code) ? " · código: \(code)" : ""
        return "[Reporte de un toque] tipo: \(kindOf(kind))\(c)"
    }
}
