import AVFoundation
import CapriCore
import Foundation
import OSLog

// Voz y sonidos de Capri en iOS (paridad con Ears.kt, CapriVoice.kt y FishVoice.kt).
// Una voz a la vez: un `voice:say` nuevo corta el anterior, y `voice:stop` corta. Orden de la
// respuesta: la frase V8 si coincide, si no la voz en la nube (si hay clave y el modo la pide),
// si no la voz del sistema. Los eventos van por `voice:event` con los mismos campos de Android.
// Pendiente (fuera de este archivo): la voz neuronal local (CapriNeural.kt), el oído («Oye Capri»)
// y la linterna del sistema fuera de la cámara trasera.

private let voiceLog = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "voice")

enum VoiceHandlers {
    /// Métodos que registra este archivo. CoreHandlers/UnsupportedHandlers deben quitarlos.
    static let handled: Set<String> = [
        "voice:say", "voice:stop", "voice:warm", "voice:packs",
        "voice:sound", "voice:torch", "voice:off",
    ]

    /// Única fuente de verdad de los paquetes V8: la usan VoiceService (Ajustes) y VoiceSpeaker (voice:packs, voice:say).
    static let packRoot = BridgeStorage.directory.appendingPathComponent("capri-v8", isDirectory: true)

    /// El motor de voz de la app (uno solo, como Ears en Android).
    @MainActor
    static let speaker = VoiceSpeaker(
        root: packRoot,
        decoder: OggOpusDecoder()
    )
}

/// Registra los handlers de voz en el puente. Llamar una vez, al crear el puente.
func registerVoiceHandlers(_ bridge: CapriBridge) {
    Task { @MainActor in
        VoiceHandlers.speaker.attach(bridge)
    }

    bridge.register("voice:say") { args in
        let request = BridgeArgs.object(args)
        await MainActor.run { VoiceHandlers.speaker.say(request) }
        return NSNull()
    }

    bridge.register("voice:stop") { args in
        let id = BridgeArgs.string(args, "id")
        await MainActor.run { VoiceHandlers.speaker.stop(id: id) }
        return NSNull()
    }

    bridge.register("voice:warm") { _ in
        await MainActor.run { VoiceHandlers.speaker.warm() }
        return NSNull()
    }

    bridge.register("voice:packs") { _ in
        let catalog = await MainActor.run { VoiceHandlers.speaker.catalog() }
        return catalog
    }

    // Los sonidos de la página son Web Audio sintetizado (voice.js): no hay archivos que reproducir
    // y iOS no silencia el medio con el micro, así que no hace nada.
    bridge.register("voice:sound") { _ in NSNull() }

    // Sin el oído nativo, no hay micro que soltar.
    bridge.register("voice:off") { _ in NSNull() }

    // Consultas de la página sin equivalente en iOS: respuesta vacía en vez de un aviso «unsupported» en el log.
    bridge.register("sounds:list") { _ in [Any]() }
    bridge.register("pc:cpu") { _ in NSNull() }

    bridge.register("voice:torch") { args in
        let on = BridgeArgs.object(args)["on"] as? Bool
        let state: Bool? = await MainActor.run { VoiceHandlers.speaker.torch(on) }
        if let state {
            return state
        }
        return NSNull()
    }
}

/// Sesión de audio de la voz: se activa mientras Capri habla y baja el volumen de las demás apps
/// (como GAIN_TRANSIENT_MAY_DUCK en Android). Una interrupción del sistema (llamada, Siri) la avisa.
@MainActor
final class AudioSessionController {
    /// Se llama cuando el sistema interrumpe el audio: la voz se corta.
    var onInterrupted: (() -> Void)?
    private var active = false
    private var observer: NSObjectProtocol?

