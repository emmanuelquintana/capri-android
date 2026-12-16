import AVFoundation
import CapriCore
import Foundation
import OSLog

// Tu recap (recap.html) en iPhone: el puente `window.CapriPage` que la página espera, igual que PageActivity.Bridge
// en Android. Lo que la página lee al instante (info, recapSnapshot, recapSay, recapName, recapShare…) se responde
// desde la capa de la página (PageSession: text, lookup, reply); lo que hace algo (hablar, compartir, guardar, abrir,
// copiar) va a Swift. Los nombres de los métodos son los de Android (recapSnapshot, recapSay, recapName, recapHush,
// recapShare, recapCopy, recapSave, recapOpen) y la página no sabe en qué plataforma corre.

private let recapLog = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "recap")

enum RecapPage {
    /// Prepara la página: sus cifras y su nombre al abrirla, las frases grabadas y los métodos que hacen algo.
    static func setUp(_ session: PageSession) {
        let cfg = BridgeStorage.readConfig()
        let lang = BridgeLanguage.forHer(saved: cfg["lang"] as? String ?? "auto")
        let name = (cfg["userName"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let speakOn = cfg["speak"] as? Bool ?? true
        let clipsOn = cfg["voiceClips"] as? Bool ?? true

        // Abrir el recap cuenta como verlo (la campanita deja de mostrarlo).
        RecapStore.markSeen()
        // (1.16.2) La sesión de audio del recap es .playback antes de nada: su música (un <audio> de la página) y
        // sus frases suenan aunque el interruptor de silencio esté activado, como en Android.
        RecapAudio.hold()
        session.text("info", PageInfo.json())
        var snapshot = RecapStore.snapshot()
        snapshot["name"] = name
        snapshot["callName"] = name
        // (1.16.1) «muted»: con el volumen multimedia en 0 no se oye nada; la página lo dice en la diapositiva.
        snapshot["muted"] = outputMuted()
        snapshot["speak"] = speakOn
        session.text("recapSnapshot", JSONText.make(snapshot))

        // Sus frases grabadas del recap (recap.*). Sin voz o sin clips, la página muestra su propio texto y no se dice nada.
        let phrases = speakOn && clipsOn ? RecapVoicePhrases.load() : [:]
        if speakOn && clipsOn {
            ensureRecapPack(shortLanguage(lang), phrases: phrases)
        }

        // Tu nombre, tras su frase del intro: espera a que la frase acabe (RecapNameVoice). Vive con la página.
        let voiceName = RecapNameVoice()
        session.lifetime.append(voiceName)

        // Su frase de cada diapositiva: el texto de su grabación (sin paquete, la página muestra el suyo).
        session.lookup("recapSay", RecapVoicePhrases.table(phrases)) { args in
            let event = PageArgs.string(args, 0)
            let phraseLang = PageArgs.string(args, 1)
            let short = shortLanguage(phraseLang)
            var list = phrases[short] ?? []
            if RecapVoicePhrases.find(event, in: list) == nil {
                // (como Android) el paquete pudo llegar en esta misma sesión de la página: se relee una vez.
                list = RecapVoicePhrases.load()[short] ?? []
            }
            guard let phrase = RecapVoicePhrases.find(event, in: list) else {
                DiagLog.append(level: "I", text: "recap: frase \(event) (\(short)) no está en su paquete")
                if list.isEmpty {
                    DiagLog.append(level: "I", text: "recap: sin frases recap.* en \(short): se pide el paquete")
                    ensureRecapPack(short, phrases: [:])
                }
                return NSNull()
            }
            await MainActor.run {
                // Como Ears.say(kind = answer, clipOnly): suena aunque el timbre esté en silencio, y solo su grabación;
                // nunca otra voz en su lugar.
                RecapAudio.activate()
                VoiceHandlers.speaker.say([
                    "text": phrase.text,
                    "lang": phraseLang,
                    "kind": "answer",
                    "id": voiceName.beginPhrase(),
                    "clip": phrase.id,
                    "clipOnly": true,
                ])
            }
            return NSNull()
        }

        // Tu nombre, dicho tras su frase del intro: con Fish si hay clave (la voz de sus respuestas, como el resto de
        // voz.say), si no con la voz del sistema en el idioma de la app. Lo pide la página solo si tiene nombre.
        session.reply("recapName", speakOn) { args in
            let spoken = String(PageArgs.string(args, 0).trimmingCharacters(in: .whitespacesAndNewlines).prefix(40))
            let nameLang = PageArgs.string(args, 1)
            guard !spoken.isEmpty else { return NSNull() }
            await MainActor.run { voiceName.sayAfterPhrase(spoken, lang: nameLang) }
            return NSNull()
        }

        // «¿Cómo te llamo?» (RecapText): tu nombre se guarda como el de Ajustes (AppConfig «userName»). La página
        // ya tiene el nombre (lo limpia igual: sin espacios y hasta 24 letras), así que la respuesta es solo un sí.
        session.reply("recapSetName", true) { args in
            let clean = String(PageArgs.string(args, 0).trimmingCharacters(in: .whitespacesAndNewlines).prefix(24))
            guard !clean.isEmpty else { return NSNull() }
            await MainActor.run { AppConfig.shared.set("userName", clean) }
            return NSNull()
        }

        // Su voz se calla al cerrar el recap o al apagarla (como recapHush en Android). El nombre pendiente se va con ella.
        session.forward("recapHush") { _ in
            await MainActor.run {
                voiceName.cancel()
                VoiceHandlers.speaker.stop(id: "")
            }
            return NSNull()
        }

        // Al cerrar (done), la sesión de audio deja de ser la del recap: vuelve a la de siempre.
        session.forward("done") { [weak session] _ in
            await MainActor.run {
                voiceName.cancel()
                RecapAudio.release()
                session?.onClose?()
            }
            return NSNull()
        }

        // Compartir: la imagen (PNG en base64) con la hoja del sistema, y el texto al portapapeles.
        session.reply("recapShare", true) { args in
            let target = PageArgs.string(args, 0)
            let png = PageArgs.string(args, 1)
            let text = PageArgs.string(args, 2)
            recapLog.info("compartir recap: \(target, privacy: .public)")
            await MainActor.run { RecapShare.share(pngBase64: png, text: text) }
            return NSNull()
        }

        session.reply("recapCopy", true) { args in
            let text = PageArgs.string(args, 0)
            await MainActor.run { RecapShare.copy(text) }
            return NSNull()
        }

        // «Guardar imagen» en Fotos (solo añadir: NSPhotoLibraryAddUsageDescription).
        session.reply("recapSave", true) { args in
            RecapShare.saveToPhotos(pngBase64: PageArgs.string(args, 0))
            return NSNull()
        }

        // Los enlaces de Emma (y Discord), y nada más (RecapShare.url).
        session.reply("recapOpen", true) { args in
            let which = PageArgs.string(args, 0)
            guard let url = RecapLinks.url(for: which) else {
                recapLog.notice("enlace de recap no permitido")
                return NSNull()
            }
            await MainActor.run { RecapShare.open(url) }
            return NSNull()
        }
    }

    /// La capa web de la app: «recap:bump» (touch.js, listen.js, host.js) suma un contador de uso.
    static func registerBridge(_ bridge: CapriBridge) {
        bridge.register("recap:bump") { args in
            RecapStore.count(BridgeArgs.string(args, "k"))
            return NSNull()
        }
    }

    /// «es-MX» o «es» → «es» (el idioma corto de la página y de las frases).
    static func shortLanguage(_ lang: String) -> String {
        String(lang.prefix { $0 != "-" }).lowercased()
    }

    /// Si el volumen multimedia está en 0. iOS no da ese valor hasta que la sesión de audio está activa: RecapAudio.hold
    /// la activa antes (.playback, no .ambient: con .ambient el interruptor de silencio callaba la música del recap).
    private static func outputMuted() -> Bool {
        AVAudioSession.sharedInstance().outputVolume == 0
    }

    private static let askLock = NSLock()
    /// Los paquetes ya pedidos en esta ejecución: una sola descarga por paquete.
    private static var asked = Set<String>()

    /// (1.16.1, como CapriVoice.ensureRecap) Si el paquete de este idioma no trae sus frases recap.* y no es el fijado
    /// (VoiceCatalog, 9.5.0), se descarga una vez, en segundo plano. Con el fijado ya instalado solo deja una línea en Diag.
    private static func ensureRecapPack(_ short: String, phrases: [String: [RecapPhrase]]) {
        guard (phrases[short] ?? []).isEmpty,
              let pack = VoiceCatalog.packs.first(where: { shortLanguage($0.lang) == short }) else { return }
        if installedLibrary(language: pack.lang)?.version == pack.version {
            DiagLog.append(level: "W", text: "recap: el paquete \(pack.version) de \(short) no trae frases recap.*")
            return
        }
        askLock.lock()
        let fresh = asked.insert(pack.id).inserted
        askLock.unlock()
        guard fresh else { return }
        DiagLog.append(level: "I", text: "recap: pido el paquete \(pack.version) de \(short) para sus frases")
        Task.detached(priority: .utility) {
            await RecapPage.fetchPack(pack)
        }
    }

    /// Descarga el paquete del canal de voz, comprueba su SHA-256 e instala (como VoiceService.download).
    private static func fetchPack(_ pack: VoicePack) async {
        do {
            guard let url = URL(string: VoiceCatalog.channel + "/" + pack.file) else { return }
            let (tempURL, response) = try await URLSession.shared.download(from: url)
            if let http = response as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
                DiagLog.append(level: "W", text: "recap: la descarga del paquete \(pack.version) falló (HTTP \(http.statusCode))")
                return
            }
            let root = VoiceHandlers.packRoot
            let expected = pack.sha
            _ = try await Task.detached(priority: .utility) {
                try VoicePackManager(root: root).install(archive: tempURL, expectedSha256: expected)
            }.value
            DiagLog.append(level: "I", text: "recap: paquete \(pack.version) instalado")
            await MainActor.run { VoiceHandlers.speaker.refreshPacks() }
        } catch {
            DiagLog.append(level: "W", text: "recap: no se pudo instalar el paquete \(pack.version): \(error.localizedDescription)")
        }
    }

    /// La biblioteca instalada de un idioma («es-MX»), o nil.
    private static func installedLibrary(language: String) -> VoiceClipLibrary? {
        let root = VoiceHandlers.packRoot
        for id in VoicePackManager(root: root).installedPacks() {
            let directory = root.appendingPathComponent(id, isDirectory: true)
            if let library = try? VoiceClipLibrary(directory: directory), library.language == language {
                return library
            }
        }
        return nil
    }
}

/// La sesión de audio de Tu recap. Con el recap abierto la sesión queda en .playback (no .ambient): así suenan
/// su música y sus frases con el interruptor de silencio activado, como en Android (su medio no sigue al timbre).
/// AudioSessionController.end() no la devuelve a .ambient mientras `held` sea verdadero.
enum RecapAudio {
    private static let lock = NSLock()
    private static var heldFlag = false

