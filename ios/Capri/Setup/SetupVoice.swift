import CapriCore
import Foundation
import Network
import UIKit

/// Lo que ayuda a la voz fácil (1.17): la frase de Capri para cada paso y saber si la red cuesta (datos del celular).
enum SetupVoice {
    /// El perfil de este teléfono (la memoria y los núcleos).
    static var profile: RecommendedSettings.Profile {
        RecommendedSettings.compute(ramBytes: ProcessInfo.processInfo.physicalMemory, cores: ProcessInfo.processInfo.activeProcessorCount)
    }

    /// «1.17» de la versión de la app.
    static var version: String {
        RecommendedSettings.majorMinor(of: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
    }

    /// Los renglones del aviso: solo lo que difiere de lo que le va a este teléfono.
    @MainActor
    static func rows() -> [RecommendedSettings.Row] {
        RecommendedSettings.rows(profile: profile, savedPerf: AppConfig.shared.string("perfMode"),
                                 earsOn: EarsController.shared.enabled, earsAllowed: EarsController.shared.recommendable)
    }

    /// Aplica un renglón: el rendimiento y las animaciones juntos (como en Ajustes), o enciende el oído (baja todo).
    @MainActor
    static func apply(_ key: RecommendedSettings.Key) {
        switch key {
        case .perf:
            AppConfig.shared.set("perfMode", profile.perfMode)
            AppConfig.shared.set("motion", profile.motion)
        case .ears:
            EarsController.shared.activate()
        }
    }

    private static let seenKey = "capri.recommendedSeen"

    static func due() -> Bool {
        RecommendedSettings.due(seen: UserDefaults.standard.string(forKey: seenKey), current: version)
    }

    static func markSeen() {
        UserDefaults.standard.set(version, forKey: seenKey)
    }

    /// Una de las frases «setup.sN» de su paquete de voz (es o en), en voz alta. Calla si el paquete o la frase no están:
    /// el texto siempre está en pantalla. Un prefijo vacío solo detiene lo que suena.
    @MainActor
    static func say(_ prefix: String) {
        if prefix.isEmpty { VoiceHandlers.speaker.stopCurrent(); return }
        VoiceHandlers.speaker.sayEvent(prefix: prefix, lang: Ui17Text.lang())
    }

    /// ¿La red de ahora cuesta (datos del celular o punto de acceso)? Si no se sabe en un par de segundos, no.
    static func isExpensive() async -> Bool {
        await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            let monitor = NWPathMonitor()
            let lock = NSLock()
            var done = false
            func finish(_ value: Bool) {
                lock.lock(); defer { lock.unlock() }
                guard !done else { return }
                done = true
                monitor.cancel()
                c.resume(returning: value)
            }
            monitor.pathUpdateHandler = { finish($0.isExpensive) }
            monitor.start(queue: DispatchQueue(label: "capri.setup.path"))
            DispatchQueue.global().asyncAfter(deadline: .now() + 2) { finish(false) }
        }
    }
}