    init() {
        observer = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: nil,
            queue: .main
        ) { [weak self] note in
            guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
            Task { @MainActor in
                self?.onInterrupted?()
            }
        }
    }

    func begin() throws {
        let session = AVAudioSession.sharedInstance()
        if EarsSession.active {
            // Sus oídos tienen el micro abierto: su voz sale por la misma sesión, sin soltarlo.
            try session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetooth, .duckOthers])
            try session.setActive(true)
            MicInput.apply()
        } else {
            try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            try session.setActive(true)
        }
        active = true
    }

    func end() {
        guard active else { return }
        active = false
        if EarsSession.active {
            // Sus oídos siguen escuchando: vuelve a su sesión, no a .ambient (que soltaría el micro).
            EarsSession.restoreIfActive()
            return
        }
        let session = AVAudioSession.sharedInstance()
        if RecapAudio.held {
            // Tu recap sigue abierto: su música (un <audio> de la página) necesita .playback, no .ambient.
            try? session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            return
        }
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
    }
}

/// Qué sonó: la frase V8 (clip), la voz en la nube o la voz del sistema.
@MainActor
final class VoiceSpeaker: NSObject, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {
    private struct ClipMatch {
        let library: VoiceClipLibrary
        let clip: VoiceClip
    }

    private let root: URL
    private let decoder: AudioClipDecoder
    private let session = AudioSessionController()
    private let synth = AVSpeechSynthesizer()
    private weak var bridge: CapriBridge?

    private var libraries: [String: VoiceClipLibrary] = [:]
    private var librariesStamp = Date.distantPast
    private var libraryKey = ""

    // Lo que está sonando ahora.
    private var currentId = ""
    private var currentSource = ""
    private var currentKind = ""
    private var currentInfo: [String: Any] = [:]
    private var currentClip: VoiceClip?
    private var player: AVAudioPlayer?
    private var timer: Timer?
    private var tick = 0
    private var fishTask: Task<Void, Never>?
    private var synthKey: ObjectIdentifier?
    private var synthUtterance: AVSpeechUtterance?

    // Respuestas que llegan en trozos (part): se juntan hasta "last".
    private var partId = ""
    private var partText = ""
    private var sayCount = 0

    private var cloudRestUntil = Date.distantPast
    private var torchOn = false
    /// (1.18) Lo que va a decir (la respuesta o la frase), para el oído: no se oye a sí misma y mira si acaba en «?».
    private var spokenNow = ""

    init(root: URL, decoder: AudioClipDecoder) {
        self.root = root
        self.decoder = decoder
        super.init()
        synth.delegate = self
        session.onInterrupted = { [weak self] in
            self?.stopCurrent()
        }
    }

    func attach(_ bridge: CapriBridge) {
        self.bridge = bridge
    }

    /// Tras instalar o quitar un paquete desde Ajustes: relee ya y avisa a la página con voice:packs.
    func refreshPacks() {
        reloadLibraries(force: true)
    }

    // MARK: - Ajustes (config.json, con las mismas claves que Store.kt en Android)

    private var config: [String: Any] { BridgeStorage.readConfig() }

    private func cfgText(_ key: String) -> String? {
        guard let value = config[key] as? String, !value.isEmpty else { return nil }
        return value
    }

    private func cfgFlag(_ key: String, _ fallback: Bool) -> Bool {
        config[key] as? Bool ?? fallback
    }

    private func cfgNumber(_ key: String, _ fallback: Double) -> Double {
        (config[key] as? NSNumber)?.doubleValue ?? fallback
    }

    private func baseLanguage(_ lang: String) -> String {
        String(lang.prefix { $0 != "-" }).lowercased()
    }

    /// es → es-MX, en → en-US (como CapriVoice.voiceLang); nil para los demás.
    private func packLanguage(_ lang: String) -> String? {
        switch baseLanguage(lang) {
        case "es": return "es-MX"
        case "en": return "en-US"
        default: return nil
        }
    }

    // MARK: - Eventos

