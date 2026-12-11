import AuthenticationServices
import CryptoKit
import Foundation
import UIKit

/// Un fallo de Spotify con el mismo código que Spotify.kt («connect», «account», «scope», «premium», «device», «rate»…).
struct SpotifyError: Error {
    let code: String
}

/// Spotify (Spotify.kt): la API web con PKCE. El Client ID lo pone el usuario, como en Android (la app de Spotify for
/// Developers); no hay ninguno en el repo. El token de actualización se guarda sellado con la clave de BridgeStorage.
@MainActor
enum SpotifyClient {
    static let accountBase = "https://accounts.spotify.com"
    static let apiBase = "https://api.spotify.com/v1"
    /// La dirección que hay que registrar en el panel de Spotify (como en Android).
    static let redirect = "capri://spotify-callback"
    static let scope = "user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative user-library-read"

    private static let defaults = UserDefaults.standard
    private static var accessToken: (value: String, expires: Date)?
    private static var lastIssue = ""
    private static let formSafe = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-._~"))

    static var connected: Bool {
        defaults.string(forKey: "spotify.refresh") != nil
    }

    /// Lo que lee la página (spotify-status): conectado, en curso, el Client ID, el último error, y si tiene las listas.
    static func status() -> [String: Any] {
        let granted = (defaults.string(forKey: "spotify.scope") ?? "").split(separator: " ").map(String.init)
        let needed = scope.split(separator: " ").map(String.init)
        return [
            "connected": connected,
            "pending": AuthAnchor.running != nil,
            "client": defaults.string(forKey: "spotify.client") ?? "",
            "error": lastIssue,
            "redirect": redirect,
            "lists": connected && needed.allSatisfy { granted.contains($0) },
        ]
    }

    /// Autoriza la app con Spotify (ASWebAuthenticationSession, PKCE como en Spotify.connect).
    static func connect(clientID: String) async throws {
        let client = clientID.trimmingCharacters(in: .whitespacesAndNewlines)
        guard client.range(of: "^[a-fA-F0-9]{32}$", options: .regularExpression) != nil else {
            throw SpotifyError(code: "client")
        }
        lastIssue = ""
        let state = randomKey()
        let verifier = randomKey()
        let challenge = base64url(Data(SHA256.hash(data: Data(verifier.utf8))))

        var components = URLComponents(string: "\(accountBase)/authorize")
        components?.queryItems = [
            URLQueryItem(name: "client_id", value: client),
            URLQueryItem(name: "response_type", value: "code"),
            URLQueryItem(name: "redirect_uri", value: redirect),
            URLQueryItem(name: "scope", value: scope),
            URLQueryItem(name: "state", value: state),
            URLQueryItem(name: "code_challenge_method", value: "S256"),
            URLQueryItem(name: "code_challenge", value: challenge),
        ]
        guard let url = components?.url else { throw SpotifyError(code: "connect") }

        let callback: URL = try await withCheckedThrowingContinuation { continuation in
            let auth = ASWebAuthenticationSession(url: url, callbackURLScheme: "capri") { callbackURL, error in
                AuthAnchor.running = nil
                if let callbackURL {
                    continuation.resume(returning: callbackURL)
                } else {
                    let canceled = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                    continuation.resume(throwing: SpotifyError(code: canceled ? "denied" : "connection"))
                }
            }
            auth.presentationContextProvider = AuthAnchor.shared
            auth.prefersEphemeralWebBrowserSession = false
            AuthAnchor.running = auth
            if !auth.start() {
                AuthAnchor.running = nil
                continuation.resume(throwing: SpotifyError(code: "connect"))
            }
        }

        let query = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        func item(_ name: String) -> String? {
            query.first { $0.name == name }?.value
        }
        guard item("state") == state else {
            lastIssue = "connect"
            throw SpotifyError(code: "connect")
        }
        guard let code = item("code") else {
            lastIssue = "denied"
            throw SpotifyError(code: "denied")
        }
        do {
            let reply = try await exchange([
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect,
                "client_id": client,
                "code_verifier": verifier,
            ])
            try keep(client: client, reply: reply, previous: "")
        } catch let error as SpotifyError {
            lastIssue = error.code
            throw error
        }
    }

    /// Olvida la cuenta: el token, el Client ID y el dispositivo elegido.
    static func disconnect() {
        AuthAnchor.running = nil
        lastIssue = ""
        accessToken = nil
        for key in ["spotify.client", "spotify.refresh", "spotify.scope", "spotify.device"] {
            defaults.removeObject(forKey: key)
        }
    }

    // MARK: - Búsqueda y listas

