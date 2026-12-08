import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public struct ChatMessage: Codable, Equatable, Sendable {
    public var role: String
    public var content: String

    public init(role: String, content: String) {
        self.role = role
        self.content = content
    }
}

public enum ChatError: Error, Equatable, Sendable {
    /// Estado HTTP no válido (tras agotar reintentos si era 429/5xx).
    case http(status: Int)
    /// Fallo de red o de transporte; la descripción no contiene secretos.
    case transport(String)
    /// Línea SSE o respuesta que no se puede interpretar.
    case malformedResponse
    case cancelled
}

extension ChatError: LocalizedError {
    public var errorDescription: String? {
        switch self {
        case .http(let status):
            switch status {
            case 400, 401, 403: return "La IA rechazó la clave (error \(status)). Revisa tu clave en Ajustes › Idioma y su IA."
            case 429: return "La IA está saturada o llegaste a su límite (error 429). Prueba en un rato."
            default: return "La IA respondió con error \(status)."
            }
        case .transport(let why): return "No hubo conexión con la IA: \(why)"
        case .malformedResponse: return "La IA respondió algo que no entiendo."
        case .cancelled: return "Respuesta cancelada."
        }
    }
}

/// Cabecera de respuesta relevante para el cliente.
public struct ChatHTTPResponse: Equatable, Sendable {
    public var statusCode: Int
    /// Valor de `Retry-After` en segundos, si el servidor lo envía.
    public var retryAfter: TimeInterval?

    public init(statusCode: Int, retryAfter: TimeInterval? = nil) {
        self.statusCode = statusCode
        self.retryAfter = retryAfter
    }
}

/// Transporte HTTP inyectable. Devuelve la cabecera y las líneas del cuerpo, una por elemento.
/// Permite probar `OpenAICompatibleProvider` sin red.
public protocol ChatTransport: Sendable {
    func send(_ request: URLRequest) async throws -> (ChatHTTPResponse, AsyncThrowingStream<String, Error>)
}

/// Proveedor de chat en streaming. Cada elemento del stream es un fragmento de texto.
public protocol ChatProvider: Sendable {
    func stream(_ messages: [ChatMessage]) -> AsyncThrowingStream<String, Error>
}

#if !canImport(FoundationNetworking)
/// Transporte real sobre `URLSession.bytes(for:)`. Solo Apple: en Linux no hay `bytes(for:)`.
public struct URLSessionTransport: ChatTransport {
    public let session: URLSession

    public init(session: URLSession = .shared) {
        self.session = session
    }