    private func event(_ id: String, _ state: String, _ extra: [String: Any] = [:]) {
        var payload = extra
        payload["id"] = id
        payload["state"] = state
        let detail = (extra["why"] ?? extra["error"]).map { " \($0)" } ?? ""
        DiagLog.append(level: state.contains("ERROR") || state.contains("UNAVAILABLE") ? "W" : "I", text: "voz \(state) \(id)\(detail)")
        bridge?.emit("voice:event", payload)
        // La cara de Cast (CastPage) también sigue la voz, como CastScreen.voice en Android.
        // (1.16.3) «id» también: Tu recap espera a que acabe su frase antes de decir tu nombre.
        NotificationCenter.default.post(name: CastPage.voiceEvent, object: nil, userInfo: ["state": state, "id": id])
        // (1.18) Conversación seguida e interrumpirla: el oído sabe cuándo ella empieza y acaba de hablar de verdad.
        if ["VOICE_STARTED", "VOICE_FINISHED", "VOICE_CANCELLED", "VOICE_ERROR"].contains(state) {
            EarsController.shared.herVoice(state: state, kind: currentKind, text: spokenNow)
        }
    }

    private func begin(_ id: String, source: String, kind: String, info: [String: Any]) {
        currentId = id
        currentSource = source
        currentKind = kind
        currentInfo = info
    }

    private func resetCurrent() {
        timer?.invalidate()
        timer = nil
        currentId = ""
        currentSource = ""
        currentKind = ""
        currentInfo = [:]
        currentClip = nil
        session.end()
    }

    // MARK: - voice:say

    /// Una respuesta de Capri, o una de sus frases (kind "event"). Como Ears.say y sayNow.
    func say(_ request: [String: Any]) {
        var text = request["text"] as? String ?? ""
        let lang = request["lang"] as? String ?? "es-MX"
        let part = request["part"] as? String ?? ""
        let kind = request["kind"] as? String ?? "answer"
        let clipId = request["clip"] as? String ?? ""
        var id = request["id"] as? String ?? ""
        if id.isEmpty {
            sayCount += 1
            id = "say-\(sayCount)"
        }

        if !part.isEmpty {
            if partId != id {
                partId = id
                partText = ""
            }
            partText += (partText.isEmpty ? "" : " ") + text
            guard part == "last" else { return }
            text = partText
            partId = ""
            partText = ""
        }

        event(id, "VOICE_REQUESTED", ["kind": kind])
        let spoken = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if let why = refusal(for: spoken, kind: kind) {
            event(id, "VOICE_UNAVAILABLE", ["why": why])
            return
        }

        stopCurrent()
        spokenNow = spoken

        if let match = clipFor(lang: lang, clipId: clipId, text: spoken) {
            playClip(id, kind: kind, match: match)
            return
        }
        if kind == "event" || (request["clipOnly"] as? Bool) == true {
            // Una frase suya sin su grabación: no se lee en otra voz (kind event, o clipOnly del recap).
            event(id, "VOICE_UNAVAILABLE", ["why": "noclip"])
            return
        }

        switch answerEngine(lang: lang) {
        case "fish":
            speakCloud(id, kind: kind, text: spoken, lang: lang)
        case "text":
            event(id, "VOICE_UNAVAILABLE", ["why": "text"])
        default:
            speakSystem(id, kind: kind, text: spoken, lang: lang)
        }
    }

    /// Por qué no se dice ahora (vacío, silencio, apagada, o una respuesta ocupando la voz).
    private func refusal(for text: String, kind: String) -> String? {
        if text.isEmpty { return "empty" }
        // outputVolume vale 0 hasta que la sesión de audio está activa: se activa antes de mirar.
        try? session.begin()
        if AVAudioSession.sharedInstance().outputVolume == 0 { return "muted" }
        if !cfgFlag("speak", true) { return "off" }
        if kind == "event", !currentId.isEmpty, currentKind != "event" { return "busy" }
        return nil
    }

