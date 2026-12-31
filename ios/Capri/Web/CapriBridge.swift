import Foundation
import OSLog
import WebKit

/// Error que un handler lanza para responder `{"error": mensaje, "code": código}`, como las excepciones de HostBridge.kt.
struct CapriBridgeError: Error {
    let message: String
    let code: String
}

/// Puente entre la capa web (window.CapriNative, ver CapriWebView) y Swift. Mismo contrato que HostBridge.kt:
/// `invoke(id, método, argsJson)` se responde con `window.__capri.reply(id, ok, json)`, y `emit(canal, json)`
/// llega a los oyentes de `window.__capri.emit`. Un id vacío es una llamada que nadie espera.
final class CapriBridge: NSObject, WKScriptMessageHandler {
    typealias Handler = (Any?) async throws -> Any?

    /// El WKWebView que atiende el puente (débil: lo posee SwiftUI).
    weak var webView: WKWebView?

    private var handlers: [String: Handler] = [:]
    private let log = Logger(subsystem: "io.github.emmanuelquintana.capri", category: "bridge")

    /// El puente compartido de la app (la pestaña Capri y cualquier otra vista web).
    static let shared = CapriBridge.makeDefault()

    override init() {
        super.init()
    }

    /// Crea el puente con todos los handlers registrados. El orden importa: los no soportados van al final.
    static func makeDefault() -> CapriBridge {
        let bridge = CapriBridge()
        registerCoreHandlers(bridge)
        registerFetchHandler(bridge)
        registerVoiceHandlers(bridge)
        registerMoreHandlers(bridge)
        registerCallModeHandlers(bridge) // (1.18) modo llamada
        registerPracticeHandlers(bridge) // (1.18) practicar idiomas
        registerInterpreterHandlers(bridge) // (1.18) modo intérprete
        registerSubtitlesHandlers(bridge) // (1.18) subtítulos de un video
        registerLinkHandlers(bridge)     // (1.18) enlace con la PC
        registerDoctorHandlers(bridge)  // (1.17) revísate, prueba de configuración, estados
        registerDataHandlers(bridge)    // (1.17) portapapeles, leer enlaces, OCR de tickets, agenda, imágenes
        registerAppChatHandlers(bridge)
        registerShareHandlers(bridge)
        registerPageOpenHandlers(bridge)      // (1.18) abrir las páginas de Tú
        registerQuickReportHandlers(bridge)   // (1.18) reportar con un toque
        registerCustomWidgetHandlers(bridge)  // (1.18) widgets a tu medida
        registerMeetingHandlers(bridge)       // (1.18) notas de clase y reuniones
        RecapPage.registerBridge(bridge) // (1.16.0) Tu recap: «recap:bump» antes de los no soportados
        registerUnsupportedHandlers(bridge)
        return bridge
    }

    /// Registra (o sustituye) el handler de un método, con el nombre de canal de Android (p. ej. "config:load").
    /// Nombres registrados (lo usan las pruebas de cobertura).
    var registeredMethods: Set<String> { Set(handlers.keys) }

    func register(_ method: String, _ handler: @escaping Handler) {
        handlers[method] = handler
    }

    /// Envía un evento a la página: `window.__capri.emit(canal, json)`. Puede llamarse desde cualquier hilo.
    func emit(_ channel: String, _ payload: Any?) {
        let json: String
        do {
            json = try Self.jsonText(payload)
        } catch {
            log.error("emit \(channel, privacy: .public) no serializable: \(error.localizedDescription, privacy: .public)")
            return
        }
        let js = "window.__capri&&window.__capri.emit(\(Self.jsString(channel)),\(Self.jsString(json)))"
        Task { @MainActor [weak self] in
            self?.webView?.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    // MARK: - Mensajes desde la página

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "capri", let body = message.body as? [String: Any] else { return }
        let id = body["id"] as? String ?? ""
        let method = body["method"] as? String ?? ""
        let rawArgs = body["args"]
        let origin = message.webView
        Task { @MainActor in
            await self.dispatch(id: id, method: method, rawArgs: rawArgs, origin: origin)
        }
    }

    @MainActor
    private func dispatch(id: String, method: String, rawArgs: Any?, origin: WKWebView?) async {
        guard let handler = handlers[method] else {
            log.notice("método sin soporte: \(method, privacy: .public)")
            respond(id: id, ok: false, json: Self.errorJSON("unsupported", code: "unsupported"), to: origin)
            return
        }
        do {
            let args = try Self.decodeArgs(rawArgs)
            let value = try await handler(args)
            respond(id: id, ok: true, json: try Self.jsonText(value), to: origin)
        } catch let error as CapriBridgeError {
            log.error("\(method, privacy: .public) falló: \(error.message, privacy: .public)")
            respond(id: id, ok: false, json: Self.errorJSON(error.message, code: error.code), to: origin)
        } catch {
            log.error("\(method, privacy: .public) falló: \(error.localizedDescription, privacy: .public)")
            respond(id: id, ok: false, json: Self.errorJSON(error.localizedDescription, code: "error"), to: origin)
        }
    }

    @MainActor
    private func respond(id: String, ok: Bool, json: String, to origin: WKWebView?) {
        guard !id.isEmpty else { return }
        let js = "window.__capri&&window.__capri.reply(\(Self.jsString(id)),\(ok),\(Self.jsString(json)))"
        (origin ?? webView)?.evaluateJavaScript(js, completionHandler: nil)
    }

    // MARK: - Serialización

    /// Los args llegan como String JSON (lo que escribe native.js): se convierten a objetos Foundation.
    static func decodeArgs(_ raw: Any?) throws -> Any? {
        guard let raw, !(raw is NSNull) else { return nil }
        guard let text = raw as? String else { return raw } // ya es un valor, no un String JSON
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty || trimmed == "null" { return nil }
        do {
            return try JSONSerialization.jsonObject(with: Data(trimmed.utf8), options: [.fragmentsAllowed])
        } catch {
            throw CapriBridgeError(message: "args JSON inválido", code: "bad_args")
        }
    }

    /// Texto JSON de un valor (nil = null). Se serializa dentro de un array y se quitan los corchetes,
    /// así sirve también para escalares (String, Bool, número).
    static func jsonText(_ value: Any?) throws -> String {
        guard let value, !(value is NSNull) else { return "null" }
        let data = try JSONSerialization.data(withJSONObject: [value], options: [])
        let text = String(decoding: data, as: UTF8.self)
        return String(text.dropFirst().dropLast())
    }

    /// Literal de JavaScript para un String (un literal JSON es válido como literal JS).
    static func jsString(_ text: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [text], options: [])) ?? Data("[\"\"]".utf8)
        let literal = String(decoding: data, as: UTF8.self)
        return String(literal.dropFirst().dropLast())
    }

    /// `{"error":…,"code":…}` en el orden de Android.
    static func errorJSON(_ message: String, code: String) -> String {
        "{\"error\":\(jsString(message)),\"code\":\(jsString(code))}"
    }
}
