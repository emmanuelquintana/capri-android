import XCTest
@testable import CapriCore

/// Un iPhone de mentira: lo que tiene (fuente) y lo que se escribe al restaurar (destino). Sin archivos.
final class MemoryPhone: AccountSource, AccountSink {
    var configValue: [String: Any] = [:]
    var memoryValue: [String: Any]?
    var chat: [[String: Any]] = []
    var convs: [String: Any]?

    var wroteConfig: [String: Any]?
    var wroteMemory: [String: Any]?
    var wroteChat: [[String: Any]]?
    var wroteConvs: [String: Any]?

    func config() -> [String: Any] { configValue }
    func memory() -> [String: Any]? { memoryValue }
    func chatLog() -> [[String: Any]] { chat }
    func conversations() -> [String: Any]? { convs }

    func writeConfig(_ config: [String: Any]) throws { wroteConfig = config }
    func writeMemory(_ memory: [String: Any]) throws { wroteMemory = memory }
    func writeChat(_ entries: [[String: Any]]) throws { wroteChat = entries }
    func writeConversations(_ conversations: [String: Any]) throws { wroteConvs = conversations }
}

final class AccountSnapshotTests: XCTestCase {
    private func entry(_ text: String, at: Int, private isPrivate: Bool = false) -> [String: Any] {
        var item: [String: Any] = ["q": text, "a": "respuesta", "at": at]
        if isPrivate { item["p"] = 1 }
        return item
    }

    private func times(_ entries: [[String: Any]]) -> [Int] {
        entries.compactMap { $0["at"] as? Int }
    }

    func testSnapshotKeepsOnlyWhatThisPhoneOwns() {
        let phone = MemoryPhone()
        phone.configValue = [
            "lang": "es", "tone": "divertido", "apiKeys": ["ai:openai": "enc:abc"], "provider": "ollama",
            "key": "enc:abc", "apiKeyOpenAI": "vault:zz", "language": "es",
        ]
        let snap = AccountSnapshot.make(from: phone, at: 10, app: "1.18")
        let config = snap["config"] as? [String: Any] ?? [:]
        XCTAssertEqual(Set(config.keys), ["tone"])
        XCTAssertEqual(snap["platform"] as? String, "ios")
        XCTAssertEqual(snap["v"] as? Int, 1)
        XCTAssertEqual(snap["at"] as? Int64, 10)
    }

    func testSnapshotInventsNothingThatIsMissing() {
        let phone = MemoryPhone()
        let snap = AccountSnapshot.make(from: phone, at: 1, app: "1.18")
        XCTAssertNil(snap["memory"])
        XCTAssertNil(snap["convs"])
        XCTAssertEqual((snap["chatlog"] as? [[String: Any]])?.count, 0)
    }

    func testPrivateChatNeverLeaves() {
        let phone = MemoryPhone()
        phone.chat = [entry("gasté 5 en café", at: 1, private: true), entry("hola", at: 2)]
        let snap = AccountSnapshot.make(from: phone, at: 1, app: "1.18")
        XCTAssertEqual(times(snap["chatlog"] as? [[String: Any]] ?? []), [2])
    }

    func testChatKeepsTheNewestPartWithinTheLimit() {
        let phone = MemoryPhone()
        let long = String(repeating: "a", count: 1_000)
        phone.chat = (0..<2_000).map { entry(long, at: $0) }
        let snap = AccountSnapshot.make(from: phone, at: 1, app: "1.18")
        let kept = snap["chatlog"] as? [[String: Any]] ?? []
        XCTAssertLessThan(kept.count, 2_000)
        XCTAssertEqual(times(kept).last, 1_999)
        XCTAssertEqual(times(kept), times(kept).sorted())
    }

    func testMergeChatUnionsWithoutRepeating() {
        let a = entry("hola", at: 1)
        let b = entry("adiós", at: 2)
        let c = entry("tres", at: 3)
        let merged = AccountSnapshot.mergeChat([b, a], [b, c])
        XCTAssertEqual(times(merged), [1, 2, 3])
    }

    func testMergeConversationsKeepsTheNewestAndDropsDeleted() throws {
        let mineItems: [[String: Any]] = [
            ["id": "main", "mt": 1, "name": "Principal"],
            ["id": "x", "mt": 5, "name": "viejo"],
        ]
        let cloudItems: [[String: Any]] = [
            ["id": "x", "mt": 9, "name": "nuevo"],
            ["id": "gone", "mt": 3, "name": "borrada"],
            ["id": "z", "mt": 2, "name": "zeta"],
        ]
        let mine: [String: Any] = ["active": "main", "items": mineItems, "deleted": ["gone"]]
        let noDead: [String] = []
        let cloud: [String: Any] = ["active": "x", "items": cloudItems, "deleted": noDead]
        let merged = try XCTUnwrap(AccountSnapshot.mergeConversations(mine, cloud))
        let items = (merged["items"] as? [[String: Any]]) ?? []
        XCTAssertEqual(items.compactMap { $0["id"] as? String }, ["main", "x", "z"])
        XCTAssertEqual(items.first { ($0["id"] as? String) == "x" }?["name"] as? String, "nuevo")
        XCTAssertEqual(merged["deleted"] as? [String], ["gone"])
        XCTAssertEqual(merged["active"] as? String, "main")
    }

    func testMergeConversationsIsNilWhenThereAreNone() {
        XCTAssertNil(AccountSnapshot.mergeConversations(nil, nil))
    }