    /// voice:stop: con id, solo si es la que suena; sin id, corta lo que sea.
    func stop(id: String) {
        if !id.isEmpty, id != currentId { return }
        stopCurrent()
    }

    func stopCurrent() {
        let id = currentId
        guard !id.isEmpty else { return }
        let info = currentInfo
        fishTask?.cancel()
        fishTask = nil
        if currentSource == "system" {
            synthKey = nil
            synthUtterance = nil
            synth.stopSpeaking(at: .immediate)
        }
        player?.stop()
        player = nil
        resetCurrent()
        event(id, "VOICE_CANCELLED", info)
    }

    func warm() {
        guard !cloudKey.isEmpty, cfgFlag("fishOn", true) else { return }
        CloudVoiceClient.warm()
    }

    // MARK: - Frases V8

    /// (1.17) La versión del paquete de frases instalado para un idioma de paquete («es-MX»), o nil si no hay.
    func installedVersion(lang: String) -> String? {
        reloadLibraries(force: true)
        return libraries[lang]?.version
    }

    /// (1.17) Una frase de su paquete por familia de evento («setup.s1» o «setup.s1.happy»), en voz alta. Calla si no hay paquete ni frase.
    func sayEvent(prefix: String, lang: String) {
        guard cfgFlag("voiceClips", true), let tag = packLanguage(lang) else { return }
        reloadLibraries()
        guard let clip = libraries[tag]?.clips.filter({ $0.eventId == prefix || $0.eventId.hasPrefix(prefix + ".") }).randomElement() else { return }
        say(["text": clip.text, "lang": tag, "id": "setup", "clip": clip.id, "kind": "event"])
    }

    /// Frase exacta por id, o por las mismas palabras (CapriVoice.clipFor).
    private func clipFor(lang: String, clipId: String, text: String) -> ClipMatch? {
        guard cfgFlag("voiceClips", true), let tag = packLanguage(lang) else { return nil }
        reloadLibraries()
        guard let library = libraries[tag] else { return nil }
        let wanted = VoiceSpeaker.plain(text)
        let clip: VoiceClip?
        if !clipId.isEmpty {
            clip = library.clips.first { $0.id == clipId && VoiceSpeaker.plain($0.text) == wanted }
        } else {
            clip = library.clips.first { VoiceSpeaker.plain($0.text) == wanted }
        }
        guard let found = clip else { return nil }
        return ClipMatch(library: library, clip: found)
    }

    /// voice:packs: frases por idioma, con el formato de CapriVoice.catalog.
    func catalog() -> [String: Any] {
        reloadLibraries()
        return catalogNow()
    }

    private func catalogNow() -> [String: Any] {
        guard cfgFlag("voiceClips", true) else { return [:] }
        var out: [String: Any] = [:]
        for (lang, library) in libraries {
            out[lang] = library.clips.map { clip -> [String: Any] in
                [
                    "id": clip.id,
                    "eventId": clip.eventId,
                    "emotion": clip.emotion,
                    "text": clip.text,
                    "ms": clip.durationMs,
                    "hint": clip.animationHint,
                ]
            }
        }
        return out
    }

    /// Relee los paquetes instalados (como mucho cada 5 s). Si cambian, avisa con voice:packs.
    private func reloadLibraries(force: Bool = false) {
        guard force || Date().timeIntervalSince(librariesStamp) >= 5 else { return }
        librariesStamp = Date()
        var map: [String: VoiceClipLibrary] = [:]
        for id in VoicePackManager(root: root).installedPacks() {
            let directory = root.appendingPathComponent(id, isDirectory: true)
            if let library = try? VoiceClipLibrary(directory: directory) {
                map[library.language] = library
            }
        }
        libraries = map
        let key = map.keys.sorted().map { "\($0)@\(map[$0]?.version ?? "")" }.joined(separator: ",")
        if key != libraryKey {
            libraryKey = key
            bridge?.emit("voice:packs", catalogNow())
        }
    }

