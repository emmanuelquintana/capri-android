import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import CapriCore

/// URLProtocol falso: anota cada petición (con su cuerpo) y responde lo que diga `handler`. Sin red.
final class FakeNetProtocol: URLProtocol {
    static var handler: ((URLRequest, Data) -> (Int, Data))?
    static var log: [(request: URLRequest, body: Data)] = []

    override class func canInit(with request: URLRequest) -> Bool { true }

    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        let body = FakeNetProtocol.bodyOf(request)
        FakeNetProtocol.log.append((request, body))
        let (status, data) = FakeNetProtocol.handler?(request, body) ?? (200, Data("{}".utf8))
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}

    /// El cuerpo, esté en httpBody o en un flujo (URLSession puede cambiar una cosa por la otra).
    static func bodyOf(_ request: URLRequest) -> Data {
        if let body = request.httpBody { return body }
        guard let stream = request.httpBodyStream else { return Data() }
        stream.open()
        defer { stream.close() }
        var out = Data()
        var buffer = [UInt8](repeating: 0, count: 4096)
        while stream.hasBytesAvailable {
            let count = stream.read(&buffer, maxLength: buffer.count)
            if count <= 0 { break }
            out.append(buffer, count: count)
        }
        return out
    }
}

final class FirebaseRestTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_000_000)
    private let authBase = "https://identitytoolkit.googleapis.com/v1/accounts"
    private let docs = "https://firestore.googleapis.com/v1/projects/project-capricorn-5d029/databases/(default)/documents/users"

    override func setUp() {
        super.setUp()
        FakeNetProtocol.log = []
        FakeNetProtocol.handler = nil
    }

    private func makeRest(_ handler: @escaping (URLRequest, Data) -> (Int, Data)) -> FirebaseRest {
        FakeNetProtocol.handler = handler
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [FakeNetProtocol.self]
        let transport = FirebaseURLTransport(session: URLSession(configuration: config))
        let fixed = now
        return FirebaseRest(transport: transport, clock: { fixed })
    }

    private func session(expiresIn seconds: TimeInterval = 3600) -> FirebaseSession {
        FirebaseSession(uid: "uid-1", email: "a@b.c", refreshToken: "RT", idToken: "ID", idUntil: now.addingTimeInterval(seconds))
    }

    private func reply(_ object: [String: Any]) -> Data {
        try! JSONSerialization.data(withJSONObject: object)
    }

    private func object(_ data: Data) -> [String: Any] {
        ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any]) ?? [:]
    }

    private func field(_ fields: [String: Any], _ name: String) -> [String: Any] {
        (fields[name] as? [String: Any]) ?? [:]
    }

    // MARK: - Cuenta

    func testSignInSendsTheKeyAndKeepsTheSession() async throws {
        let rest = makeRest { _, _ in
            (200, self.reply(["localId": "uid-1", "email": "a@b.c", "idToken": "ID", "refreshToken": "RT", "expiresIn": "3600"]))
        }
        let s = try await rest.signIn(email: " a@b.c ", password: "secreto123")
        XCTAssertEqual(s.uid, "uid-1")
        XCTAssertEqual(s.idToken, "ID")
        XCTAssertEqual(s.refreshToken, "RT")
        XCTAssertEqual(s.idUntil, now.addingTimeInterval(3600 - 120))

        let sent = try XCTUnwrap(FakeNetProtocol.log.last)
        XCTAssertEqual(sent.request.url?.absoluteString, "\(authBase):signInWithPassword?key=\(FirebaseRest.webKey)")
        XCTAssertEqual(sent.request.httpMethod, "POST")
        XCTAssertEqual(sent.request.value(forHTTPHeaderField: "Content-Type"), "application/json; charset=utf-8")
        XCTAssertNil(sent.request.value(forHTTPHeaderField: "Authorization"))
        let body = object(sent.body)
        XCTAssertEqual(body["email"] as? String, "a@b.c")
        XCTAssertEqual(body["password"] as? String, "secreto123")
        XCTAssertEqual(body["returnSecureToken"] as? Bool, true)
    }

    func testSignUpUsesItsOwnEndpoint() async throws {
        let rest = makeRest { _, _ in (200, self.reply(["localId": "uid-2", "idToken": "ID2", "refreshToken": "RT2", "expiresIn": "3600"])) }
        let s = try await rest.signUp(email: "nuevo@b.c", password: "otra-clave-1")
        XCTAssertEqual(s.uid, "uid-2")
        XCTAssertEqual(s.email, "nuevo@b.c")
        XCTAssertEqual(FakeNetProtocol.log.last?.request.url?.absoluteString, "\(authBase):signUp?key=\(FirebaseRest.webKey)")
    }

    func testErrorsMeanTheSameAsOnAndroid() async {
        let cases: [(Int, String, FirebaseError)] = [
            (400, "EMAIL_EXISTS", .emailExists),
            (400, "WEAK_PASSWORD : Password should be at least 6 characters", .weakPassword),
            (400, "INVALID_PASSWORD", .wrongCredentials),
            (400, "EMAIL_NOT_FOUND", .wrongCredentials),
            (400, "TOO_MANY_ATTEMPTS_TRY_LATER", .tooManyAttempts),
            (400, "TOKEN_EXPIRED", .signInAgain),
            (429, "Quota exceeded", .quota),
            (500, "boom", .other),
        ]
        for (code, message, expected) in cases {
            let rest = makeRest { _, _ in (code, self.reply(["error": ["message": message]])) }
            do {
                _ = try await rest.signIn(email: "a@b.c", password: "x")
                XCTFail(message)
            } catch {
                XCTAssertEqual(error as? FirebaseError, expected, message)
            }
        }
    }

    func testPasswordResetSendsTheRequestType() async throws {
        let rest = makeRest { _, _ in (200, self.reply(["email": "a@b.c"])) }
        try await rest.sendPasswordReset(email: " a@b.c ")
        let sent = try XCTUnwrap(FakeNetProtocol.log.last)
        XCTAssertEqual(sent.request.url?.absoluteString, "\(authBase):sendOobCode?key=\(FirebaseRest.webKey)")
        XCTAssertEqual(object(sent.body)["requestType"] as? String, "PASSWORD_RESET")
        XCTAssertEqual(object(sent.body)["email"] as? String, "a@b.c")
    }

    func testExpiredTokenIsRenewedWithAFormBody() async throws {
        let rest = makeRest { _, _ in
            (200, self.reply(["id_token": "NEW", "expires_in": "3600", "refresh_token": "RT2"]))
        }
        var expired = session(expiresIn: -10)
        expired.refreshToken = "R/T+x"
        let fresh = try await rest.freshIdToken(expired)
        XCTAssertEqual(fresh.idToken, "NEW")
        XCTAssertEqual(fresh.refreshToken, "RT2")
        XCTAssertEqual(fresh.idUntil, now.addingTimeInterval(3600 - 120))

        let sent = try XCTUnwrap(FakeNetProtocol.log.last)
        XCTAssertEqual(sent.request.url?.absoluteString, "https://securetoken.googleapis.com/v1/token?key=\(FirebaseRest.webKey)")
        XCTAssertEqual(sent.request.httpMethod, "POST")
        XCTAssertEqual(sent.request.value(forHTTPHeaderField: "Content-Type"), "application/x-www-form-urlencoded; charset=utf-8")
        XCTAssertEqual(String(decoding: sent.body, as: UTF8.self), "grant_type=refresh_token&refresh_token=R%2FT%2Bx")
    }

    func testValidTokenIsReusedWithoutAnyRequest() async throws {
        let rest = makeRest { _, _ in (200, self.reply([:])) }
        let same = try await rest.freshIdToken(session())
        XCTAssertEqual(same.idToken, "ID")
        XCTAssertTrue(FakeNetProtocol.log.isEmpty)
    }

    func testDeleteAccountErasesTheCopiesThenTheAccount() async throws {
        let rest = makeRest { _, _ in (200, self.reply([:])) }
        var s = session()
        try await rest.deleteAccount(session: &s)
        let calls = FakeNetProtocol.log.map { "\($0.request.httpMethod ?? "") \($0.request.url?.absoluteString ?? "")" }
        XCTAssertEqual(calls, [
            "DELETE \(docs)/uid-1/data/backup",
            "DELETE \(docs)/uid-1/data/vault",
            "DELETE \(docs)/uid-1/data/private",
            "POST \(authBase):delete?key=\(FirebaseRest.webKey)",
        ])
        XCTAssertEqual(object(FakeNetProtocol.log[3].body)["idToken"] as? String, "ID")
    }

    // MARK: - Firestore

    func testMissingDocumentIsNilNotAnError() async throws {
        let rest = makeRest { _, _ in (404, self.reply(["error": ["message": "Not found"]])) }
        var s = session()
        let fields = try await rest.getFields(.backup, session: &s)
        XCTAssertNil(fields)
    }

    func testPatchWritesTheSameFieldsAsAndroid() async throws {
        let rest = makeRest { _, _ in (200, self.reply([:])) }
        var s = session()
        let fields = CloudFields.plain(bytes: Data([1, 2, 3]), at: 42, device: "iPhone", manual: true)
        try await rest.patch(.backup, fields: fields, session: &s)

        let sent = try XCTUnwrap(FakeNetProtocol.log.last)
        XCTAssertEqual(sent.request.url?.absoluteString, "\(docs)/uid-1/data/backup")
        XCTAssertEqual(sent.request.httpMethod, "PATCH")
        XCTAssertEqual(sent.request.value(forHTTPHeaderField: "Authorization"), "Bearer ID")
        XCTAssertEqual(sent.request.value(forHTTPHeaderField: "Content-Type"), "application/json; charset=utf-8")
        let saved = field(object(sent.body), "fields")
        XCTAssertEqual(field(saved, "data")["bytesValue"] as? String, "AQID")
        XCTAssertEqual(field(saved, "at")["integerValue"] as? String, "42")
        XCTAssertEqual(field(saved, "device")["stringValue"] as? String, "iPhone")
        XCTAssertEqual(field(saved, "manual")["booleanValue"] as? Bool, true)
        XCTAssertNil(saved["alg"])
    }

    func testRecordReadsBytesWhenAndFrom() async throws {
        let rest = makeRest { _, _ in
            (200, self.reply(["fields": [
                "data": ["bytesValue": "AQID"],
                "at": ["integerValue": "42"],
                "device": ["stringValue": "iPhone"],
            ]]))
        }
        var s = session()
        let record = try await rest.getRecord(.privateCopy, session: &s)
        XCTAssertEqual(record, CloudRecord(bytes: Data([1, 2, 3]), at: 42, device: "iPhone"))
        let sent = try XCTUnwrap(FakeNetProtocol.log.last)
        XCTAssertEqual(sent.request.httpMethod, "GET")
        XCTAssertEqual(sent.request.url?.absoluteString, "\(docs)/uid-1/data/private")
    }

    func testVaultBlobReadsTheLockedText() async throws {
        let rest = makeRest { _, _ in
            (200, self.reply(["fields": ["blob": ["stringValue": "cv1.x.y.z"], "at": ["integerValue": "7"]]]))
        }
        var s = session()
        let vault = try await rest.getVaultBlob(session: &s)
        XCTAssertEqual(vault?.blob, "cv1.x.y.z")
        XCTAssertEqual(vault?.at, 7)
        XCTAssertEqual(FakeNetProtocol.log.last?.request.url?.absoluteString, "\(docs)/uid-1/data/vault")
    }

    func testUnsafeUidIsRefusedBeforeAnyRequest() async {
        let rest = makeRest { _, _ in (200, self.reply([:])) }
        var s = FirebaseSession(uid: "../otro", email: "", refreshToken: "RT", idToken: "ID", idUntil: now.addingTimeInterval(3600))
        do {
            _ = try await rest.getFields(.backup, session: &s)
            XCTFail("no debió pedir nada")
        } catch {
            XCTAssertEqual(error as? FirebaseError, .other)
        }
        XCTAssertTrue(FakeNetProtocol.log.isEmpty)
    }

    // MARK: - Campos

    func testStubVaultAndPrivateFieldsHaveTheAndroidNames() {
        let stub = CloudFields.stub(bytes: Data([9]))
        XCTAssertEqual(field(stub, "at")["integerValue"] as? String, "1")
        XCTAssertEqual(field(stub, "device")["stringValue"] as? String, "Capri (cuenta privada)")
        XCTAssertEqual(field(stub, "manual")["booleanValue"] as? Bool, true)

        let private1 = CloudFields.privateCopy(bytes: Data([1]), at: 5, device: "iPhone", manual: false)
        XCTAssertEqual(field(private1, "alg")["stringValue"] as? String, "cp1")
        XCTAssertNil(private1["manual"])

        let vault = CloudFields.vault(blob: "cv1.a.b.c", at: 6, device: String(repeating: "x", count: 60))
        XCTAssertEqual(field(vault, "blob")["stringValue"] as? String, "cv1.a.b.c")
        XCTAssertEqual((field(vault, "device")["stringValue"] as? String)?.count, 40)
        XCTAssertEqual(field(vault, "manual")["booleanValue"] as? Bool, true)
    }
}
