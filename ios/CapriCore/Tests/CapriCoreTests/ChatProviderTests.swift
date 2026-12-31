import XCTest
@testable import CapriCore
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

private enum FakeStep {
    case response(Int, [String], TimeInterval?)
    case networkError
}

private struct OfflineError: Error {}

private func chunkLine(_ text: String) -> String {
    "data: {\"choices\":[{\"delta\":{\"content\":\"\(text)\"}}]}"
}

/// Transporte falso: devuelve los pasos en orden y registra cada petición.
private final class FakeTransport: ChatTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var steps: [FakeStep]
    private var sent: [URLRequest] = []

    init(_ steps: [FakeStep]) {
        self.steps = steps
    }

    var requests: [URLRequest] {
        lock.lock()
        defer { lock.unlock() }
        return sent
    }

    func send(_ request: URLRequest) async throws -> (ChatHTTPResponse, AsyncThrowingStream<String, Error>) {
        let step = record(request)
        switch step {
        case .networkError:
            throw OfflineError()
        case let .response(status, lines, retryAfter):
            let stream = AsyncThrowingStream<String, Error> { continuation in
                for line in lines {
                    continuation.yield(line)
                }
                continuation.finish()
            }
            return (ChatHTTPResponse(statusCode: status, retryAfter: retryAfter), stream)
        }
    }

    private func record(_ request: URLRequest) -> FakeStep {
        lock.lock()
        defer { lock.unlock() }
        sent.append(request)
        return steps.isEmpty ? .networkError : steps.removeFirst()
    }
}

/// Transporte que emite tokens sin fin hasta que el stream se cancela; marca cuando el productor para.
private final class EndlessTransport: ChatTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var stopped = false

    var producerStopped: Bool {
        lock.lock()
        defer { lock.unlock() }
        return stopped
    }

    func send(_ request: URLRequest) async throws -> (ChatHTTPResponse, AsyncThrowingStream<String, Error>) {
        let stream = AsyncThrowingStream<String, Error> { continuation in
            let task = Task {
                while !Task.isCancelled {
                    continuation.yield(chunkLine("x"))
                    try? await Task.sleep(nanoseconds: 1_000_000)
                }
                self.markStopped()
            }
            continuation.onTermination = { _ in task.cancel() }
        }
        return (ChatHTTPResponse(statusCode: 200), stream)
    }

    private func markStopped() {
        lock.lock()
        defer { lock.unlock() }
        stopped = true
    }
}

final class ChatProviderTests: XCTestCase {
    private let userMessages = [ChatMessage(role: "user", content: "hola")]

    private func makeProvider(
        _ transport: ChatTransport,
        keyName: String? = nil,
        secrets: SecretStore = InMemorySecretStore()
    ) -> OpenAICompatibleProvider {
        OpenAICompatibleProvider(
            config: ProviderConfig(
                baseURL: URL(string: "https://example.test/v1")!,
                model: "test-model",
                keyName: keyName
            ),
            secrets: secrets,
            transport: transport,
            retryBaseDelayNanoseconds: 1_000_000
        )
    }

    private func collect(_ stream: AsyncThrowingStream<String, Error>) async throws -> [String] {
        var tokens: [String] = []
        for try await token in stream {
            tokens.append(token)
        }
        return tokens
    }

    // MARK: - SSE

