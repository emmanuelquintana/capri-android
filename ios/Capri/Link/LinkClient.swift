import CapriCore
import Foundation
import Darwin
import UIKit

/// Lo que llegó de la PC y se guarda en la lista de Ajustes › Celular ↔ PC (nada se abre solo).
struct LinkInboxItem: Codable, Identifiable, Equatable {
    let id: String
    /// Milisegundos desde 1970, como en Android.
    let at: Int
    let from: String
    /// "file", "link" o "text".
    let kind: String
    /// Nombre con el que quedó el archivo en Documentos › Capri (solo para "file").
    let name: String
    /// El enlace o el texto completo (solo para "link" y "text").
    let text: String
}

extension Notification.Name {
    /// Cambió la vinculación o la lista de lo recibido: la pantalla vuelve a leerlas.
    static let capriLinkChanged = Notification.Name("capri.link.changed")
}

/// Enlace celular ↔ PC (Link.kt en Android, link_proto.rs y link.rs en la PC), con URLSession.
/// El iPhone solo pregunta: nunca abre un puerto. Lo que la PC le manda espera allá, y se recoge cada ~45 s
/// mientras Capri está abierta y hay Wi-Fi (iOS no deja más). Mismo protocolo que Android: LinkCrypto.swift.
actor LinkClient {
    static let shared = LinkClient()

    private static let ports = [47631, 47632, 47633, 47634, 47635]
    private static let maxItem = 25 * 1024 * 1024
    private static let maxText = 200_000
    private static let scanBatch = 160
    private static let keychain = KeychainSecretStore(service: "capri.link")
    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpMaximumConnectionsPerHost = 4
        config.httpShouldSetCookies = false
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config)
    }()

    private enum Key {
        static let id = "capri.link.id"
        static let pcId = "capri.link.pcId"
        static let pcName = "capri.link.pcName"
        static let ip = "capri.link.ip"
        static let port = "capri.link.port"
        static let at = "capri.link.at"
        static let seen = "capri.link.seen"
        /// La llave del enlace (64 letras hex) va al llavero, no a UserDefaults.
        static let keychainKey = "key"
    }

    struct Peer: Sendable {
        let host: String
        let port: Int
    }

    struct Answer: Sendable {
        let status: Int
        let body: Data
    }

    private enum ScanMode: Sendable {
        case pairing
        case mine(id: String, key: Data)
    }

    private let defaults = UserDefaults.standard
    private var backoff: TimeInterval = 0
    private var nextAt = Date.distantPast
    private var pollTask: Task<Void, Never>?

    // MARK: - Lo que se guarda

    private var storedKey: Data? {
        guard let hex = try? Self.keychain.get(Key.keychainKey), let key = LinkCrypto.unhex(hex), key.count == 32 else { return nil }
        return key
    }

    private var pairedId: String? {
        defaults.string(forKey: Key.id)
    }

    var isPaired: Bool {
        pairedId != nil && storedKey != nil
    }

    func state() -> [String: Any] {
        guard isPaired else { return ["on": false, "devices": [[String: Any]]()] }
        let device: [String: Any] = [
            "id": defaults.string(forKey: Key.pcId) ?? "",
            "name": defaults.string(forKey: Key.pcName) ?? "",
            "at": defaults.integer(forKey: Key.at),
        ]
        return ["on": true, "devices": [device]]
    }

    private func clearPairing() {
        try? Self.keychain.delete(Key.keychainKey)
        for key in [Key.id, Key.pcId, Key.pcName, Key.ip, Key.port, Key.at, Key.seen] {
            defaults.removeObject(forKey: key)
        }
        NotificationCenter.default.post(name: .capriLinkChanged, object: nil)
    }

    // MARK: - Vincular, olvidar, comprobar

    /// [code]: las 24 letras que muestra la PC. Devuelve el nombre de la PC.
    func pair(code: String) async throws -> String {
        guard let secret = LinkCrypto.secret(fromCode: code) else { throw LinkFailure(code: "bad-code") }
        let pairKey = LinkCrypto.pairKey(secret: secret)
        let me = LinkCrypto.hex(LinkCrypto.randomBytes(8))
        guard let found = await Self.scan(for: .pairing) else { throw LinkFailure(code: "not-found") }
        let req: [String: Any] = ["id": me, "name": "iPhone"]
        let body = try LinkCrypto.seal(key: pairKey, aad: "pair-req", plain: try Self.jsonData(req))
        let answer: Answer
        do {
            answer = try await Self.request(found, "POST", "/pair", body: body, timeout: 20)
        } catch {
            throw LinkFailure(code: "not-found")
        }
        if answer.status == 401 || answer.status == 403 { throw LinkFailure(code: "bad-code") }
        if answer.status == 409 { throw LinkFailure(code: "full") }
        guard answer.status == 200 else { throw LinkFailure(code: "bad-answer") }
        guard let plain = LinkCrypto.open(key: pairKey, aad: "pair-res", wire: answer.body),
              let res = Self.jsonObject(plain) else { throw LinkFailure(code: "bad-code") }
        guard let linkHex = res["key"] as? String, linkHex.count == 64, let linkKey = LinkCrypto.unhex(linkHex), linkKey.count == 32 else {
            throw LinkFailure(code: "bad-answer")
        }
        let pcName = String(((res["pcName"] as? String) ?? "PC").prefix(60))
        do {
            try Self.keychain.set(Key.keychainKey, LinkCrypto.hex(linkKey))
        } catch {
            throw LinkFailure(code: "bad-answer")
        }
        for key in [Key.id, Key.pcId, Key.pcName, Key.ip, Key.port, Key.at, Key.seen] {
            defaults.removeObject(forKey: key)
        }
        defaults.set(me, forKey: Key.id)
        defaults.set((res["pcId"] as? String) ?? "", forKey: Key.pcId)
        defaults.set(pcName, forKey: Key.pcName)
        defaults.set(found.host, forKey: Key.ip)
        defaults.set(found.port, forKey: Key.port)
        defaults.set(Self.nowMs(), forKey: Key.at)
        NotificationCenter.default.post(name: .capriLinkChanged, object: nil)
        return pcName
    }

    /// Avisa a la PC (si se la encuentra) y olvida la llave aquí. Lo recibido se queda en Documentos › Capri.
    func forget() async {
        if let id = pairedId, let key = storedKey {
            if let peer = try? await locate(scanToo: false) {
                let m = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                if let body = try? LinkCrypto.seal(key: key, aad: "bye|\(id)", plain: try Self.jsonData(["t": Self.nowMs(), "m": m])) {
                    _ = try? await Self.request(peer, "POST", "/bye?id=\(id)", body: body, timeout: 20)
                }
            }
        }
        clearPairing()
    }

    /// ¿Está la PC vinculada en este Wi-Fi? Nunca lanza.
    func ping() async -> Bool {
        guard isPaired else { return false }
        return (try? await locate(scanToo: true)) != nil
    }

    // MARK: - iPhone → PC

    /// [kind]: "text" o "link" (o "file", con [name]). Devuelve el nombre de la PC.
    func send(kind: String, name: String, data: Data) async throws -> String {
        guard let id = pairedId, let key = storedKey else { throw LinkFailure(code: "not-paired") }
        if data.isEmpty { throw LinkFailure(code: "empty") }
        let isFile = kind == "file"
        if data.count > (isFile ? Self.maxItem : Self.maxText) {
            throw LinkFailure(code: isFile ? "too-big" : "too-long")
        }
        let m = LinkCrypto.hex(LinkCrypto.randomBytes(8))
        let header: [String: Any] = ["m": m, "t": Self.nowMs(), "k": kind, "name": name, "n": data.count]
        let wire = try LinkCrypto.seal(key: key, aad: "send|\(id)", plain: try LinkCrypto.frame(header: header, data: data))
        var lastError = LinkFailure(code: "not-found")
        // dos intentos: la primera vez con la dirección guardada; la segunda, buscando otra vez en el Wi-Fi
        for attempt in 0...1 {
            do {
                let peer = try await locate(scanToo: attempt == 1)
                let answer = try await Self.request(peer, "POST", "/send?id=\(id)", body: wire, timeout: 20)
                if answer.status == 401 {
                    // la PC ya no conoce este celular: aquí tampoco queda nada de la vinculación
                    clearPairing()
                    throw LinkFailure(code: "not-paired")
                }
                guard answer.status == 200 else { throw LinkFailure(code: "bad-answer") }
                guard let plain = LinkCrypto.open(key: key, aad: "sent|\(id)|\(m)", wire: answer.body),
                      let res = Self.jsonObject(plain) else { throw LinkFailure(code: "bad-answer") }
                if (res["ok"] as? Bool) != true {
                    switch res["e"] as? String {
                    case "big": throw LinkFailure(code: "too-big")
                    case "disk": throw LinkFailure(code: "disk")
                    default: throw LinkFailure(code: "refused")
                    }
                }
                return defaults.string(forKey: Key.pcName) ?? "PC"
            } catch let failure as LinkFailure {
                if failure.code != "not-found" { throw failure }
                lastError = failure
            } catch {
                lastError = LinkFailure(code: "not-found")
            }
        }
        throw lastError
    }

    // MARK: - PC → iPhone

    /// Pregunta a la PC si tiene algo para este iPhone (uno a uno, hasta que no quede nada). Devuelve cuántas cosas llegaron.
    @discardableResult
    func pull(force: Bool) async throws -> Int {
        guard let id = pairedId, let key = storedKey else { return 0 }
        if !force && Date() < nextAt { return 0 }
        var got = 0
        var acks: [String] = []
        do {
            let peer = try await locate(scanToo: force)
            for _ in 0..<20 {
                let m = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                let req: [String: Any] = ["t": Self.nowMs(), "m": m, "ack": acks]
                let wire = try LinkCrypto.seal(key: key, aad: "pull|\(id)", plain: try Self.jsonData(req))
                let answer = try await Self.request(peer, "POST", "/pull?id=\(id)", body: wire, timeout: 60)
                if answer.status == 401 {
                    clearPairing()
                    throw LinkFailure(code: "not-paired")
                }
                guard answer.status == 200 else { throw LinkFailure(code: "bad-answer") }
                guard let plain = LinkCrypto.open(key: key, aad: "item|\(id)|\(m)", wire: answer.body),
                      let framed = LinkCrypto.unframe(plain) else { throw LinkFailure(code: "bad-answer") }
                let h = framed.header
                if h["i"] == nil || h["i"] is NSNull { break }
                guard let item = h["i"] as? String else { throw LinkFailure(code: "bad-answer") }
                acks.append(item)
                var seen = defaults.stringArray(forKey: Key.seen) ?? []
                if !seen.contains(item) {
                    receive(kind: (h["k"] as? String) ?? "text", name: (h["name"] as? String) ?? "", data: framed.data)
                    seen.append(item)
                    defaults.set(Array(seen.suffix(200)), forKey: Key.seen)
                    got += 1
                }
                if (h["more"] as? Bool) != true {
                    // la última todavía necesita su acuse, o la PC la mandaría otra vez la próxima vez
                    let m2 = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                    let req2: [String: Any] = ["t": Self.nowMs(), "m": m2, "ack": acks]
                    if let wire2 = try? LinkCrypto.seal(key: key, aad: "pull|\(id)", plain: try Self.jsonData(req2)) {
                        _ = try? await Self.request(peer, "POST", "/pull?id=\(id)", body: wire2, timeout: 60)
                    }
                    break
                }
            }
            backoff = 0
            nextAt = .distantPast
        } catch {
            backoff = backoff == 0 ? 45 : min(max(backoff * 2, 45), 600)
            nextAt = Date().addingTimeInterval(backoff)
            if let failure = error as? LinkFailure, failure.code != "not-found" { throw failure }
            if force { throw LinkFailure(code: "not-found") }
        }
        if got > 0 {
            NotificationCenter.default.post(name: .capriLinkChanged, object: nil)
        }
        return got
    }

    /// Un sondeo cada ~45 s mientras la app está abierta y el iPhone está en Wi-Fi. En segundo plano iOS detiene el reloj.
    func startPolling() {
        guard pollTask == nil else { return }
        pollTask = Task {
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 45_000_000_000)
                if Task.isCancelled { break }
                await LinkClient.shared.pollOnce()
            }
        }
    }

    private func pollOnce() async {
        guard isPaired, Self.wifiAddress() != nil else { return }
        let active = await MainActor.run { UIApplication.shared.applicationState == .active }
        guard active else { return }
        _ = try? await pull(force: false)
    }

    // MARK: - Lo que llega

    private func receive(kind: String, name: String, data: Data) {
        // «call» es la alerta de llamada que va a la PC: nunca viene de la PC, nada que mostrar
        if kind == "call" { return }
        let from = defaults.string(forKey: Key.pcName) ?? "PC"
        if kind == "file" {
            guard data.count <= Self.maxItem else { return }
            let safe = LinkCrypto.safeName(name)
            guard let saved = try? Self.saveFile(name: safe, data: data) else { return }
            append(LinkInboxItem(id: UUID().uuidString, at: Self.nowMs(), from: from, kind: "file", name: saved, text: ""))
            CapriBridge.shared.emit("link:received", ["from": from, "k": "file", "name": saved])
            return
        }
        let full = String(decoding: data.prefix(Self.maxText), as: UTF8.self)
        // las listas que la PC le manda al teléfono: la página las aplica en silencio, no se anuncian
        if kind != "file", full.hasPrefix("capri-lists/1\n") {
            CapriBridge.shared.emit("link:received", ["from": from, "k": "lists", "text": full])
            return
        }
        let isLink = (full.hasPrefix("http://") || full.hasPrefix("https://"))
            && !full.contains(where: { $0.isWhitespace })
            && full.count <= 4000
        let shown = isLink ? "link" : "text"
        append(LinkInboxItem(id: UUID().uuidString, at: Self.nowMs(), from: from, kind: shown, name: "", text: full))
        CapriBridge.shared.emit("link:received", ["from": from, "k": shown, "text": String(full.prefix(300))])
    }

    /// Lo recibido, lo más nuevo primero.
    func inbox() -> [LinkInboxItem] {
        guard let url = Self.inboxURL(), let data = try? Data(contentsOf: url) else { return [] }
        return (try? JSONDecoder().decode([LinkInboxItem].self, from: data)) ?? []
    }

    /// Quita un elemento de la lista (el archivo, si lo hay, se queda en Documentos › Capri).
    func removeFromInbox(_ id: String) {
        let kept = inbox().filter { $0.id != id }
        save(kept)
    }

    private func append(_ item: LinkInboxItem) {
        var all = inbox()
        all.insert(item, at: 0)
        save(Array(all.prefix(100)))
    }

    private func save(_ items: [LinkInboxItem]) {
        if let url = Self.inboxURL(), let data = try? JSONEncoder().encode(items) {
            try? data.write(to: url, options: .atomic)
        }
        NotificationCenter.default.post(name: .capriLinkChanged, object: nil)
    }

    private static func inboxURL() -> URL? {
        guard let dir = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else {
            return nil
        }
        return dir.appendingPathComponent("capri-link-inbox.json")
    }

    /// Documentos › Capri: donde quedan los archivos que llegan (visibles en la app Archivos si la app lo permite).
    static func folderURL() -> URL? {
        guard let documents = try? FileManager.default.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else {
            return nil
        }
        let dir = documents.appendingPathComponent("Capri", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    /// Guarda con el nombre limpio; si ya existe, «nombre (2).ext», como en Android. Devuelve el nombre final.
    private static func saveFile(name: String, data: Data) throws -> String {
        guard let dir = folderURL() else { throw LinkFailure(code: "disk") }
        var index = 1
        var target = dir.appendingPathComponent(name)
        while FileManager.default.fileExists(atPath: target.path) && index < 1000 {
            index += 1
            target = dir.appendingPathComponent(LinkCrypto.numbered(name, index))
        }
        try data.write(to: target, options: .atomic)
        return target.lastPathComponent
    }

    // MARK: - La red

    /// Busca la PC vinculada: primero donde estaba, luego en el Wi-Fi (si [scanToo]).
    private func locate(scanToo: Bool) async throws -> Peer {
        guard let id = pairedId, let key = storedKey else { throw LinkFailure(code: "not-paired") }
        if let host = defaults.string(forKey: Key.ip) {
            let saved = defaults.integer(forKey: Key.port)
            let peer = Peer(host: host, port: saved > 0 ? saved : Self.ports[0])
            if await Self.isMine(peer, id: id, key: key) { return peer }
        }
        guard scanToo else { throw LinkFailure(code: "not-found") }
        guard let found = await Self.scan(for: .mine(id: id, key: key)) else { throw LinkFailure(code: "not-found") }
        defaults.set(found.host, forKey: Key.ip)
        defaults.set(found.port, forKey: Key.port)
        return found
    }

    /// ¿Responde en [peer] una PC que tiene nuestra llave? (/hello con etiqueta).
    private static func isMine(_ peer: Peer, id: String, key: Data) async -> Bool {
        let nonce = LinkCrypto.hex(LinkCrypto.randomBytes(8))
        guard let object = await hello(peer, id: id, nonce: nonce, timeout: 1.5) else { return false }
        return (object["tag"] as? String) == LinkCrypto.helloTag(key: key, nonce: nonce)
    }

    /// /hello: «aquí hay un Capri». nil si no responde o no es Capri.
    private static func hello(_ peer: Peer, id: String?, nonce: String, timeout: TimeInterval) async -> [String: Any]? {
        var query = "n=\(nonce)"
        if let id { query += "&id=\(id)" }
        guard let answer = try? await request(peer, "GET", "/hello?\(query)", body: nil, timeout: timeout),
              answer.status == 200,
              let object = jsonObject(answer.body),
              (object["app"] as? String) == "capri-link" else { return nil }
        return object
    }

    /// Busca una PC de Capri en la /24 del Wi-Fi, en los puertos 47631–47635, en lotes en paralelo. Lo primero que acepta [mode].
    private static func scan(for mode: ScanMode) async -> Peer? {
        guard let own = wifiAddress() else { return nil }
        let jobs = neighbourHosts(own).flatMap { host in Self.ports.map { Peer(host: host, port: $0) } }
        for start in stride(from: 0, to: jobs.count, by: Self.scanBatch) {
            let batch = Array(jobs[start..<min(start + Self.scanBatch, jobs.count)])
            let hit: Peer? = await withTaskGroup(of: Peer?.self) { group in
                for peer in batch {
                    group.addTask {
                        let nonce = LinkCrypto.hex(LinkCrypto.randomBytes(8))
                        guard let object = await Self.hello(peer, id: nil, nonce: nonce, timeout: 0.6) else { return nil }
                        switch mode {
                        case .pairing:
                            return (object["pair"] as? Bool) == true ? peer : nil
                        case .mine(let id, let key):
                            return await Self.isMine(peer, id: id, key: key) ? peer : nil
                        }
                    }
                }
                for await result in group {
                    if let result {
                        group.cancelAll()
                        return result
                    }
                }
                return nil
            }
            if let hit { return hit }
        }
        return nil
    }

    /// Las direcciones de la /24 del Wi-Fi, la más cercana a la nuestra primero (como Link.kt).
    private static func neighbourHosts(_ own: String) -> [String] {
        let parts = own.split(separator: ".").map(String.init)
        guard parts.count == 4, let mine = Int(parts[3]) else { return [] }
        let base = parts[0..<3].joined(separator: ".")
        return (1...254)
            .filter { $0 != mine }
            .sorted { abs($0 - mine) < abs($1 - mine) }
            .map { "\(base).\($0)" }
    }

    /// La IPv4 del Wi-Fi (la interfaz en0 del iPhone), o nil si no hay Wi-Fi.
    static func wifiAddress() -> String? {
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list) == 0, let first = list else { return nil }
        defer { freeifaddrs(list) }
        var cursor: UnsafeMutablePointer<ifaddrs>? = first
        while let entry = cursor {
            let info = entry.pointee
            if let addr = info.ifa_addr, addr.pointee.sa_family == sa_family_t(AF_INET), String(cString: info.ifa_name) == "en0" {
                var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                if getnameinfo(addr, socklen_t(MemoryLayout<sockaddr_in>.size), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 {
                    return String(cString: host)
                }
            }
            cursor = info.ifa_next
        }
        return nil
    }

    /// Una petición HTTP/1.1 a la PC (sin Origin: las páginas web no pasan).
    private static func request(_ peer: Peer, _ method: String, _ path: String, body: Data?, timeout: TimeInterval) async throws -> Answer {
        guard let url = URL(string: "http://\(peer.host):\(peer.port)\(path)") else { throw LinkFailure(code: "bad-answer") }
        var req = URLRequest(url: url, timeoutInterval: timeout)
        req.httpMethod = method
        req.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        req.httpBody = body
        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw LinkFailure(code: "bad-answer") }
        return Answer(status: http.statusCode, body: data)
    }

    // MARK: - Utilidades

    static func nowMs() -> Int {
        Int(Date().timeIntervalSince1970 * 1000)
    }

    private static func jsonObject(_ data: Data) -> [String: Any]? {
        (try? JSONSerialization.jsonObject(with: data, options: [])) as? [String: Any]
    }

    private static func jsonData(_ object: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: object, options: [])
    }
}
