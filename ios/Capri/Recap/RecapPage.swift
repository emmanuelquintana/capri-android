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

        // Abrir el recap cuenta como verlo (la campanita deja de mostrarlo).
        RecapStore.markSeen()
        session.text("info", PageInfo.json())
        var snapshot = RecapStore.snapshot()
        snapshot["name"] = name
        snapshot["speak"] = speakOn
        session.text("recapSnapshot", JSONText.make(snapshot))

        // Su frase de cada diapositiva: el texto de su paquete de voz (sin paquete o sin voz, la página muestra el suyo).
        let phrases = speakOn ? RecapVoicePhrases.load() : [:]
        session.lookup("recapSay", phrases) { args in
            let event = PageArgs.string(args, 0)
            let phraseLang = PageArgs.string(args, 1)
            guard let text = phrases[event]?[phraseLang], !text.isEmpty else { return NSNull() }
            await MainActor.run {
                // Como Ears.say(kind = event): solo su grabación, nunca otra voz en su lugar.
                VoiceHandlers.speaker.say(["text": text, "lang": phraseLang, "kind": "event", "id": "recap"])
            }
            return NSNull()
        }

        // El nombre, con Fish, solo si Fish es la voz de sus respuestas (como CapriVoice.answerEngine en Android).
        session.reply("recapName", fishReady(lang: lang, cfg: cfg)) { args in
            let spoken = String(PageArgs.string(args, 0).trimmingCharacters(in: .whitespacesAndNewlines).prefix(40))
            let nameLang = PageArgs.string(args, 1)
            guard !spoken.isEmpty, fishReady(lang: nameLang, cfg: BridgeStorage.readConfig()) else { return NSNull() }
            await MainActor.run {
                VoiceHandlers.speaker.say(["text": spoken, "lang": nameLang, "kind": "answer", "id": "recap-name"])
            }
            return NSNull()
        }

        // Su voz se calla al cerrar el recap o al apagarla (como recapHush en Android).
        session.forward("recapHush") { _ in
            await MainActor.run { VoiceHandlers.speaker.stop(id: "") }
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

    /// Si el nombre se puede decir con Fish: hace falta su clave, que Fish esté encendido y que la voz de las
    /// respuestas sea Fish (la misma regla que VoiceSpeaker.answerEngine, sin el descanso tras un fallo).
    static func fishReady(lang: String, cfg: [String: Any]) -> Bool {
        func text(_ key: String) -> String? {
            guard let value = cfg[key] as? String, !value.isEmpty else { return nil }
            return value
        }
        let mode = text("voiceMode") ?? "automatic"
        let picked = text("voiceEngine") ?? "system"
        let cloudAllowed = (cfg["voiceCloud"] as? Bool ?? true) && mode != "light"
            && !(mode == "custom" && (picked == "system" || picked == "text"))
        guard cloudAllowed, (text("fishProvider") ?? "fish") == "fish", cfg["fishOn"] as? Bool ?? true else {
            return false
        }
        let key = BridgeStorage.open(text("fishKey") ?? "")
        let base = String(lang.prefix { $0 != "-" }).lowercased()
        let voice = text("fishVoice")
            ?? CloudVoiceClient.capriVoices[base]
            ?? CloudVoiceClient.capriVoices["en"]
            ?? CloudVoiceClient.capriVoices["es"]
            ?? ""
        return !key.isEmpty && !voice.isEmpty
    }
}

/// Las frases grabadas del recap (eventId «recap.*») de los paquetes de voz instalados, por evento e idioma corto
/// («es», «en»): el texto que dice cada grabación, como CapriVoice.catalog en Android.
enum RecapVoicePhrases {
    static func load() -> [String: [String: String]] {
        var out: [String: [String: String]] = [:]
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
                if out[clip.eventId]?[short] == nil {
                    out[clip.eventId, default: [:]][short] = clip.text
                }
            }
        }
        return out
    }
}
