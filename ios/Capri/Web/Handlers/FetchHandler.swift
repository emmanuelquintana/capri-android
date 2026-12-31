import Foundation

/// fetch() de la página (fetch.js) hecho en Swift, igual que NativeFetch.kt: la petición sale de aquí (sin CORS,
/// para Ollama en 127.0.0.1 o cualquier servidor compatible con OpenAI) y el cuerpo vuelve en trozos a medida
/// que llega. Emisiones: "fetch:head" {id, status, headers}, "fetch:chunk" {id, data (base64)},
/// "fetch:end" {id}, "fetch:error" {id, error}. Un fetch:abort cancela en silencio, como en Android.
enum FetchHandler {
    /// Métodos que registra este archivo (se restan de UnsupportedHandlers.names).
    static let handled: Set<String> = ["fetch:start", "fetch:abort"]

    /// Igual que el connectTimeout de NativeFetch.kt: hasta que llegan las cabeceras. Sin esto, un PC apagado
    /// o una IP que no responde dejaba la petición colgada hasta el tope por defecto de URLSession (180 s).
    static let connectTimeout: TimeInterval = 15
    /// Igual que el readTimeout de NativeFetch.kt: un modelo local puede tardar en empezar a escribir.
    static let idleTimeout: TimeInterval = 180
    /// Tope total de una petición (Android no pone tope total; esto evita conexiones colgadas para siempre).
    static let maxDuration: TimeInterval = 30 * 60
    /// Mismo tamaño de lectura que NativeFetch.kt (16 KB).
    static let chunkSize = 16 * 1024

    /// Sin caché ni cookies: las claves de API viajan en cabeceras y no deben quedar guardadas.
    static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = FetchHandler.idleTimeout
        config.timeoutIntervalForResource = FetchHandler.maxDuration
        config.waitsForConnectivity = false
        config.httpMaximumConnectionsPerHost = 6
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config)
    }()
}

/// Las peticiones en curso por id, para poder cancelarlas con fetch:abort.
private final class FetchRegistry: @unchecked Sendable {
    private let lock = NSLock()
    private var tasks: [String: Task<Void, Never>] = [:]

    func set(_ id: String, _ task: Task<Void, Never>) {
        lock.lock()
        tasks[id] = task
        lock.unlock()
    }

    func remove(_ id: String) {
        lock.lock()
        tasks[id] = nil
        lock.unlock()
    }

    func cancel(_ id: String) {
        lock.lock()
        let task = tasks.removeValue(forKey: id)
        lock.unlock()
        task?.cancel()
    }
}

/// Registra "fetch:start" y "fetch:abort". "fetch:start" no devuelve nada a la página (como fetchStart en Android):
/// cualquier fallo sale como "fetch:error", nunca como respuesta de error.
func registerFetchHandler(_ bridge: CapriBridge) {
    let registry = FetchRegistry()

    bridge.register("fetch:start") { args in
        let id = BridgeArgs.string(args, "id")
        guard !id.isEmpty else { return NSNull() }
        let urlText = BridgeArgs.string(args, "url")
        let method = BridgeArgs.string(args, "method")
        let headers = parseHeaders(BridgeArgs.object(args)["headers"])
        let body = BridgeArgs.string(args, "body")
        let task = Task {
            await runFetch(bridge, id: id, urlText: urlText, method: method.isEmpty ? "GET" : method,
                           headers: headers, body: body)
            registry.remove(id)
        }
        registry.set(id, task)
        return NSNull()
    }

    bridge.register("fetch:abort") { args in
        // fetch.js lo manda como id suelto; también se acepta {id}.
        let id = (args as? String) ?? BridgeArgs.string(args, "id")
        if !id.isEmpty {
            registry.cancel(id)
        }
        return NSNull()
    }
}

/// Cabeceras: un String JSON (como lo manda fetch.js) o un diccionario ya decodificado.
private func parseHeaders(_ value: Any?) -> [String: String] {
    var object: Any? = value
    if let text = value as? String {
        if text.isEmpty { return [:] }
        object = try? JSONSerialization.jsonObject(with: Data(text.utf8), options: [.fragmentsAllowed])
    }
    guard let dict = object as? [String: Any] else { return [:] }
    var out: [String: String] = [:]
    for (key, val) in dict {
        out[key] = String(describing: val)
    }
    return out
}

/// Solo https, y http hacia el propio equipo o la red local (como en el Wi-Fi de casa); el resto se rechaza.
private func isAllowed(_ url: URL, scheme: String) -> Bool {
    if scheme == "https" { return true }
    guard scheme == "http", let host = url.host?.lowercased() else { return false }
    return isLocalHost(host)
}

