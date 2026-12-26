import CapriCore
import Foundation

/// Métodos del puente del «Reportar con un toque» (HostBridge.kt "report:quick"): un fallo de respuesta del chat o
/// del oído abre la hoja de QuickReport (el envío espera a que ella toque «Enviar»).
enum QuickReportHandlers {
    /// Métodos que registra este archivo (se restan de UnsupportedHandlers.names).
    static let handled: Set<String> = ["report:quick"]
}

/// Registra los handlers de QuickReportHandlers.handled. Se llama desde CapriBridge.makeDefault() antes de UnsupportedHandlers.
func registerQuickReportHandlers(_ bridge: CapriBridge) {
    // {"kind": "key" | …, "code": "palabra"} → true. La hoja muestra lo que va; nada se envía aquí.
    bridge.register("report:quick") { args in
        let kind = BridgeArgs.string(args, "kind")
        let code = BridgeArgs.string(args, "code")
        await QuickReport.shared.request(kind: kind, code: code)
        return true
    }
}