    /// Verdadero mientras la página del recap está abierta (hasta `release`, al cerrar con done).
    static var held: Bool {
        lock.lock()
        defer { lock.unlock() }
        return heldFlag
    }

    /// Al abrir el recap: marca la sesión como del recap y la activa.
    static func hold() {
        lock.lock()
        heldFlag = true
        lock.unlock()
        activate()
    }

    /// Al cerrar el recap (done): la siguiente vez que la voz termine, la sesión vuelve a la normal.
    static func release() {
        lock.lock()
        heldFlag = false
        lock.unlock()
    }

    /// .playback (modo .default, .mixWithOthers: no corta la música de otras apps). Antes de cada frase y cada nombre.
    static func activate() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            DiagLog.append(level: "W", text: "recap: la sesión de audio no se activó: \(error.localizedDescription)")
        }
    }
}

/// Una frase grabada del recap: su id de clip (para reproducir ESA grabación), su evento y sus palabras.
struct RecapPhrase {
    let id: String
    let eventId: String
    let text: String
}

/// Las frases grabadas del recap (eventId «recap.*») de los paquetes de voz instalados, por idioma corto («es», «en»),
/// en el orden del paquete: como CapriVoice.catalog en Android.
enum RecapVoicePhrases {
    /// Los eventos que pide la página (recap-core.js): cada diapositiva con su frase.
    static let pageEvents: [String] = [
        "recap.intro_1", "recap.days", "recap.chat", "recap.voice", "recap.play", "recap.focus",
        "recap.streak", "recap.share", "recap.growth",
    ] + ["chat", "voice", "games", "focus", "music", "pets", "new"].map { "recap.persona_\($0)" }

