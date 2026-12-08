import Foundation

/// Su cara en otra pantalla (cast.html, CastScreen.kt y CastActivity.kt de Android): solo la cara, que se mueve
/// mientras habla, con lo que dice debajo. La página no tiene objeto de puente; la app le pasa los eventos de voz
/// con `window.capriCast.voice(estado, texto)`, como Ears.voiceEvent llama a CastScreen.voice en Android.
enum CastPage {
    /// Un evento de voz de la app. userInfo: `state` (VOICE_STARTED, VOICE_FINISHED…) y `text` opcional.
    static let voiceEvent = Notification.Name("capri.voice.event")

    static func setUp(_ session: PageSession) {
        session.lifetime.append(CastVoiceRelay(session: session))
    }
}

/// Reenvía los eventos de voz a la página mientras la sesión vive; se quita con ella.
final class CastVoiceRelay {
    private var token: NSObjectProtocol?

    init(session: PageSession) {
        token = NotificationCenter.default.addObserver(
            forName: CastPage.voiceEvent,
            object: nil,
            queue: .main
        ) { [weak session] note in
            guard let session, let state = note.userInfo?["state"] as? String else { return }
            let text = note.userInfo?["text"] as? String ?? ""
            session.run("window.capriCast&&window.capriCast.voice(\(CapriBridge.jsString(state)),\(CapriBridge.jsString(text)))")
        }
    }

    deinit {
        if let token {
            NotificationCenter.default.removeObserver(token)
        }
    }
}