private func isLocalHost(_ host: String) -> Bool {
    if host == "localhost" || host.hasSuffix(".local") || host == "::1" || host == "[::1]" {
        return true
    }
    let parts = host.split(separator: ".").compactMap { Int($0) }
    guard parts.count == 4 else { return false }
    let first = parts[0]
    let second = parts[1]
    return first == 127
        || first == 10
        || (first == 192 && second == 168)
        || (first == 172 && (16...31).contains(second))
        || (first == 169 && second == 254)
}

private func runFetch(_ bridge: CapriBridge, id: String, urlText: String, method: String,
                      headers: [String: String], body: String) async {
    guard let url = URL(string: urlText),
          let scheme = url.scheme?.lowercased(),
          isAllowed(url, scheme: scheme) else {
        emit(bridge, "fetch:error", ["id": id, "error": "only https (http only inside your own network)"])
        return
    }

    var request = URLRequest(url: url)
    request.httpMethod = method.uppercased()
    request.timeoutInterval = FetchHandler.idleTimeout
    for (key, value) in headers {
        request.setValue(value, forHTTPHeaderField: key)
    }
    if !body.isEmpty {
        request.httpBody = Data(body.utf8)
    }

    do {
        let (bytes, response) = try await firstResponse(request)
        guard let http = response as? HTTPURLResponse else {
            throw CapriBridgeError(message: "sin respuesta HTTP", code: "network")
        }

        // Cabeceras en minúsculas, con los valores varios unidos por ", " y los vacíos fuera (como NativeFetch.kt).
        var head: [String: String] = [:]
        for (key, value) in http.allHeaderFields {
            guard let name = key as? String, let text = value as? String, !text.isEmpty else { continue }
            head[name.lowercased()] = text
        }
        emit(bridge, "fetch:head", ["id": id, "status": http.statusCode, "headers": head])

        // Se emite al llegar cada salto de línea (lo que llega en un stream de Ollama o de OpenAI) o al llenar 16 KB.
        // Los errores HTTP también llevan cuerpo (NativeFetch lee errorStream), así que se leen igual.
        var pending = Data()
        for try await byte in bytes {
            try Task.checkCancellation()
            pending.append(byte)
            if byte == 0x0A || pending.count >= FetchHandler.chunkSize {
                emitChunk(bridge, id: id, pending)
                pending.removeAll(keepingCapacity: true)
            }
        }
        if !pending.isEmpty {
            emitChunk(bridge, id: id, pending)
        }
        emit(bridge, "fetch:end", ["id": id])
    } catch {
        // Cancelada por fetch:abort: silencio, como en Android (la página ya rechazó su promesa).
        if Task.isCancelled { return }
        emit(bridge, "fetch:error", ["id": id, "error": networkFailureText(error)])
    }
}

/// Espera las cabeceras como mucho `connectTimeout` segundos; si no llegan, la petición se cancela.
private func firstResponse(_ request: URLRequest) async throws -> (URLSession.AsyncBytes, URLResponse) {
    try await withThrowingTaskGroup(of: (URLSession.AsyncBytes, URLResponse).self) { group in
        group.addTask {
            try await FetchHandler.session.bytes(for: request)
        }
        group.addTask {
            try await Task.sleep(nanoseconds: UInt64(FetchHandler.connectTimeout * 1_000_000_000))
            throw CapriBridgeError(message: "el servidor no responde (\(Int(FetchHandler.connectTimeout)) s)", code: "timeout")
        }
        guard let first = try await group.next() else {
            throw CapriBridgeError(message: "sin respuesta", code: "network")
        }
        group.cancelAll()
        return first
    }
}

/// Texto de un fallo de red para el usuario (el registro lo muestra tal cual). Las causas típicas en iPhone:
/// ATS bloquea http fuera de la red local, o iOS no ha dado permiso de «Red local» (Ollama de tu PC por Wi-Fi).
func networkFailureText(_ error: Error) -> String {
    if let bridgeError = error as? CapriBridgeError {
        return bridgeError.message
    }
    if let urlError = error as? URLError {
        switch urlError.code {
        case .timedOut:
            return "tiempo de espera agotado"
        case .appTransportSecurityRequiresSecureConnection:
            return "iOS bloquea http fuera de tu red (usa https)"
        case .cannotConnectToHost, .cannotFindHost:
            return "no se puede conectar (si es tu PC: revisa el permiso «Red local» de Capri en Ajustes)"
        case .networkConnectionLost:
            return "se cortó la conexión"
        case .notConnectedToInternet:
            return "sin conexión a internet"
        default:
            break
        }
    }
    return error.localizedDescription
}

private func emitChunk(_ bridge: CapriBridge, id: String, _ data: Data) {
    emit(bridge, "fetch:chunk", ["id": id, "data": data.base64EncodedString()])
}

/// CapriBridge.emit puede llamarse desde cualquier hilo.
private func emit(_ bridge: CapriBridge, _ channel: String, _ payload: [String: Any]) {
    bridge.emit(channel, payload)
}