    private func playClip(_ id: String, kind: String, match: ClipMatch) {
        let clip = match.clip
        let info: [String: Any] = clipInfo(clip, ms: 0)
        begin(id, source: "clip", kind: kind, info: info)
        event(id, "VOICE_PREPARING", info)
        do {
            let ogg = try match.library.assetURL(clip)
            let playable = try decoder.playableFile(for: ogg)
            try session.begin()
            let next = try AVAudioPlayer(contentsOf: playable)
            next.delegate = self
            next.enableRate = true
            next.volume = Float(clamp(cfgNumber("voiceClipVolume", 1), 0, 1))
            next.rate = Float(clamp(cfgNumber("voiceClipSpeed", 1), 0.75, 1.25))
            next.prepareToPlay()
            // Cada frase trae 150 ms de silencio al principio (como LEAD_SKIP_MS en Android).
            if next.duration > 0.75 {
                next.currentTime = 0.15
            }
            guard next.play() else {
                throw OggOpusError.decodeFailed("AVAudioPlayer no arrancó")
            }
            player = next
            currentClip = clip
            var started = info
            started["ms"] = Int(next.currentTime * 1000)
            currentInfo = started
            event(id, "VOICE_STARTED", started)
            startTimer()
        } catch {
            voiceLog.error("frase \(clip.id, privacy: .public): \(error.localizedDescription, privacy: .public)")
            player = nil
            var failed = info
            failed["error"] = error.localizedDescription
            event(id, "VOICE_ERROR", failed)
            resetCurrent()
        }
    }

    private func clipInfo(_ clip: VoiceClip, ms: Int) -> [String: Any] {
        [
            "source": "clip",
            "clip": clip.id,
            "ms": ms,
            "duration": clip.durationMs,
            "hint": clip.animationHint,
            "text": clip.text,
        ]
    }