    static func search(_ query: String) async throws -> [[String: Any]] {
        let term = String(query.trimmingCharacters(in: .whitespacesAndNewlines).prefix(200))
        if term.isEmpty { return [] }
        let encoded = term.addingPercentEncoding(withAllowedCharacters: formSafe) ?? ""
        let json = try await api("/search?type=track&limit=10&q=\(encoded)")
        let tracks = json["tracks"] as? [String: Any]
        let items = tracks?["items"] as? [[String: Any]] ?? []
        return items.compactMap { (item: [String: Any]) -> [String: Any]? in
            let id = item["id"] as? String ?? ""
            if id.isEmpty || (item["is_local"] as? Bool) == true { return nil }
            if let playable = item["is_playable"] as? Bool, !playable { return nil }
            return track(item)
        }
    }

    static func playlists() async throws -> [[String: Any]] {
        var result: [[String: Any]] = []
        var path: String? = "/me/playlists?limit=50"
        var pages = 0
        while let current = path, pages < 4 {
            pages += 1
            let page = try await api(current)
            for playlist in page["items"] as? [[String: Any]] ?? [] {
                var total = 0
                if let tracks = playlist["tracks"] as? [String: Any], let count = tracks["total"] as? NSNumber {
                    total = count.intValue
                }
                result.append([
                    "id": playlist["id"] as? String ?? "",
                    "name": playlist["name"] as? String ?? "",
                    "image": cover(playlist["images"] as? [[String: Any]] ?? []),
                    "total": total,
                ])
            }
            let next = page["next"] as? String ?? ""
            path = next.hasPrefix(apiBase + "/") ? String(next.dropFirst(apiBase.count)) : nil
        }
        return result
    }

    /// «library» son tus canciones que te gustan; si no, el id de una lista.
    static func listTracks(_ list: String) async throws -> [[String: Any]] {
        if list == "library" {
            let json = try await api("/me/tracks?limit=50")
            return (json["items"] as? [[String: Any]] ?? []).compactMap { (row: [String: Any]) -> [String: Any]? in
                guard let item = row["track"] as? [String: Any], !((item["id"] as? String) ?? "").isEmpty else { return nil }
                return track(item)
            }
        }
        guard isSpotifyID(list) else { throw SpotifyError(code: "track") }
        let json: [String: Any]
        do {
            json = try await api("/playlists/\(list)/tracks?limit=100")
        } catch {
            json = try await api("/playlists/\(list)/items?limit=100")
        }
        return (json["items"] as? [[String: Any]] ?? []).compactMap { (row: [String: Any]) -> [String: Any]? in
            guard let item = (row["track"] as? [String: Any]) ?? (row["item"] as? [String: Any]) else { return nil }
            if ((item["id"] as? String) ?? "").isEmpty || (item["is_local"] as? Bool) == true { return nil }
            return track(item)
        }
    }

    // MARK: - Reproducción

    /// Pone una canción (dentro de su lista, si la elegiste de una) en el dispositivo de Capri.
    static func playTrack(_ id: String, list: String = "") async throws {
        guard isSpotifyID(id) else { throw SpotifyError(code: "track") }
        var body: [String: Any] = [:]
        if isSpotifyID(list) {
            body["context_uri"] = "spotify:playlist:\(list)"
            body["offset"] = ["uri": "spotify:track:\(id)"]
        } else {
            body["uris"] = ["spotify:track:\(id)"]
        }
        try await withDevice { device in
            _ = try await api("/me/player/play?device_id=\(device)", method: "PUT", body: body)
        }
    }

    static func state() async throws -> [String: Any] {
        let player = try await api("/me/player")
        guard let item = player["item"] as? [String: Any] else { return [:] }
        var out = track(item)
        out["playing"] = player["is_playing"] as? Bool ?? false
        out["position"] = (player["progress_ms"] as? NSNumber)?.intValue ?? 0
        return out
    }

    static func control(_ action: String, ms: Int = 0) async throws {
        switch action {
        case "play":
            try await withDevice { device in
                _ = try await api("/me/player/play?device_id=\(device)", method: "PUT")
            }
        case "pause":
            try await withDevice { device in
                _ = try await api("/me/player/pause?device_id=\(device)", method: "PUT")
            }
        case "next", "previous":
            try await withDevice { device in
                _ = try await api("/me/player/\(action)?device_id=\(device)", method: "POST")
            }
        case "seek":
            _ = try await api("/me/player/seek?position_ms=\(max(0, ms))", method: "PUT")
        case "rewind":
            let now = try await state()
            let position = (now["position"] as? Int) ?? 0
            try await control("seek", ms: max(0, position - 10_000))
        case "toggle":
            let now = try await state()
            let playing = (now["playing"] as? Bool) ?? false
            try await control(playing ? "pause" : "play")
        default:
            throw SpotifyError(code: "action")
        }
    }

