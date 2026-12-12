import XCTest
@testable import Capri

/// Cambios nativos pendientes frente a config:save de la página (AppConfig.overlay) y claves selladas
/// con respaldo (BridgeStorage.seal/open/canOpen). Usan instancias propias, no AppConfig.shared,
/// y no escriben config.json.
final class SecretsResilienceTests: XCTestCase {

    func testNativeProviderWinsOverStalePageCopy() {
        let cfg = AppConfig()
        let now = Date()
        cfg.remember("provider", "gemini", now: now)

        let out = cfg.overlay(onto: ["provider": "pollinations", "lang": "es"], now: now)

        XCTAssertEqual(out["provider"] as? String, "gemini")
        XCTAssertEqual(out["lang"] as? String, "es")
    }

    func testPendingClearsOnceThePageHasTheSameValue() {
        let cfg = AppConfig()
        let now = Date()
        cfg.remember("provider", "gemini", now: now)

        // La página ya trae el valor nativo: se quita de pendientes.
        _ = cfg.overlay(onto: ["provider": "gemini"], now: now)

        // Desde ahora, una copia vieja ya no se fuerza.
        let later = cfg.overlay(onto: ["provider": "pollinations"], now: now)
        XCTAssertEqual(later["provider"] as? String, "pollinations")
    }

    func testNativeRemovalRemovesKeyFromPageCopy() {
        let cfg = AppConfig()
        let now = Date()
        cfg.remember("customUrl", nil, now: now)

        let out = cfg.overlay(onto: ["customUrl": "https://viejo.example/v1", "provider": "custom"], now: now)

        XCTAssertNil(out["customUrl"])
        XCTAssertEqual(out["provider"] as? String, "custom")
    }

    func testNestedValuesAreComparedByContent() {
        let cfg = AppConfig()
        let now = Date()
        cfg.remember("models", ["gemini": "gemini-2.5-flash"], now: now)

        _ = cfg.overlay(onto: ["models": ["gemini": "gemini-2.5-flash"]], now: now)
        let later = cfg.overlay(onto: ["models": ["gemini": "gemini-1.5-pro"]], now: now)

        XCTAssertEqual((later["models"] as? [String: String])?["gemini"], "gemini-1.5-pro")
    }

    func testPendingOlderThan120SecondsIsDropped() {
        let cfg = AppConfig()
        let start = Date()
        cfg.remember("provider", "gemini", now: start)

        let late = start.addingTimeInterval(121)
        let out = cfg.overlay(onto: ["provider": "pollinations"], now: late)

        XCTAssertEqual(out["provider"] as? String, "pollinations")
    }

    func testSealedKeyOpensFromBothParts() throws {
        let sealed = try BridgeStorage.seal("sk-prueba-123")

        XCTAssertTrue(sealed.hasPrefix("enc:"))
        XCTAssertEqual(BridgeStorage.open(sealed), "sk-prueba-123")
        XCTAssertTrue(BridgeStorage.canOpen(sealed))

        // Solo la parte de respaldo (lo que queda si la Keychain no puede sellar) también abre.
        let fallback = String(sealed.split(separator: "~", maxSplits: 1)[1])
        XCTAssertEqual(BridgeStorage.open("enc:~" + fallback), "sk-prueba-123")
    }

    func testPlainTextCanAlwaysBeUsedAndBrokenSealCannotOpen() {
        XCTAssertTrue(BridgeStorage.canOpen("texto sin sellar"))
        XCTAssertEqual(BridgeStorage.open("texto sin sellar"), "texto sin sellar")
        XCTAssertFalse(BridgeStorage.canOpen("enc:no-es-base64!"))
        XCTAssertEqual(BridgeStorage.open("enc:no-es-base64!"), "")
    }
}
