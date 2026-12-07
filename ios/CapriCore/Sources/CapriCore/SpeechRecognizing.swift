import Foundation

/// Evento de reconocimiento de voz.
public enum SpeechEvent: Equatable, Sendable {
    /// Transcripción parcial en curso (puede cambiar).
    case partial(String)
    /// Transcripción definitiva de una frase.
    case `final`(String)
    case endOfSpeech
    case error(String)
}

/// Reconocedor de voz. Las implementaciones deben pedir permiso y respetar el consentimiento
/// (`CapriSettings.micConsent`) antes de llamar a `start`. Sin resultados simulados en la app.
public protocol SpeechRecognizing: AnyObject {
    /// Empieza a escuchar en el idioma indicado (p. ej. "es-MX", "en-US").
    func start(language: String) async throws
    /// Detiene la escucha y cancela el reconocimiento en curso.
    func stop()
    /// Flujo de eventos de la sesión actual.
    var events: AsyncStream<SpeechEvent> { get }
}