    /// Los dispositivos de la cuenta, el de este teléfono primero: { id, name, type, active, mine, chosen }.
    static func devices() async throws -> [[String: Any]] {
        let chosen = defaults.string(forKey: "spotify.device")
        let myName = UIDevice.current.name.lowercased()
        var rows: [[String: Any]] = []
        for row in try await deviceRows() {
            let name = row["name"] as? String ?? ""
            let type = row["type"] as? String ?? ""
            let id = row["id"] as? String ?? ""
            let phone = isPhone(type) && isSameDevice(name, myName)
            let picked = chosen == id || (chosen == nil && phone)
            rows.append([
                "id": id,
                "name": name,
                "type": type,
                "active": row["is_active"] as? Bool ?? false,
                "mine": phone,
                "chosen": picked,
            ])
        }
        return rows.sorted { (a: [String: Any], b: [String: Any]) -> Bool in
            (a["mine"] as? Bool ?? false) && !(b["mine"] as? Bool ?? false)
        }
    }

    /// Lleva la reproducción a otro dispositivo (o de vuelta a este teléfono, con "").
    static func transfer(_ id: String) async throws {
        if id.isEmpty {
            defaults.removeObject(forKey: "spotify.device")
            return
        }
        guard id.range(of: "^[a-zA-Z0-9]{10,60}$", options: .regularExpression) != nil else {
            throw SpotifyError(code: "device")
        }
        defaults.set(id, forKey: "spotify.device")
        _ = try await api("/me/player", method: "PUT", body: ["device_ids": [id], "play": true])
    }

    // MARK: - Dispositivo de Capri

    /// Corre `call` con el dispositivo de este teléfono; si el id se fue (404), lo busca otra vez una vez.
    private static func withDevice(_ call: (String) async throws -> Void) async throws {
        let device = try await target()
        do {
            try await call(device)
        } catch let error as SpotifyError where error.code == "device" {
            defaults.removeObject(forKey: "spotify.device")
            try await call(try await target())
        }
    }

    /// El dispositivo elegido, o este teléfono (por su nombre). Si Spotify no está abierto, se abre y se espera.
    private static func target() async throws -> String {
        if let chosen = defaults.string(forKey: "spotify.device") {
            if try await deviceRows().contains(where: { ($0["id"] as? String) == chosen }) {
                return chosen
            }
            defaults.removeObject(forKey: "spotify.device")
        }
        let myName = UIDevice.current.name.lowercased()
        var opened = false
        for attempt in 0..<20 {
            let rows = try await deviceRows()
            let phones = rows.filter { isPhone($0["type"] as? String ?? "") }
            var pick: String?
            for row in phones where isSameDevice(row["name"] as? String ?? "", myName) {
                pick = row["id"] as? String
                break
            }
            if pick == nil, phones.count == 1 {
                pick = phones[0]["id"] as? String
            }
            if let pick, !pick.isEmpty {
                return pick
            }
            if !opened {
                opened = true
                if let spotify = URL(string: "spotify://") {
                    UIApplication.shared.open(spotify, options: [:], completionHandler: nil)
                }
            }
            if attempt < 19 {
                try await Task.sleep(nanoseconds: 700_000_000)
            }
        }
        throw SpotifyError(code: "device")
    }

    private static func deviceRows() async throws -> [[String: Any]] {
        let json = try await api("/me/player/devices")
        return (json["devices"] as? [[String: Any]] ?? []).filter { ($0["is_restricted"] as? Bool) != true }
    }

    private static func isPhone(_ type: String) -> Bool {
        type == "Smartphone" || type == "Tablet"
    }

    /// El nombre del dispositivo de Spotify es el del teléfono (o contiene su modelo).
    private static func isSameDevice(_ name: String, _ mine: String) -> Bool {
        let lower = name.lowercased()
        guard !lower.isEmpty, !mine.isEmpty else { return false }
        return mine.contains(lower) || lower.contains(mine)
    }

    // MARK: - Red y tokens

    private static func track(_ item: [String: Any]) -> [String: Any] {
        let id = item["id"] as? String ?? ""
        let artists = (item["artists"] as? [[String: Any]] ?? []).compactMap { $0["name"] as? String }
        let album = item["album"] as? [String: Any]
        return [
            "id": id,
            "title": item["name"] as? String ?? "",
            "artist": artists.joined(separator: ", "),
            "duration": (item["duration_ms"] as? NSNumber)?.intValue ?? 0,
            "image": cover(album?["images"] as? [[String: Any]] ?? []),
            "url": "https://open.spotify.com/track/\(id)",
        ]
    }