    private func startTimer() {
        timer?.invalidate()
        tick = 0
        timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.progressTick()
            }
        }
    }

    private func progressTick() {
        guard let current = player, !currentId.isEmpty else {
            timer?.invalidate()
            timer = nil
            return
        }
        tick += 1
        // Cada medio segundo, como en Android.
        if tick % 5 == 0 {
            var info = currentInfo
            info["ms"] = Int(current.currentTime * 1000)
            event(currentId, "VOICE_PROGRESS", info)
        }
    }

    private func playerEnded(ok: Bool) {
        guard player != nil, !currentId.isEmpty else { return }
        let id = currentId
        var info = currentInfo
        if let clip = currentClip {
            info["ms"] = clip.durationMs
        }
        player = nil
        if ok {
            event(id, "VOICE_FINISHED", info)
        } else {
            info["error"] = "audio"
            event(id, "VOICE_ERROR", info)
        }
        resetCurrent()
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor [weak self] in
            self?.playerEnded(ok: flag)
        }
    }

    nonisolated func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        Task { @MainActor [weak self] in
            self?.playerEnded(ok: false)
        }
    }

    // MARK: - Motor de respuesta (CapriVoice.answerEngine, sin voz neuronal local)

    private func answerEngine(lang: String) -> String {
        let mode = cfgText("voiceMode") ?? "automatic"
        let picked = cfgText("voiceEngine") ?? "system"
        let cloudAllowed = cfgFlag("voiceCloud", true)
            && mode != "light"
            && !(mode == "custom" && (picked == "system" || picked == "text"))
        if cloudAllowed && cloudUsable(lang: lang) {
            return "fish"
        }
        switch mode {
        case "custom":
            return picked == "text" ? "text" : "system"
        // Sin su voz neuronal (no portada), el modo fidelidad se queda con escritura, como en Android sin ella.
        case "fidelity":
            return "text"
        default:
            return "system"
        }
    }

    // MARK: - Voz del sistema (AVSpeechSynthesizer)

    private func speakSystem(_ id: String, kind: String, text: String, lang: String) {
        begin(id, source: "system", kind: kind, info: ["source": "system"])
        event(id, "VOICE_PREPARING", ["source": "system"])
        do {
            try session.begin()
        } catch {
            event(id, "VOICE_ERROR", ["source": "system", "error": "audio"])
            resetCurrent()
            return
        }
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = systemVoice(lang: lang)
        utterance.pitchMultiplier = Float(clamp(cfgNumber("voicePitch", 1), 0.5, 2))
        let rate = Float(clamp(cfgNumber("voiceRate", 1), 0.5, 2)) * AVSpeechUtteranceDefaultSpeechRate
        utterance.rate = min(max(rate, AVSpeechUtteranceMinimumSpeechRate), AVSpeechUtteranceMaximumSpeechRate)
        synthUtterance = utterance
        synthKey = ObjectIdentifier(utterance)
        synth.speak(utterance)
    }

    /// La voz elegida en Ajustes si sigue en el teléfono; si no, la de ese idioma de mejor calidad.
    private func systemVoice(lang: String) -> AVSpeechSynthesisVoice? {
        let base = baseLanguage(lang)
        if let name = cfgText("phoneVoice_\(base)"), let picked = AVSpeechSynthesisVoice(identifier: name) {
            return picked
        }
        let tag = cfgText("voiceAccent_\(base)") ?? lang
        let best = AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.lowercased().hasPrefix(base) }
            .sorted { a, b in
                let aExact = a.language.caseInsensitiveCompare(tag) == .orderedSame
                let bExact = b.language.caseInsensitiveCompare(tag) == .orderedSame
                if aExact != bExact { return aExact }
                return a.quality.rawValue > b.quality.rawValue
            }
            .first
        return best ?? AVSpeechSynthesisVoice(language: tag)
    }

    private func systemState(_ key: ObjectIdentifier, _ state: String) {
        // Solo la locución actual: una cancelada tarde no cierra la siguiente.
        guard synthKey == key, currentSource == "system", !currentId.isEmpty else { return }
        event(currentId, state, ["source": "system"])
        if state != "VOICE_STARTED" {
            synthKey = nil
            synthUtterance = nil
            resetCurrent()
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        let key = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in
            self?.systemState(key, "VOICE_STARTED")
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        let key = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in
            self?.systemState(key, "VOICE_FINISHED")
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        let key = ObjectIdentifier(utterance)
        Task { @MainActor [weak self] in
            self?.systemState(key, "VOICE_CANCELLED")
        }
    }

    // MARK: - Voz en la nube (Fish Audio o ElevenLabs, con la clave del usuario)

    private var cloudProvider: String { cfgText("fishProvider") ?? "fish" }

    /// La clave sellada (keys:seal) guardada en config.json; vacía si no hay o no se puede abrir.
    private var cloudKey: String { BridgeStorage.open(cfgText("fishKey") ?? "") }

    private func cloudVoice(lang: String) -> String {
        let eleven = cloudProvider == "eleven"
        if let custom = cfgText(eleven ? "elevenVoice" : "fishVoice") { return custom }
        if eleven { return "" }
        return CloudVoiceClient.capriVoices[baseLanguage(lang)]
            ?? CloudVoiceClient.capriVoices["en"]
            ?? CloudVoiceClient.capriVoices["es"]
            ?? ""
    }

    private func cloudUsable(lang: String) -> Bool {
        !cloudKey.isEmpty
            && cfgFlag("fishOn", true)
            && !cloudVoice(lang: lang).isEmpty
            && Date() >= cloudRestUntil
    }

    private func speakCloud(_ id: String, kind: String, text: String, lang: String) {
        let eleven = cloudProvider == "eleven"
        let key = cloudKey
        let voice = cloudVoice(lang: lang)
        let model = cfgText("fishModel") ?? "s2.1-pro-free"
        let speed = clamp(cfgNumber("voiceRate", 1), 0.5, 2)
        begin(id, source: "fish", kind: kind, info: ["source": "fish"])
        event(id, "VOICE_PREPARING", ["source": "fish", "pct": 0])
        fishTask = Task { [weak self] in
            do {
                let pcm = try await CloudVoiceClient.synthesize(
                    eleven: eleven, key: key, voice: voice, model: model,
                    text: text, lang: lang, speed: speed
                )
                self?.cloudReady(id, pcm: pcm)
            } catch {
                guard !Task.isCancelled else { return }
                let why = (error as? CloudVoiceError)?.why ?? "fish:net"
                self?.cloudFailed(id, why: why, kind: kind, text: text, lang: lang)
            }
        }
    }

    private func cloudReady(_ id: String, pcm: Data) {
        guard currentId == id, currentSource == "fish" else { return }
        fishTask = nil
        do {
            let wav = WaveFile.wrapPCM16(pcm, channels: 1, sampleRate: 24_000)
            try session.begin()
            let next = try AVAudioPlayer(data: wav)
            next.delegate = self
            next.volume = Float(clamp(cfgNumber("voiceClipVolume", 1), 0, 1))
            next.prepareToPlay()
            guard next.play() else {
                throw OggOpusError.decodeFailed("sin reproducción")
            }
            player = next
            event(id, "VOICE_READY", ["source": "fish"])
            event(id, "VOICE_STARTED", ["source": "fish", "ms": 0])
            startTimer()
        } catch {
            voiceLog.error("voz en la nube: \(error.localizedDescription, privacy: .public)")
            player = nil
            event(id, "VOICE_ERROR", ["source": "fish", "error": error.localizedDescription])
            resetCurrent()
        }
    }

    /// Un fallo de la nube: su motivo a la página y la voz del sistema dice la respuesta.
    private func cloudFailed(_ id: String, why: String, kind: String, text: String, lang: String) {
        guard currentId == id, currentSource == "fish" else { return }
        event(id, "VOICE_UNAVAILABLE", ["why": why, "source": "fish"])
        // Clave o saldo: diez minutos sin nube; red: quince segundos (como FishVoice.rest en Android).
        let rest: TimeInterval = (why == "fish:key" || why == "fish:credit") ? 600 : 15
        cloudRestUntil = Date().addingTimeInterval(rest)
        resetCurrent()
        event(id, "VOICE_REQUESTED", ["kind": kind, "fallback": "system"])
        speakSystem(id, kind: kind, text: text, lang: lang)
    }

    // MARK: - Linterna

    /// Encendida, apagada o al revés (nil): la linterna de la cámara trasera. Nil si no hay.
    func torch(_ on: Bool?) -> Bool? {
        guard let device = AVCaptureDevice.default(for: .video), device.hasTorch else { return nil }
        let want = on ?? !torchOn
        let mode: AVCaptureDevice.TorchMode = want ? .on : .off
        guard device.isTorchModeSupported(mode) else { return nil }
        do {
            try device.lockForConfiguration()
            device.torchMode = mode
            device.unlockForConfiguration()
            torchOn = want
            return want
        } catch {
            voiceLog.error("linterna: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }

    // MARK: - Utilidades

    /// Solo palabras, sin acentos ni signos (CapriVoice.plain).
    static func plain(_ text: String) -> String {
        let folded = text.lowercased().folding(options: .diacriticInsensitive, locale: nil)
        var out = ""
        var lastWasSpace = false
        for character in folded {
            if character.isLetter || character.isNumber {
                out.append(character)
                lastWasSpace = false
            } else if !lastWasSpace {
                out.append(" ")
                lastWasSpace = true
            }
        }
        return out.trimmingCharacters(in: .whitespaces)
    }
}

private func clamp(_ value: Double, _ low: Double, _ high: Double) -> Double {
    min(max(value, low), high)
}

/// Fallo de la voz en la nube, con el motivo que entiende la página (los mismos "fish:*" de Android).
enum CloudVoiceError: Error {
    case key
    case credit
    case busy
    case down
    case net
    case audio
    case http(Int)

    var why: String {
        switch self {
        case .key: return "fish:key"
        case .credit: return "fish:credit"
        case .busy: return "fish:busy"
        case .down: return "fish:down"
        case .net: return "fish:net"
        case .audio: return "fish:audio"
        case .http(let code): return "fish:HTTP \(code)"
        }
    }
}

/// Llamadas a Fish Audio y ElevenLabs (FishVoice.kt). Devuelve PCM16 mono a 24 kHz.
enum CloudVoiceClient {
    /// La voz de Capri en Fish Audio, por idioma (las mismas ids que FishVoice.kt).
    static let capriVoices: [String: String] = [
        "es": "0a56e85c27c6490caf07bf61d2a229f0",
        "en": "92028b1fbc0348d09ad2d1f4132638b5",
        "pt": "ef34c7a806b943a8bca49860c4549b4e",
        "ja": "55a74aa0ae2e4f248633a34351c0b192",
    ]

    private static let fishEndpoint = "https://api.fish.audio/v1/tts"
    private static let elevenBase = "https://api.elevenlabs.io/v1"
    private static let elevenModel = "eleven_flash_v2_5"

    static func synthesize(
        eleven: Bool,
        key: String,
        voice: String,
        model: String,
        text: String,
        lang: String,
        speed: Double
    ) async throws -> Data {
        var request: URLRequest
        let body: [String: Any]
        if eleven {
            let encoded = voice.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? voice
            guard var components = URLComponents(string: "\(elevenBase)/text-to-speech/\(encoded)/stream") else {
                throw CloudVoiceError.net
            }
            components.queryItems = [URLQueryItem(name: "output_format", value: "pcm_24000")]
            guard let url = components.url else { throw CloudVoiceError.net }
            request = URLRequest(url: url)
            request.setValue(key, forHTTPHeaderField: "xi-api-key")
            body = [
                "text": text,
                "model_id": elevenModel,
                "voice_settings": ["speed": min(max(speed, 0.7), 1.2)],
            ]
        } else {
            guard let url = URL(string: fishEndpoint) else { throw CloudVoiceError.net }
            request = URLRequest(url: url)
            request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
            request.setValue(model, forHTTPHeaderField: "model")
            body = [
                "text": text,
                "reference_id": voice,
                "format": "pcm",
                "sample_rate": 24_000,
                "latency": "balanced",
                "normalize": true,
                "language": lang.hasPrefix("es") ? "es-MX" : lang,
                "prosody": ["speed": speed],
            ]
        }
        request.httpMethod = "POST"
        request.timeoutInterval = 20
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Capri-iOS", forHTTPHeaderField: "User-Agent")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let result: (Data, URLResponse)
        do {
            result = try await URLSession.shared.data(for: request)
        } catch {
            throw CloudVoiceError.net
        }
        let (data, response) = result
        guard let http = response as? HTTPURLResponse else { throw CloudVoiceError.net }
        switch http.statusCode {
        case 200:
            guard data.count >= 2 else { throw CloudVoiceError.audio }
            // PCM16: un número par de bytes.
            return data.count % 2 == 0 ? data : data.dropLast()
        case 401, 403:
            throw CloudVoiceError.key
        case 402:
            throw CloudVoiceError.credit
        case 429:
            throw CloudVoiceError.busy
        case 500...599:
            throw CloudVoiceError.down
        default:
            throw CloudVoiceError.http(http.statusCode)
        }
    }

    /// Abre la conexión de antemano (voice:warm): la primera frase no paga el apretón de manos.
    static func warm() {
        guard let url = URL(string: "https://api.fish.audio/") else { return }
        Task.detached(priority: .utility) {
            var request = URLRequest(url: url)
            request.httpMethod = "HEAD"
            request.timeoutInterval = 5
            _ = try? await URLSession.shared.data(for: request)
        }
    }
}
