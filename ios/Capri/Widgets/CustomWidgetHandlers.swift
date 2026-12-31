import Foundation
import UIKit
import WidgetKit

// (1.18) Los métodos del puente de «Widgets a tu medida» (HostBridge.kt "widget:*"), con las mismas formas de respuesta
// que Android. Los diseños van al App Group (CustomDesignStore.swift) y los widgets de CapriWidgets (CustomWidgets.swift)
// los leen de ahí.
//
// Límites de iOS (no se pueden saltar):
// - La app NO puede poner un widget en la pantalla de inicio: widget:pin responde {ok:false, supported:false} y la
//   página muestra los pasos a mano. Solo Android puede pedir el widget (requestPinAppWidget).
// - widget:placed cuenta los widgets que hay, con WidgetCenter.getCurrentConfigurations y el diseño de cada uno.
//   Lo que el widget elige vive en su AppIntent (CustomDesignIntents.swift); si iOS no lo devuelve, el conteo sale vacío.
// - El widget no lee la batería ni la frase de la app en vivo: la app las escribe en el App Group (WidgetSync.device).
//   El reloj y la fecha sí van en vivo (Text(date, style: .time / .date)).
// - La «cara» (face) no se dibuja todavía en iOS.
// - Sin App Group compartido (firma sin el entitlement), los widgets muestran su tarjeta neutra.

enum CustomWidgetHandlers {
    /// Métodos que registra este archivo (se restan de UnsupportedHandlers.names).
    static let handled: Set<String> = ["widget:sync", "widget:pin", "widget:placed", "widget:remove"]
}

/// Registra los handlers de CustomWidgetHandlers.handled. Se llama desde CapriBridge.makeDefault() antes de UnsupportedHandlers.
func registerCustomWidgetHandlers(_ bridge: CapriBridge) {
    // La batería, la frase y «en línea» para los widgets: al arrancar y cuando cambia la batería (WidgetSync.device).
    Task { @MainActor in
        WidgetSync.device()
    }
    NotificationCenter.default.addObserver(forName: UIDevice.batteryLevelDidChangeNotification, object: nil, queue: .main) { _ in
        Task { @MainActor in WidgetSync.device() }
    }

    // {"designs": [ … ]} → true. Guarda los diseños (máx 12, cada uno comprobado) y redibuja los widgets.
    bridge.register("widget:sync") { args in
        let designs = BridgeArgs.object(args)["designs"] as? [[String: Any]] ?? []
        CustomDesignStore.save(designs)
        WidgetCenter.shared.reloadAllTimelines()
        return true
    }

    // {"id": "w_…"} → {ok, supported, reason?}. En iOS nunca se puede poner el widget solo: supported false
    // hace que la página diga cómo añadirlo a mano. Si el diseño no existe, lo dice (como Android).
    bridge.register("widget:pin") { args in
        let id = BridgeArgs.string(args, "id")
        if CustomDesignStore.find(id) == nil {
            return ["ok": false, "supported": true, "reason": "missing"] as [String: Any]
        }
        return ["ok": false, "supported": false, "reason": "ios"] as [String: Any]
    }

    // → {designId: cuántos widgets lo muestran}
    bridge.register("widget:placed") { _ in
        let counts: [String: Int] = await customPlacedCounts()
        return counts
    }

    // {"id": "w_…"} → true. Quita el diseño; sus widgets pasan a su tarjeta neutra.
    bridge.register("widget:remove") { args in
        CustomDesignStore.remove(BridgeArgs.string(args, "id"))
        WidgetCenter.shared.reloadAllTimelines()
        return true
    }
}

/// Cuántos widgets a tu medida muestran cada diseño. Solo cuenta los de nuestros tres tipos (CustomDesignStore.kinds).
private func customPlacedCounts() async -> [String: Int] {
    await withCheckedContinuation { continuation in
        WidgetCenter.shared.getCurrentConfigurations { result in
            var counts: [String: Int] = [:]
            if case .success(let infos) = result {
                for info in infos where CustomDesignStore.kinds.values.contains(info.kind) {
                    let choice: Any? = info.configuration
                    if let id = (choice as? CustomDesignChoice)?.designId {
                        counts[id, default: 0] += 1
                    }
                }
            }
            continuation.resume(returning: counts)
        }
    }
}