    func testParseSSELines() throws {
        XCTAssertEqual(
            try OpenAICompatibleProvider.parseSSELine(#"data:{"choices":[{"delta":{"content":"a"}}]}"#),
            .content("a")
        )
        XCTAssertEqual(try OpenAICompatibleProvider.parseSSELine("data: [DONE]\r"), .done)
        XCTAssertEqual(try OpenAICompatibleProvider.parseSSELine(": keep-alive"), .ignore)
        XCTAssertEqual(try OpenAICompatibleProvider.parseSSELine(""), .ignore)
        XCTAssertThrowsError(try OpenAICompatibleProvider.parseSSELine("data: {no-json"))
    }

    // MARK: - Flujo

    func testAccumulatesTokensUntilDone() async throws {
        let transport = FakeTransport([
            .response(200, [
                chunkLine("Hola"),
                "",
                chunkLine(" mundo"),
                #"data: {"choices":[{"delta":{}}]}"#,
                "data: [DONE]",
                chunkLine("ignorado"),
            ], nil),
        ])
        let provider = makeProvider(transport)

        let tokens = try await collect(provider.stream(userMessages))
        XCTAssertEqual(tokens, ["Hola", " mundo"])

        XCTAssertEqual(transport.requests.count, 1)
        let request = try XCTUnwrap(transport.requests.first)
        XCTAssertEqual(request.httpMethod, "POST")
        XCTAssertTrue(request.url?.absoluteString.hasSuffix("/v1/chat/completions") ?? false)
        XCTAssertEqual(request.value(forHTTPHeaderField: "Content-Type"), "application/json")

        let body = try XCTUnwrap(request.httpBody)
        let json = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: Any])
        XCTAssertEqual(json["stream"] as? Bool, true)
        XCTAssertEqual(json["model"] as? String, "test-model")
        XCTAssertEqual((json["messages"] as? [[String: String]])?.first?["content"], "hola")
    }

    func testNoAuthorizationHeaderWithoutKeyName() async throws {
        let transport = FakeTransport([.response(200, ["data: [DONE]"], nil)])
        let provider = makeProvider(transport, keyName: nil)

        _ = try await collect(provider.stream(userMessages))
        XCTAssertNil(transport.requests.first?.value(forHTTPHeaderField: "Authorization"))
    }

    func testAuthorizationHeaderWhenKeyIsStored() async throws {
        let transport = FakeTransport([.response(200, ["data: [DONE]"], nil)])
        let secrets = InMemorySecretStore(values: ["pollinations": "sk-test"])
        let provider = makeProvider(transport, keyName: "pollinations", secrets: secrets)

        _ = try await collect(provider.stream(userMessages))
        XCTAssertEqual(transport.requests.first?.value(forHTTPHeaderField: "Authorization"), "Bearer sk-test")
    }

    func testNoAuthorizationHeaderWhenKeyNameHasNoSecret() async throws {
        let transport = FakeTransport([.response(200, ["data: [DONE]"], nil)])
        let provider = makeProvider(transport, keyName: "pollinations", secrets: InMemorySecretStore())

        _ = try await collect(provider.stream(userMessages))
        XCTAssertNil(transport.requests.first?.value(forHTTPHeaderField: "Authorization"))
    }

    func testMalformedEventThrows() async throws {
        let transport = FakeTransport([.response(200, ["data: {no json"], nil)])
        let provider = makeProvider(transport)

        do {
            _ = try await collect(provider.stream(userMessages))
            XCTFail("Debía fallar con una línea SSE no válida")
        } catch {
            XCTAssertEqual(error as? ChatError, .malformedResponse)
        }
    }

    // MARK: - Reintentos

    func testRetriesOn429ThenSucceeds() async throws {
        let transport = FakeTransport([
            .response(429, [], nil),
            .response(200, [chunkLine("ok"), "data: [DONE]"], nil),
        ])
        let provider = makeProvider(transport)

        let tokens = try await collect(provider.stream(userMessages))
        XCTAssertEqual(tokens, ["ok"])
        XCTAssertEqual(transport.requests.count, 2)
    }

    func testFailsAfterRetriesOn429() async throws {
        let transport = FakeTransport([
            .response(429, [], nil),
            .response(429, [], 0),
            .response(429, [], nil),
        ])
        let provider = makeProvider(transport)

        do {
            _ = try await collect(provider.stream(userMessages))
            XCTFail("Debía fallar tras agotar reintentos")
        } catch {
            XCTAssertEqual(error as? ChatError, .http(status: 429))
        }
        // 1 intento + OpenAICompatibleProvider.maxRetries (2) reintentos
        XCTAssertEqual(transport.requests.count, 1 + OpenAICompatibleProvider.maxRetries)
    }

    func testRetriesNetworkErrorThenSucceeds() async throws {
        let transport = FakeTransport([
            .networkError,
            .response(200, [chunkLine("hola"), "data: [DONE]"], nil),
        ])
        let provider = makeProvider(transport)

        let tokens = try await collect(provider.stream(userMessages))
        XCTAssertEqual(tokens, ["hola"])
        XCTAssertEqual(transport.requests.count, 2)
    }

    func testDoesNotRetryClientErrors() async throws {
        let transport = FakeTransport([.response(400, [], nil), .response(200, ["data: [DONE]"], nil)])
        let provider = makeProvider(transport)

        do {
            _ = try await collect(provider.stream(userMessages))
            XCTFail("Un 400 no debe reintentarse")
        } catch {
            XCTAssertEqual(error as? ChatError, .http(status: 400))
        }
        XCTAssertEqual(transport.requests.count, 1)
    }

    // MARK: - Cancelación

    func testCancelledConsumerStopsRequest() async throws {
        let transport = EndlessTransport()
        let provider = makeProvider(transport)
        let messages = userMessages

        let consumer = Task { () -> Int in
            var count = 0
            do {
                for try await _ in provider.stream(messages) {
                    count += 1
                }
            } catch {
                // Cancelado: el stream termina con error; el recuento ya es válido.
            }
            return count
        }

        try await Task.sleep(nanoseconds: 50_000_000)
        consumer.cancel()
        let count = await consumer.value
        XCTAssertGreaterThan(count, 0)

        let deadline = Date().addingTimeInterval(2)
        while !transport.producerStopped && Date() < deadline {
            try await Task.sleep(nanoseconds: 10_000_000)
        }
        XCTAssertTrue(transport.producerStopped, "La petición debe pararse al cancelar")
    }
}