    func testJoinKeepsWhatIsHereAndAddsOnlyWhatIsMissing() {
        let localChat: [[String: Any]] = [entry("local", at: 1)]
        let cloudChat: [[String: Any]] = [entry("nube", at: 2)]
        let local: [String: Any] = ["v": 1, "at": 10, "config": ["tone": "a"], "memory": ["m": "local"], "chatlog": localChat]
        let noSkins: [[String: Any]] = []
        let cloud: [String: Any] = ["at": 5, "memory": ["m": "nube"], "skins": noSkins, "pv": 1, "chatlog": cloudChat]
        let joined = AccountSnapshot.join(local, with: cloud)
        XCTAssertEqual((joined["memory"] as? [String: Any])?["m"] as? String, "local")
        XCTAssertNotNil(joined["skins"])
        XCTAssertNil(joined["pv"])
        XCTAssertEqual(times(joined["chatlog"] as? [[String: Any]] ?? []), [1, 2])
        XCTAssertEqual(joined["at"] as? Int, 10)
    }

    func testRestoreTakesTheCloudSettingsExceptLocalAndSealed() throws {
        let phone = MemoryPhone()
        phone.configValue = ["lang": "en", "apiKeys": ["x": "keep"], "tone": "viejo"]
        let snap: [String: Any] = ["config": [
            "lang": "es", "tone": "nuevo", "provider": "ollama", "k": "enc:zzz", "x": "vault:q",
        ]]
        try AccountSnapshot.restore(snap, from: phone, to: phone)
        let config = try XCTUnwrap(phone.wroteConfig)
        XCTAssertEqual(config["lang"] as? String, "en")
        XCTAssertEqual(config["tone"] as? String, "nuevo")
        XCTAssertNotNil(config["apiKeys"])
        XCTAssertNil(config["provider"])
        XCTAssertNil(config["k"])
        XCTAssertNil(config["x"])
    }

    func testRestoreWritesMemoryChatAndConversationsAndIgnoresTheRest() throws {
        let phone = MemoryPhone()
        let chat: [[String: Any]] = [entry("nube", at: 4)]
        let convItems: [[String: Any]] = [["id": "main", "mt": 1]]
        let noDead: [String] = []
        let convs: [String: Any] = ["active": "main", "items": convItems, "deleted": noDead]
        let noSkins: [[String: Any]] = []
        let snap: [String: Any] = [
            "v": 1, "memory": ["m": "nube"], "chatlog": chat, "convs": convs,
            "prefs.app": ["liveBar": "x"], "profile": ["nombre": "x"], "skins": noSkins,
        ]
        try AccountSnapshot.restore(snap, from: phone, to: phone)
        XCTAssertNil(phone.wroteConfig)
        XCTAssertEqual(phone.wroteMemory?["m"] as? String, "nube")
        XCTAssertEqual(times(phone.wroteChat ?? []), [4])
        XCTAssertNotNil(phone.wroteConvs)
    }

    func testStubIsRecognizedAndRestoresNothing() throws {
        let stub = AccountSnapshot.stub(app: "1.18")
        XCTAssertTrue(AccountSnapshot.isStub(stub))
        let phone = MemoryPhone()
        try AccountSnapshot.restore(stub, from: phone, to: phone)
        XCTAssertNil(phone.wroteConfig)
        XCTAssertNil(phone.wroteMemory)
        XCTAssertNil(phone.wroteChat)
        XCTAssertNil(phone.wroteConvs)
    }

    func testFingerprintIgnoresTheTime() throws {
        let a = AccountSnapshot.make(from: MemoryPhone(), at: 1, app: "1.18")
        let b = AccountSnapshot.make(from: MemoryPhone(), at: 2, app: "1.18")
        XCTAssertEqual(try AccountSnapshot.fingerprint(a), try AccountSnapshot.fingerprint(b))
    }

    #if canImport(Compression)
    func testPackAndUnpackRoundTrip() throws {
        let phone = MemoryPhone()
        phone.configValue = ["tone": "divertido"]
        phone.chat = [entry("hola", at: 1)]
        var snap = AccountSnapshot.make(from: phone, at: 7, app: "1.18")
        let gz = try AccountSnapshot.pack(&snap)
        XCTAssertLessThanOrEqual(gz.count, AccountSnapshot.maxGzipBytes)
        let back = try AccountSnapshot.unpack(gz)
        XCTAssertEqual(back["at"] as? Int, 7)
        XCTAssertEqual(times(back["chatlog"] as? [[String: Any]] ?? []), [1])
    }

    func testPackTrimsTheOldestChatUntilItFits() throws {
        // Texto al azar: no se comprime, así que el chat tiene que recortarse para caber en 750 000 bytes.
        let chat: [[String: Any]] = (0..<3_000).map { i -> [String: Any] in
            ["q": VaultCrypto.randomBytes(750).base64EncodedString(), "a": "", "at": i]
        }
        let phone = MemoryPhone()
        phone.chat = chat
        var snap = AccountSnapshot.make(from: phone, at: 1, app: "1.18")
        let gz = try AccountSnapshot.pack(&snap)
        XCTAssertLessThanOrEqual(gz.count, AccountSnapshot.maxGzipBytes)
        let kept = snap["chatlog"] as? [[String: Any]] ?? []
        XCTAssertLessThan(kept.count, 3_000)
        XCTAssertGreaterThan(kept.count, 0)
        XCTAssertEqual(times(kept).last, 2_999)
    }

    func testUnpackRefusesWhatIsNotACopy() {
        XCTAssertThrowsError(try AccountSnapshot.unpack(Data("hola".utf8)))
        XCTAssertThrowsError(try AccountSnapshot.unpack(try Gzip.compress(Data("no es json".utf8)))) {
            XCTAssertEqual($0 as? AccountSnapshotError, .notSnapshot)
        }
    }
    #endif
}