    static func load() -> [String: [RecapPhrase]] {
        var out: [String: [RecapPhrase]] = [:]
        let root = VoiceHandlers.packRoot
        for id in VoicePackManager(root: root).installedPacks() {
            guard let library = try? VoiceClipLibrary(directory: root.appendingPathComponent(id, isDirectory: true)) else {
                continue
            }
            let short: String
            switch library.language {
            case "es-MX": short = "es"
            case "en-US": short = "en"
            default: continue
            }
            for clip in library.clips where clip.eventId.hasPrefix("recap.") && !clip.text.isEmpty {
                out[short, default: []].append(RecapPhrase(id: clip.id, eventId: clip.eventId, text: clip.text))
            }
        }
        return out
    }

    /// La primera frase de un evento: el mismo (o «evento.algo», como Android) en esa lista.
    static func find(_ event: String, in list: [RecapPhrase]) -> RecapPhrase? {
        list.first { $0.eventId == event || $0.eventId.hasPrefix(event + ".") }
    }

    /// La tabla de la página: [evento][idioma] = las palabras de esa frase (lo que la página muestra).
    static func table(_ phrases: [String: [RecapPhrase]]) -> [String: [String: String]] {
        var out: [String: [String: String]] = [:]
        for event in pageEvents {
            for (short, list) in phrases {
                if let phrase = find(event, in: list) {
                    out[event, default: [:]][short] = phrase.text
                }
            }
        }
        return out
    }
}

