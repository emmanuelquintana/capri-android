import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// (1.17) Cuenta de Capri y su copia en la nube, por las APIs web REST de Firebase (sin SDK, como Account.kt de Android):
/// correo y contraseña, token, y los documentos users/{uid}/data/backup, data/private y data/vault en Firestore.
/// URLs, cabeceras, cuerpos, nombres y tipos de campo son los de Android: lo que escribe un lado lo lee el otro.
/// Sin estado propio: la sesión (`FirebaseSession`) la guarda y la persiste quien llama (en la app, el llavero).
/// Las llamadas con sesión reciben `inout` para que el token renovado no se pierda.

/// Lo que hace la red. En la app va `FirebaseURLTransport`; en las pruebas, un URLProtocol falso.
public protocol HTTPTransport {
    func perform(_ request: URLRequest) async throws -> (Data, HTTPURLResponse)
}

public struct FirebaseURLTransport: HTTPTransport {
    public let session: URLSession

    public init(session: URLSession = .shared) {
        self.session = session
    }

    public func perform(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let result: (Data, URLResponse)
        do {
            result = try await session.data(for: request)
        } catch {
            throw FirebaseError.network
        }
        guard let http = result.1 as? HTTPURLResponse else { throw FirebaseError.network }
        return (result.0, http)
    }
}

/// Por qué falló una llamada. Mismos casos que Account.kt (account_err_*).
public enum FirebaseError: Error, Equatable {
    /// 429: la cuota diaria del servidor. La copia se queda en el teléfono y se intenta más tarde.
    case quota
    /// 404: no hay documento (o no hay cuenta).
    case notFound
    case emailExists
    case weakPassword
    case invalidEmail
    case tooManyAttempts
    /// Correo o contraseña equivocados.
    case wrongCredentials
    /// La sesión caducó o hace falta entrar de nuevo.
    case signInAgain
    /// Sin conexión, o la respuesta no llegó.
    case network
    /// Cualquier otra cosa del servidor.
    case other
}

/// Una cuenta abierta: quién es, el token para pedir cosas (dura una hora) y el token para renovarlo.
public struct FirebaseSession: Equatable {
    public var uid: String
    public var email: String
    public var refreshToken: String
    public var idToken: String
    /// Hasta cuándo sirve el token (un par de minutos antes de que caduque de verdad).
    public var idUntil: Date

    public init(uid: String, email: String, refreshToken: String, idToken: String, idUntil: Date) {
        self.uid = uid
        self.email = email
        self.refreshToken = refreshToken
        self.idToken = idToken
        self.idUntil = idUntil
    }
}

/// Los tres documentos de la cuenta (users/{uid}/data/<nombre>).
public enum CloudDocument: String {
    /// La copia normal (o el resguardo cuando la cuenta es privada).
    case backup
    /// La copia privada cifrada (CP1).
    case privateCopy = "private"
    /// Las claves de IA guardadas con un secreto (cv1).
    case vault
}

/// Lo que se lee de un documento de copia (backup o private): los bytes, cuándo se guardó y desde qué aparato.
public struct CloudRecord: Equatable {
    public let bytes: Data
    public let at: Int64
    public let device: String
}

/// Campos de Firestore para escribir los documentos, con los mismos nombres y tipos que Account.kt.
public enum CloudFields {
    static let deviceLimit = 40
    static let stubDevice = "Capri (cuenta privada)"

    /// Documento data/backup: bytes gzip, «at» (ms), aparato y, si lo pidió la persona, «manual».
    public static func plain(bytes: Data, at: Int64, device: String, manual: Bool) -> [String: Any] {
        var fields = copyFields(bytes: bytes, at: at, device: device)
        if manual { fields["manual"] = ["booleanValue": true] }
        return fields
    }

