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

    // MARK: - Sus frases, siempre al día (como CapriVoice.keepFresh)

    private static func removedKey(_ lang: String) -> String { "capri.voiceRemoved.\(lang)" }

    /// El usuario quitó el paquete de este idioma a mano (no se vuelve a bajar solo).
    static func markRemoved(_ lang: String, _ removed: Bool) {
        UserDefaults.standard.set(removed, forKey: removedKey(lang))
    }

    private static let freshLock = NSLock()
    private static var freshAsked = Set<String>()

    /// (1.17) Su paquete de frases del idioma de la app (unos 7 MB) se baja solo, en segundo plano, si nunca se instaló o es de
    /// una grabación anterior: solo con una red que no cuesta, una vez por ejecución y nunca si lo quitaste tú. Los modelos
    /// grandes del oído NO se tocan aquí: esos se bajan al activar.
    @MainActor
    static func keepFresh() {
        guard let lang = VoiceService.voiceLanguage(for: Ui17Text.lang()),
              let pack = VoiceCatalog.packs.first(where: { $0.lang == lang }) else { return }
        if UserDefaults.standard.bool(forKey: removedKey(lang)) { return }
        let have = VoiceHandlers.speaker.installedVersion(lang: lang)
        if have == pack.version { return }
        freshLock.lock()
        let fresh = freshAsked.insert(pack.id).inserted
        freshLock.unlock()
        guard fresh else { return }
        Task.detached(priority: .utility) {
            if await isExpensive() { return }
            DiagLog.append(level: "I", text: "voz: sus frases \(lang) \(have ?? "no están") en el teléfono, bajando \(pack.version) en segundo plano")
            do {
                guard let url = URL(string: VoiceCatalog.channel + "/" + pack.file) else { return }
                let (temp, response) = try await URLSession.shared.download(from: url)
                if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                    DiagLog.append(level: "W", text: "voz: la descarga de \(pack.version) falló (HTTP \(http.statusCode))")
                    return
                }
                let root = VoiceHandlers.packRoot
                let expected = pack.sha
                _ = try await Task.detached(priority: .utility) {
                    try VoicePackManager(root: root).install(archive: temp, expectedSha256: expected)
                }.value
                DiagLog.append(level: "I", text: "voz: sus frases \(pack.version) instaladas")
                await MainActor.run { VoiceHandlers.speaker.refreshPacks() }
            } catch {
                DiagLog.append(level: "W", text: "voz: no se pudieron instalar sus frases \(pack.version): \(error.localizedDescription)")
            }
        }
    }
}