/// Tu nombre en el intro del recap (1.16.3, como RecapName.kt y recapNameSoon de Android): se dice justo después de
/// su frase, nunca encima. Si la frase suena, el nombre espera a que acabe (15 s como mucho). Si la página pide el
/// nombre un instante antes de su frase (van en mensajes seguidos), se espera un cuarto de segundo a que empiece.
/// Una frase cortada (otra diapositiva, cerrar el recap) se lleva el nombre pendiente. Vive con la sesión de la página.
final class RecapNameVoice {
    private static let phrasePrefix = "recap-phrase-"
    private static let nameId = "recap-name"

    private var token: NSObjectProtocol?
    private var seq = 0
    /// El id de voz de la frase que suena ahora (nil si ninguna).
    private var sounding: String?
    /// El nombre esperando su turno.
    private var pending: (name: String, lang: String)?

    init() {
        token = NotificationCenter.default.addObserver(
            forName: CastPage.voiceEvent,
            object: nil,
            queue: .main
        ) { [weak self] note in
            self?.voiceEvent(note.userInfo)
        }
    }

    deinit {
        if let token {
            NotificationCenter.default.removeObserver(token)
        }
    }

    /// Una frase suya va a sonar: devuelve su id de voz (único, para saber cuándo acaba esa frase).
    func beginPhrase() -> String {
        seq += 1
        let id = Self.phrasePrefix + String(seq)
        sounding = id
        return id
    }

    /// Tu nombre: ahora, o cuando acabe su frase.
    func sayAfterPhrase(_ text: String, lang: String) {
        pending = (text, lang)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            self?.flush(force: false)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
            self?.flush(force: true)
        }
    }

    /// Recap cerrado o apagado: el nombre pendiente no se dice.
    func cancel() {
        pending = nil
    }

    /// Dice el nombre pendiente si ya no suena ninguna frase (o si `force`: el tiempo de espera se acabó).
    private func flush(force: Bool) {
        guard let next = pending, force || sounding == nil else { return }
        pending = nil
        sounding = nil
        MainActor.assumeIsolated {
            RecapAudio.activate()
            VoiceHandlers.speaker.say([
                "text": next.name,
                "lang": next.lang,
                "kind": "answer",
                "id": RecapNameVoice.nameId,
            ])
        }
    }

    /// Los eventos de voz (main thread): el fin de su frase dice el nombre; cortada, se lo lleva.
    private func voiceEvent(_ info: [AnyHashable: Any]?) {
        guard let id = info?["id"] as? String, id.hasPrefix(Self.phrasePrefix) else { return }
        let state = info?["state"] as? String ?? ""
        switch state {
        case "VOICE_CANCELLED":
            pending = nil
            if id == sounding { sounding = nil }
        case "VOICE_FINISHED", "VOICE_ERROR", "VOICE_UNAVAILABLE":
            guard id == sounding else { return }
            sounding = nil
            flush(force: false)
        default:
            break
        }
    }
}