    /// Documento data/private: bytes CP1, y «alg» = "cp1".
    public static func privateCopy(bytes: Data, at: Int64, device: String, manual: Bool) -> [String: Any] {
        var fields = copyFields(bytes: bytes, at: at, device: device)
        fields["alg"] = ["stringValue": "cp1"]
        if manual { fields["manual"] = ["booleanValue": true] }
        return fields
    }

    /// El resguardo que queda en data/backup cuando la cuenta es privada: bytes de una copia vacía, «at» = 1.
    public static func stub(bytes: Data) -> [String: Any] {
        var fields = copyFields(bytes: bytes, at: 1, device: stubDevice)
        fields["manual"] = ["booleanValue": true]
        return fields
    }

    /// Documento data/vault: el bloque cv1 (siempre «manual»).
    public static func vault(blob: String, at: Int64, device: String) -> [String: Any] {
        [
            "blob": ["stringValue": blob],
            "at": ["integerValue": String(at)],
            "device": ["stringValue": String(device.prefix(deviceLimit))],
            "manual": ["booleanValue": true],
        ]
    }

    private static func copyFields(bytes: Data, at: Int64, device: String) -> [String: Any] {
        [
            "data": ["bytesValue": bytes.base64EncodedString()], // base64 estándar con relleno, como Base64.NO_WRAP
            "at": ["integerValue": String(at)],
            "device": ["stringValue": String(device.prefix(deviceLimit))],
        ]
    }
}

public final class FirebaseRest {
    /// Clave web de Firebase: un id del proyecto, no un secreto (igual que en Account.kt).
    public static let webKey = "AIzaSyApnCohQfyYjhqDBvXxg1TE34uH7DZe4MM"
    public static let projectId = "project-capricorn-5d029"
    static let authBase = "https://identitytoolkit.googleapis.com/v1/accounts"
    static let tokenURL = "https://securetoken.googleapis.com/v1/token"
    static let documentsBase = "https://firestore.googleapis.com/v1/projects/\(projectId)/databases/(default)/documents/users"
    /// Cuánto antes de caducar se renueva el token (como Account.kt: 2 minutos).
    static let renewMargin: TimeInterval = 120

    private let transport: HTTPTransport
    private let clock: () -> Date

    public init(transport: HTTPTransport = FirebaseURLTransport(), clock: @escaping () -> Date = { Date() }) {
        self.transport = transport
        self.clock = clock
    }

    // MARK: - Cuenta

    /// Crea la cuenta con correo y contraseña.
    public func signUp(email: String, password: String) async throws -> FirebaseSession {
        try await authenticate("signUp", email: email, password: password)
    }

    /// Entra con correo y contraseña.
    public func signIn(email: String, password: String) async throws -> FirebaseSession {
        try await authenticate("signInWithPassword", email: email, password: password)
    }

    /// «Olvidé mi contraseña»: Firebase manda un enlace para poner una nueva.
    public func sendPasswordReset(email: String) async throws {
        let body: [String: Any] = ["requestType": "PASSWORD_RESET", "email": email.trimmingCharacters(in: .whitespacesAndNewlines)]
        _ = try await send(try request("POST", try url("\(FirebaseRest.authBase):sendOobCode?key=\(FirebaseRest.webKey)"), body: body))
    }

