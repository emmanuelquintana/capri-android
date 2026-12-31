import AVFoundation
import CapriCore
import Foundation

/// Convierte un clip Ogg Opus en un archivo que AVAudioPlayer pueda reproducir.
protocol AudioClipDecoder {
    func playableFile(for oggURL: URL) throws -> URL
}

/// Decodificador por defecto. No inventa audio: falla con un mensaje claro
/// hasta que se enlace un decodificador Ogg Opus real (libopus vía SPM, evaluado en CI).
struct UnsupportedOpusDecoder: AudioClipDecoder {
    func playableFile(for oggURL: URL) throws -> URL {
        throw VoiceError.opusDecoderMissing
    }
}

enum VoiceError: LocalizedError {
    case opusDecoderMissing
    case badURL
    case downloadFailed(Int)

    var errorDescription: String? {
        switch self {
        case .opusDecoderMissing: return "Falta el decodificador Ogg Opus"
        case .badURL: return "La dirección del paquete de voz no es válida"
        case .downloadFailed(let code): return "La descarga del paquete de voz falló (HTTP \(code))"
        }
    }
}

/// Paquetes de voz: descarga, verificación e instalación con CapriCore, y reproducción de clips.
@MainActor
final class VoiceService: ObservableObject {
    /// Bibliotecas instaladas, por id de paquete.
    @Published private(set) var libraries: [String: VoiceClipLibrary] = [:]
    @Published private(set) var installing: Set<String> = []
    @Published private(set) var lastError: String?

    private let root: URL
    private let manager: VoicePackManager
    private let decoder: AudioClipDecoder
    private let session: URLSession
    private var picker = VoicePicker(cooldowns: VoiceService.cooldowns, now: { Date() })
    private var player: AVAudioPlayer?
    private var interruptionToken: NSObjectProtocol?

    /// Enfriamiento por evento (segundos) para que Capri no hable sin parar.
    private static let cooldowns: [String: TimeInterval] = [
        "pet": 6,
        "drag": 6,
        "greeting": 30,
    ]

    init(root: URL, decoder: AudioClipDecoder = OggOpusDecoder(), session: URLSession = .shared) {
        self.root = root
        self.manager = VoicePackManager(root: root)
        self.decoder = decoder
        self.session = session
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        observeInterruptions()
        reloadInstalled()
    }

    /// Idioma de la app -> idioma de los paquetes de voz (solo es-MX y en-US).
    static func voiceLanguage(for language: String) -> String? {
        switch language {
        case "es": return "es-MX"
        case "en": return "en-US"
        default: return nil
        }
    }

    func isInstalled(_ id: String) -> Bool {
        libraries[id] != nil
    }

    func library(for voiceLanguage: String) -> VoiceClipLibrary? {
        libraries.values.first(where: { $0.language == voiceLanguage })
    }

    /// Descarga un paquete desde el canal de CapriVoice, verifica SHA-256 e instala.
    func download(_ pack: VoicePack) async {
        guard !installing.contains(pack.id) else { return }
        installing.insert(pack.id)
        lastError = nil
        defer { installing.remove(pack.id) }
        do {
            guard let url = URL(string: VoiceCatalog.channel + "/" + pack.file) else {
                throw VoiceError.badURL
            }
            let (tempURL, response) = try await session.download(from: url)
            if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                throw VoiceError.downloadFailed(http.statusCode)
            }
            let manager = self.manager
            let expected = pack.sha
            let library = try await Task.detached(priority: .utility) {
                try manager.install(archive: tempURL, expectedSha256: expected)
            }.value
            libraries[library.id] = library
            SetupVoice.markRemoved(pack.lang, false)
            VoiceHandlers.speaker.refreshPacks()
        } catch {
            lastError = error.localizedDescription
        }
    }

    func uninstall(_ id: String) {
        do {
            try manager.uninstall(id: id)
            if let lang = VoiceCatalog.packs.first(where: { $0.id == id })?.lang { SetupVoice.markRemoved(lang, true) } // (1.17) no se baja sola otra vez
            libraries[id] = nil
            VoiceHandlers.speaker.refreshPacks()
        } catch {
            lastError = error.localizedDescription
        }
    }

    /// Reproduce un clip del evento. Sin paquete instalado no hace nada; sin decodificador muestra el error.
    func speak(_ event: CapriEvent, language: String) {
        guard let code = VoiceService.voiceLanguage(for: language),
              let library = library(for: code) else { return }
        let eventId = event.rawValue
        let candidates = library.variants(eventId: eventId)
        guard let clip = picker.pick(from: candidates, eventId: eventId) else { return }
        do {
            let ogg = try library.assetURL(clip)
            let playable = try decoder.playableFile(for: ogg)
            let next = try AVAudioPlayer(contentsOf: playable)
            next.prepareToPlay()
            next.play()
            player = next
            lastError = nil
        } catch {
            lastError = error.localizedDescription
        }
    }

    private func reloadInstalled() {
        var loaded: [String: VoiceClipLibrary] = [:]
        for id in manager.installedPacks() {
            let directory = root.appendingPathComponent(id, isDirectory: true)
            if let library = try? VoiceClipLibrary(directory: directory) {
                loaded[id] = library
            }
        }
        libraries = loaded
    }

    /// Pausa al empezar una interrupción (llamada, Siri) y reanuda si el sistema lo permite.
    private func observeInterruptions() {
        interruptionToken = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            guard let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  let type = AVAudioSession.InterruptionType(rawValue: raw) else { return }
            let shouldResume = (notification.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt)
                .map { AVAudioSession.InterruptionOptions(rawValue: $0).contains(.shouldResume) } ?? false
            Task { @MainActor in
                guard let self else { return }
                if type == .began {
                    self.player?.pause()
                } else if shouldResume {
                    self.player?.play()
                }
            }
        }
    }
}
