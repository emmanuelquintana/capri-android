import XCTest
@testable import CapriCore

final class SettingsTests: XCTestCase {
    private var suiteName: String!
    private var defaults: UserDefaults!

    override func setUp() {
        super.setUp()
        suiteName = "capri.tests.settings.\(UUID().uuidString)"
        defaults = UserDefaults(suiteName: suiteName)
    }

    override func tearDown() {
        defaults.removePersistentDomain(forName: suiteName)
        defaults = nil
        suiteName = nil
        super.tearDown()
    }

    func testDefaultValues() {
        let settings = CapriSettings()
        XCTAssertEqual(settings.language, "es")
        XCTAssertEqual(settings.outfit, "default")
        XCTAssertTrue(settings.voiceClips)
        XCTAssertFalse(settings.micConsent, "El micrófono nunca se activa por defecto")
        XCTAssertFalse(settings.lowPower)
        XCTAssertEqual(settings.provider.baseURL.absoluteString, "https://text.pollinations.ai/openai")
        XCTAssertEqual(settings.provider.model, "openai")
        XCTAssertNil(settings.provider.keyName)
    }

    func testLoadReturnsDefaultsWhenNothingSaved() {
        let store = SettingsStore(defaults: defaults)
        XCTAssertEqual(store.load(), CapriSettings())
    }

    func testSaveThenLoadRoundTrips() {
        let store = SettingsStore(defaults: defaults)
        var settings = CapriSettings()
        settings.language = "en"
        settings.outfit = "jinete"
        settings.voiceClips = false
        settings.micConsent = true
        settings.lowPower = true
        settings.provider = ProviderConfig(
            baseURL: URL(string: "https://example.test/v1")!,
            model: "mi-modelo",
            keyName: "example"
        )

        store.save(settings)

        let reloaded = SettingsStore(defaults: defaults).load()
        XCTAssertEqual(reloaded, settings)
    }

    func testMissingKeysFallBackToDefaults() throws {
        let json = #"{"language":"en"}"#
        let settings = try JSONDecoder().decode(CapriSettings.self, from: Data(json.utf8))

        XCTAssertEqual(settings.language, "en")
        XCTAssertEqual(settings.outfit, "default")
        XCTAssertTrue(settings.voiceClips)
        XCTAssertFalse(settings.micConsent)
        XCTAssertEqual(settings.provider, ProviderConfig())
    }

    func testCorruptStoredDataReturnsDefaults() {
        defaults.set(Data("no es json".utf8), forKey: SettingsStore.storageKey)
        XCTAssertEqual(SettingsStore(defaults: defaults).load(), CapriSettings())
    }
}
