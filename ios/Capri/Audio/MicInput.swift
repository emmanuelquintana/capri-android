import AVFoundation
import CapriCore
import Foundation

/// El micrófono que escucha Capri en iPhone. «Automático» deja que iOS elija (los audífonos si hay unos conectados).
enum MicInput {
    static let key = "capri.mic.uid"
    /// Se publica cuando cambia la elección del micrófono (para repintar los ajustes).
    static let changed = Notification.Name("capri.mic.changed")

    /// Las entradas que iOS tiene ahora mismo.
    static func ports() -> [MicPort] {
        let inputs = AVAudioSession.sharedInstance().availableInputs ?? []
        return inputs.map { port in
            MicPort(uid: port.uid, name: port.portName, kind: kindLabel(port.portType))
        }
    }

    /// El micrófono guardado, o nil si es automático.
    static var savedUID: String? {
        UserDefaults.standard.string(forKey: key)
    }

    /// Guarda la elección (nil = automático), la aplica y avisa.
    static func choose(_ uid: String?) {
        if let uid {
            UserDefaults.standard.set(uid, forKey: key)
        } else {
            UserDefaults.standard.removeObject(forKey: key)
        }
        apply()
        NotificationCenter.default.post(name: changed, object: nil)
    }

    /// Pide a iOS el micrófono elegido. Si no está conectado (o es automático), deja que iOS decida.
    static func apply() {
        let session = AVAudioSession.sharedInstance()
        let available = session.availableInputs ?? []
        let ports = available.map { MicPort(uid: $0.uid, name: $0.portName, kind: kindLabel($0.portType)) }
        guard let chosen = MicChoice.resolve(saved: savedUID, available: ports),
              let port = available.first(where: { $0.uid == chosen.uid }) else {
            try? session.setPreferredInput(nil)
            return
        }
        try? session.setPreferredInput(port)
    }

    /// Nombre de la entrada por la que oye ahora mismo.
    static func currentName() -> String {
        AVAudioSession.sharedInstance().currentRoute.inputs.first?.portName ?? "Automático"
    }

    static func permission() -> AVAudioApplication.recordPermission {
        AVAudioApplication.shared.recordPermission
    }

    /// Pide permiso si aún no se ha decidido. Verdadero si se puede escuchar.
    static func ensurePermission() async -> Bool {
        switch permission() {
        case .granted:
            return true
        case .denied:
            return false
        default:
            return await withCheckedContinuation { (cont: CheckedContinuation<Bool, Never>) in
                AVAudioApplication.requestRecordPermission { granted in
                    cont.resume(returning: granted)
                }
            }
        }
    }

    private static func kindLabel(_ type: AVAudioSession.Port) -> String {
        switch type {
        case .builtInMic: return "Integrado"
        case .bluetoothHFP: return "Bluetooth"
        case .headsetMic: return "Auriculares"
        case .usbAudio: return "USB"
        default: return "Otro"
        }
    }
}