    /// Un token que sirve: el mismo si todavía vale, o uno nuevo con el token de renovación.
    public func freshIdToken(_ session: FirebaseSession) async throws -> FirebaseSession {
        if clock() < session.idUntil && !session.idToken.isEmpty { return session }
        guard !session.refreshToken.isEmpty else { throw FirebaseError.signInAgain }
        let form = "grant_type=refresh_token&refresh_token=\(FirebaseRest.formEncode(session.refreshToken))"
        var req = try request("POST", try url("\(FirebaseRest.tokenURL)?key=\(FirebaseRest.webKey)"))
        req.setValue("application/x-www-form-urlencoded; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = Data(form.utf8)
        let r = try await send(req)
        guard let idToken = r["id_token"] as? String, !idToken.isEmpty else { throw FirebaseError.signInAgain }
        var fresh = session
        fresh.idToken = idToken
        fresh.idUntil = clock().addingTimeInterval(FirebaseRest.seconds(r["expires_in"]) - FirebaseRest.renewMargin)
        if let refresh = r["refresh_token"] as? String, !refresh.isEmpty { fresh.refreshToken = refresh }
        return fresh
    }

    /// Borra la copia de la nube (backup, vault y private) y después la cuenta, como Account.delete de Android.
    /// La copia normal es obligatoria (un error se lanza); la de claves y la privada se intentan sin frenar.
    public func deleteAccount(session: inout FirebaseSession) async throws {
        try await deleteDocument(.backup, session: &session)
        try? await deleteDocument(.vault, session: &session)
        try? await deleteDocument(.privateCopy, session: &session)
        session = try await freshIdToken(session)
        let body: [String: Any] = ["idToken": session.idToken]
        _ = try await send(try request("POST", try url("\(FirebaseRest.authBase):delete?key=\(FirebaseRest.webKey)"), body: body))
    }

    // MARK: - Firestore: documentos

    /// Los campos de un documento, o nil si no existe (404).
    public func getFields(_ document: CloudDocument, session: inout FirebaseSession) async throws -> [String: Any]? {
        session = try await freshIdToken(session)
        do {
            let r = try await send(try request("GET", try documentURL(document, uid: session.uid), bearer: session.idToken))
            return r["fields"] as? [String: Any]
        } catch FirebaseError.notFound {
            return nil
        }
    }

    /// Escribe los campos (PATCH sin máscara: el documento queda con exactamente estos campos, como en Android).
    public func patch(_ document: CloudDocument, fields: [String: Any], session: inout FirebaseSession) async throws {
        session = try await freshIdToken(session)
        let body: [String: Any] = ["fields": fields]
        _ = try await send(try request("PATCH", try documentURL(document, uid: session.uid), body: body, bearer: session.idToken))
    }

    /// Borra un documento. Que no exista no es error.
    public func deleteDocument(_ document: CloudDocument, session: inout FirebaseSession) async throws {
        session = try await freshIdToken(session)
        do {
            _ = try await send(try request("DELETE", try documentURL(document, uid: session.uid), bearer: session.idToken))
        } catch FirebaseError.notFound {
            return
        }
    }

    /// Lo que hay en data/backup o data/private (bytes, cuándo y desde qué aparato), o nil si no hay.
    public func getRecord(_ document: CloudDocument, session: inout FirebaseSession) async throws -> CloudRecord? {
        guard let fields = try await getFields(document, session: &session) else { return nil }
        guard let base64 = (fields["data"] as? [String: Any])?["bytesValue"] as? String,
              let bytes = Data(base64Encoded: base64, options: .ignoreUnknownCharacters) else {
            return nil
        }
        return CloudRecord(bytes: bytes, at: FirebaseRest.integer(fields["at"]), device: FirebaseRest.text(fields["device"]))
    }

    /// El bloque cv1 de data/vault y cuándo se guardó, o nil si no hay.
    public func getVaultBlob(session: inout FirebaseSession) async throws -> (blob: String, at: Int64)? {
        guard let fields = try await getFields(.vault, session: &session) else { return nil }
        let blob = FirebaseRest.text(fields["blob"])
        guard !blob.isEmpty else { return nil }
        return (blob, FirebaseRest.integer(fields["at"]))
    }

    // MARK: - Ayudas

    private func authenticate(_ action: String, email: String, password: String) async throws -> FirebaseSession {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let body: [String: Any] = ["email": trimmed, "password": password, "returnSecureToken": true]
        let r = try await send(try request("POST", try url("\(FirebaseRest.authBase):\(action)?key=\(FirebaseRest.webKey)"), body: body))
        guard let uid = r["localId"] as? String, !uid.isEmpty else { throw FirebaseError.other }
        let now = clock()
        return FirebaseSession(
            uid: uid,
            email: (r["email"] as? String) ?? trimmed,
            refreshToken: (r["refreshToken"] as? String) ?? "",
            idToken: (r["idToken"] as? String) ?? "",
            idUntil: now.addingTimeInterval(FirebaseRest.seconds(r["expiresIn"]) - FirebaseRest.renewMargin)
        )
    }

    /// Manda la petición, y devuelve el JSON de la respuesta (vacío si no es un objeto). Un error HTTP se traduce a FirebaseError.
    private func send(_ request: URLRequest) async throws -> [String: Any] {
        let (data, http) = try await transport.perform(request)
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        if (200...299).contains(http.statusCode) {
            return json ?? [:]
        }
        let error = json?["error"] as? [String: Any]
        let message = (error?["message"] as? String) ?? ""
        throw FirebaseRest.failure(code: http.statusCode, message: message)
    }

    /// Lo que cada código y mensaje significa (el mismo orden y los mismos prefijos que Account.send de Android).
    static func failure(code: Int, message: String) -> FirebaseError {
        if code == 429 { return .quota }
        if code == 404 { return .notFound }
        if message.hasPrefix("EMAIL_EXISTS") { return .emailExists }
        if message.hasPrefix("WEAK_PASSWORD") { return .weakPassword }
        if message.hasPrefix("INVALID_EMAIL") || message.hasPrefix("MISSING_EMAIL") { return .invalidEmail }
        if message.hasPrefix("TOO_MANY") { return .tooManyAttempts }
        if message.hasPrefix("EMAIL_NOT_FOUND") || message.hasPrefix("INVALID_PASSWORD")
            || message.hasPrefix("INVALID_LOGIN") || message.hasPrefix("MISSING_PASSWORD") {
            return .wrongCredentials
        }
        if message.hasPrefix("TOKEN_EXPIRED") || message.hasPrefix("CREDENTIAL_TOO_OLD") || message.hasPrefix("USER_")
            || message.hasPrefix("INVALID_REFRESH") || code == 401 || code == 403 {
            return .signInAgain
        }
        return .other
    }

    private func documentURL(_ document: CloudDocument, uid: String) throws -> URL {
        // El uid va en la ruta: solo letras, números, «-» y «_» (lo de Firebase), nada que cambie la ruta.
        guard !uid.isEmpty, uid.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }) else {
            throw FirebaseError.other
        }
        return try url("\(FirebaseRest.documentsBase)/\(uid)/data/\(document.rawValue)")
    }

    private func url(_ text: String) throws -> URL {
        guard let url = URL(string: text) else { throw FirebaseError.other }
        return url
    }

    private func request(_ method: String, _ url: URL, body: [String: Any]? = nil, bearer: String? = nil) throws -> URLRequest {
        var req = URLRequest(url: url)
        req.httpMethod = method
        if let bearer {
            req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body, options: [])
        }
        return req
    }

    /// Texto de un campo de Firestore (stringValue), o vacío.
    static func text(_ field: Any?) -> String {
        ((field as? [String: Any])?["stringValue"] as? String) ?? ""
    }

    /// Número de un campo de Firestore (integerValue viene como texto), o 0.
    static func integer(_ field: Any?) -> Int64 {
        guard let value = (field as? [String: Any])?["integerValue"] else { return 0 }
        if let text = value as? String { return Int64(text) ?? 0 }
        return (value as? NSNumber)?.int64Value ?? 0
    }

    /// Segundos de un «expires_in» / «expiresIn» (texto o número). Sin dato, una hora.
    static func seconds(_ value: Any?) -> TimeInterval {
        if let text = value as? String, let number = Double(text) { return number }
        if let number = value as? NSNumber { return number.doubleValue }
        return 3600
    }

    /// Codifica un valor para el cuerpo de un formulario (todo lo que no sea letra, número o «-._~» se escapa).
    static func formEncode(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.formUnion(CharacterSet(charactersIn: "-._~"))
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }
}
