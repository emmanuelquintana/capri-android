import XCTest
@testable import CapriCore

final class PracticeListenTests: XCTestCase {
    func testClampKeepsMillisecondsBetweenZeroAndTheMaximum() {
        XCTAssertEqual(PracticeListen.clamp(0), 0)
        XCTAssertEqual(PracticeListen.clamp(-5), 0)
        XCTAssertEqual(PracticeListen.clamp(15_000), 15_000)
        XCTAssertEqual(PracticeListen.clamp(90_000), 60_000)
        XCTAssertEqual(PracticeListen.clamp(.nan), 0)
        XCTAssertEqual(PracticeListen.clamp(.infinity), 0)
    }

    func testLocaleIsThePracticedOneOrTheAppsWhenBlankOrUnknown() {
        XCTAssertEqual(PracticeListen.locale("en-US", appLocale: "es-MX"), "en-US")
        XCTAssertEqual(PracticeListen.locale("  fr-FR ", appLocale: "es-MX"), "fr-FR")
        XCTAssertEqual(PracticeListen.locale("", appLocale: "es-MX"), "es-MX")
        XCTAssertEqual(PracticeListen.locale("xx-XX", appLocale: "es-MX"), "es-MX")
        XCTAssertEqual(PracticeListen.locale("en US; rm", appLocale: "es-MX"), "es-MX")
    }

    func testRefusesOnlyToStartWhileLocked() {
        XCTAssertTrue(PracticeListen.refused(locked: true, ms: 1_000))
        XCTAssertFalse(PracticeListen.refused(locked: true, ms: 0))
        XCTAssertFalse(PracticeListen.refused(locked: false, ms: 1_000))
    }
}