    public func send(_ request: URLRequest) async throws -> (ChatHTTPResponse, AsyncThrowingStream<String, Error>) {
        let (bytes, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw ChatError.malformedResponse
        }
        let retryAfter = http.value(forHTTPHeaderField: "Retry-After").flatMap { Double($0) }

        let lines = AsyncThrowingStream<String, Error> { continuation in
            let task = Task {
                do {
                    for try await line in bytes.lines {
                        continuation.yield(line)
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
        return (ChatHTTPResponse(statusCode: http.statusCode, retryAfter: retryAfter), lines)
    }
}
#endif

/// Cliente de la API de chat compatible con OpenAI (`POST {baseURL}/chat/completions`, `stream: true`).
///
/// - Lee SSE: líneas `data: {...}` con `choices[0].delta.content`; `data: [DONE]` termina.
/// - `Authorization: Bearer` solo si `keyName` existe y hay secreto guardado.
/// - Reintenta como máximo `maxRetries` veces, solo en 429, 5xx y errores de red antes de empezar a emitir.
///   La espera crece linealmente (1x, 2x) o usa `Retry-After` si llega.
/// - Cancelación cooperativa: cancelar la tarea consumidora o dejar de iterar el stream cancela la petición.
public final class OpenAICompatibleProvider: ChatProvider {
    public static let maxRetries = 2

    private let config: ProviderConfig
    private let secrets: SecretStore
    private let transport: ChatTransport
    private let retryBaseDelay: UInt64

    public init(
        config: ProviderConfig,
        secrets: SecretStore,
        transport: ChatTransport,
        retryBaseDelayNanoseconds: UInt64 = 1_000_000_000
    ) {
        self.config = config
        self.secrets = secrets
        self.transport = transport
        self.retryBaseDelay = retryBaseDelayNanoseconds
    }

    #if !canImport(FoundationNetworking)
    public convenience init(config: ProviderConfig, secrets: SecretStore, session: URLSession = .shared) {
        self.init(config: config, secrets: secrets, transport: URLSessionTransport(session: session))
    }
    #endif

    public func stream(_ messages: [ChatMessage]) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            let task = Task {
                do {
                    try await self.perform(messages, continuation: continuation)
                    continuation.finish()
                } catch is CancellationError {
                    continuation.finish(throwing: ChatError.cancelled)
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    // MARK: - Ejecución

    private func perform(
        _ messages: [ChatMessage],
        continuation: AsyncThrowingStream<String, Error>.Continuation
    ) async throws {
        let request = try makeRequest(messages)
        var attempt = 0

        while true {
            try Task.checkCancellation()

            let response: ChatHTTPResponse
            let lines: AsyncThrowingStream<String, Error>
            do {
                let sent = try await transport.send(request)
                response = sent.0
                lines = sent.1
            } catch is CancellationError {
                throw CancellationError()
            } catch {
                // Error de red antes de recibir respuesta: reintentable.
                guard attempt < Self.maxRetries else {
                    throw ChatError.transport(String(describing: error))
                }
                attempt += 1
                try await pause(attempt: attempt, retryAfter: nil)
                continue
            }

            if (200..<300).contains(response.statusCode) {
                try await consume(lines, continuation: continuation)
                return
            }

            let retryable = response.statusCode == 429 || (500...599).contains(response.statusCode)
            guard retryable, attempt < Self.maxRetries else {
                throw ChatError.http(status: response.statusCode)
            }
            attempt += 1
            try await pause(attempt: attempt, retryAfter: response.retryAfter)
        }
    }

    private func consume(
        _ lines: AsyncThrowingStream<String, Error>,
        continuation: AsyncThrowingStream<String, Error>.Continuation
    ) async throws {
        do {
            for try await line in lines {
                try Task.checkCancellation()
                switch try Self.parseSSELine(line) {
                case .ignore:
                    continue
                case .done:
                    return
                case .content(let text):
                    continuation.yield(text)
                }
            }
        } catch let error as ChatError {
            throw error
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw ChatError.transport(String(describing: error))
        }
    }

    private func pause(attempt: Int, retryAfter: TimeInterval?) async throws {
        let delay: UInt64
        if let retryAfter, retryAfter > 0 {
            delay = UInt64(min(retryAfter, 30) * 1_000_000_000)
        } else {
            delay = retryBaseDelay * UInt64(attempt)
        }
        try await Task.sleep(nanoseconds: delay)
    }

    private func makeRequest(_ messages: [ChatMessage]) throws -> URLRequest {
        let url = config.baseURL.appendingPathComponent("chat/completions")
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 120
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("text/event-stream", forHTTPHeaderField: "Accept")

        if let keyName = config.keyName, let key = try secrets.get(keyName), !key.isEmpty {
            request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        }

        let body = RequestBody(model: config.model, messages: messages, stream: true)
        request.httpBody = try JSONEncoder().encode(body)
        return request
    }

    // MARK: - SSE

    enum SSEEvent: Equatable {
        case ignore
        case content(String)
        case done
    }

    /// Interpreta una línea SSE. Las líneas que no son `data:` (comentarios, eventos vacíos) se ignoran.
    static func parseSSELine(_ line: String) throws -> SSEEvent {
        var text = line
        if text.hasSuffix("\r") {
            text.removeLast()
        }
        guard text.hasPrefix("data:") else {
            return .ignore
        }

        var payload = String(text.dropFirst(5))
        if payload.hasPrefix(" ") {
            payload.removeFirst()
        }
        let trimmed = payload.trimmingCharacters(in: .whitespaces)

        if trimmed == "[DONE]" {
            return .done
        }
        if trimmed.isEmpty {
            return .ignore
        }

        let chunk: StreamChunk
        do {
            chunk = try JSONDecoder().decode(StreamChunk.self, from: Data(trimmed.utf8))
        } catch {
            throw ChatError.malformedResponse
        }

        guard let content = chunk.choices?.first?.delta?.content, !content.isEmpty else {
            return .ignore
        }
        return .content(content)
    }

    private struct RequestBody: Encodable {
        let model: String
        let messages: [ChatMessage]
        let stream: Bool
    }

    private struct StreamChunk: Decodable {
        let choices: [Choice]?
    }

    private struct Choice: Decodable {
        let delta: Delta?
    }

    private struct Delta: Decodable {
        let content: String?
    }
}
