import AVFoundation
import Foundation
import UIKit

/// (1.18) Automatizaciones con tu voz en iPhone. La capa web de Android (host.js) escucha dos eventos del teléfono y
/// corre las reglas con ellos (automations.js):
///   "audio:headphones" {connected, kind, name}   como AudioWatch.kt (kind: wired | usb | bluetooth)
///   "battery:update"   {percent, charging, full} como CapriService.kt, cada vez que cambia
/// Aquí se emiten lo mismo. iOS no tiene evento de cargador: el JS lo saca del cambio de «charging».
/// Solo mientras Capri está abierta: con la app en segundo plano iOS no deja correr las reglas (la pantalla lo dice).
@MainActor
final class AutomationSignals {
    static let shared = AutomationSignals()

    /// Como AudioWatch.DEBOUNCE_MS: un cambio cuenta si sigue 1,5 s después (un cambio de perfil Bluetooth no cuenta).
    private static let debounce: UInt64 = 1_500_000_000

    private var started = false
    private var headphones = false   // el estado último dicho, o el que había al arrancar (eso no se anuncia)
    private var kind = ""            // del último audífono visto, para que la desconexión diga cuál era
    private var name = ""
    private var settle: Task<Void, Never>?
    private var lastBattery = ""     // "porcentaje/cargando", como CapriService

    private init() {}

    /// Arranca las escuchas una sola vez. Los audífonos que ya estaban no se anuncian; la batería sí manda su primera lectura.
    func start() {
        guard !started else { return }
        started = true
        UIDevice.current.isBatteryMonitoringEnabled = true
        let center = NotificationCenter.default
        center.addObserver(forName: UIDevice.batteryLevelDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.batteryChanged() }
        }
        center.addObserver(forName: UIDevice.batteryStateDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.batteryChanged() }
        }
        center.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.routeChanged() }
        }
        let now = outputs()
        headphones = !now.isEmpty
        if let first = now.first { remember(first) }
        batteryChanged()
    }

    /// Cada cambio de ruta reinicia la espera: solo cuenta el estado que dura DEBOUNCE.
    private func routeChanged() {
        settle?.cancel()
        settle = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: Self.debounce)
            guard !Task.isCancelled else { return }
            self?.settled()
        }
    }

    private func settled() {
        let now = outputs()
        let on = !now.isEmpty
        if let first = now.first { remember(first) }
        guard on != headphones else { return }
        headphones = on
        DiagLog.append(level: "I", text: "audífonos \(on ? "conectados" : "desconectados"): \(kind)\(name.isEmpty ? "" : " (\(name))")")
        CapriBridge.shared.emit("audio:headphones", ["connected": on, "kind": kind, "name": name])
    }

    /// Como AudioWatch.onSettled: solo batería que cambió (porcentaje o carga) sale a la página.
    private func batteryChanged() {
        let device = UIDevice.current
        let level = device.batteryLevel
        guard level >= 0 else { return }
        let state = device.batteryState
        let charging = state == .charging || state == .full
        let percent = Int((level * 100).rounded())
        let key = "\(percent)/\(charging)"
        guard key != lastBattery else { return }
        lastBattery = key
        CapriBridge.shared.emit("battery:update", ["percent": percent, "charging": charging, "full": state == .full])
    }

    /// Las salidas de audífonos ahora (como AudioRoutes.HEADPHONES: con cable, USB y Bluetooth). Sin altavoz ni pantalla.
    private func outputs() -> [AVAudioSessionPortDescription] {
        AVAudioSession.sharedInstance().currentRoute.outputs.filter { Self.kindOf($0.portType) != nil }
    }

    private func remember(_ port: AVAudioSessionPortDescription) {
        kind = Self.kindOf(port.portType) ?? kind
        name = port.portName.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// wired | usb | bluetooth, como AudioWatch.kindOf; nil si el puerto no es de audífonos.
    private static func kindOf(_ port: AVAudioSession.Port) -> String? {
        switch port {
        case .headphones: return "wired"
        case .usbAudio: return "usb"
        case .bluetoothA2DP, .bluetoothHFP, .bluetoothLE: return "bluetooth"
        default: return nil
        }
    }
}