    /// Una portada de tamaño medio, solo de los servidores de Spotify (https).
    private static func cover(_ images: [[String: Any]]) -> String {
        guard !images.isEmpty else { return "" }
        let pick = images[images.count > 1 ? 1 : 0]
        let url = pick["url"] as? String ?? ""
        return url.hasPrefix("https://") ? url : ""
    }

    private static func isSpotifyID(_ text: String) -> Bool {
        text.range(of: "^[a-zA-Z0-9]{22}$", options: .regularExpression) != nil
    }

    private static func keep(client: String, reply: [String: Any], previous: String) throws {
        let issued = reply["refresh_token"] as? String ?? ""
        let refresh = issued.isEmpty ? previous : issued
        guard let access = reply["access_token"] as? String, !access.isEmpty, !refresh.isEmpty else {
            throw SpotifyError(code: "account")
        }
        if refresh != previous || !connected {
            defaults.set(client, forKey: "spotify.client")
            defaults.set(try BridgeStorage.seal(refresh), forKey: "spotify.refresh")
        }
        if let granted = reply["scope"] as? String, !granted.isEmpty {
            defaults.set(granted, forKey: "spotify.scope")
        }
        let seconds = (reply["expires_in"] as? NSNumber)?.doubleValue ?? 3600
        accessToken = (access, Date().addingTimeInterval(max(30, seconds - 45)))
    }

    /// Un token de acceso vigente (lo renueva con el token de actualización si hace falta).
    private static func access() async throws -> String {
        if let token = accessToken, token.expires > Date() {
            return token.value
        }
        guard let client = defaults.string(forKey: "spotify.client"),
              let sealed = defaults.string(forKey: "spotify.refresh") else {
            throw SpotifyError(code: "connect")
        }
        let refresh = BridgeStorage.open(sealed)
        guard !refresh.isEmpty else { throw SpotifyError(code: "connect") }
        let reply = try await exchange(["grant_type": "refresh_token", "refresh_token": refresh, "client_id": client])
        try keep(client: client, reply: reply, previous: refresh)
        guard let token = accessToken else { throw SpotifyError(code: "connect") }
        return token.value
    }

    private static func exchange(_ form: [String: String]) async throws -> [String: Any] {
        guard let url = URL(string: "\(accountBase)/api/token") else { throw SpotifyError(code: "connection") }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let pairs = form.map { "\(encode($0.key))=\(encode($0.value))" }.sorted()
        request.httpBody = pairs.joined(separator: "&").data(using: .utf8)
        do {
            return try await send(request)
        } catch let error as SpotifyError where ["denied", "rate", "account"].contains(error.code) {
            throw error
        } catch {
            throw SpotifyError(code: "connection")
        }
    }

    private static func api(_ path: String, method: String = "GET", body: Any? = nil) async throws -> [String: Any] {
        let token = try await access()
        guard let url = URL(string: apiBase + path) else { throw SpotifyError(code: "connection") }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body, options: [])
        }
        return try await send(request)
    }

    /// Una petición con los mismos códigos de error que Spotify.request en Android.
    private static func send(_ original: URLRequest) async throws -> [String: Any] {
        var request = original
        request.timeoutInterval = 12
        let result: (Data, URLResponse)
        do {
            result = try await URLSession.shared.data(for: request)
        } catch {
            throw SpotifyError(code: "connection")
        }
        let code = (result.1 as? HTTPURLResponse)?.statusCode ?? 0
        switch code {
        case 204:
            return [:]
        case 200...299:
            return (try? JSONSerialization.jsonObject(with: result.0)) as? [String: Any] ?? [:]
        case 401:
            throw SpotifyError(code: "account")
        case 403:
            let text = String(decoding: result.0, as: UTF8.self).lowercased()
            throw SpotifyError(code: text.contains("scope") ? "scope" : "premium")
        case 404:
            throw SpotifyError(code: "device")
        case 429:
            throw SpotifyError(code: "rate")
        default:
            throw SpotifyError(code: "HTTP \(code)")
        }
    }

    private static func encode(_ text: String) -> String {
        text.addingPercentEncoding(withAllowedCharacters: formSafe) ?? ""
    }

    private static func randomKey() -> String {
        base64url(Data((0..<32).map { _ in UInt8.random(in: 0...255) }))
    }

    private static func base64url(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}

/// Dónde aparece la hoja de autorización de Spotify (la ventana principal).
final class AuthAnchor: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = AuthAnchor()
    /// La sesión de autorización en curso (se guarda para que no se cierre antes de tiempo).
    static var running: ASWebAuthenticationSession?

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }
            return windows.first { $0.isKeyWindow } ?? ASPresentationAnchor()
        }
    }
}
