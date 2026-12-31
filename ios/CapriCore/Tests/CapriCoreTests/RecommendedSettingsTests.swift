import XCTest
@testable import CapriCore

final class RecommendedSettingsTests: XCTestCase {
    private let gb: UInt64 = 1_000_000_000

    func testTiers() {
        XCTAssertEqual(RecommendedSettings.compute(ramBytes: 2 * gb, cores: 6).perfMode, "ultra")
        XCTAssertEqual(RecommendedSettings.compute(ramBytes: 2 * gb, cores: 6).motion, "off")
        XCTAssertEqual(RecommendedSettings.compute(ramBytes: 3 * gb, cores: 6).perfMode, "lite")
        XCTAssertEqual(RecommendedSettings.compute(ramBytes: 6 * gb, cores: 2).perfMode, "lite")
        let big = RecommendedSettings.compute(ramBytes: 8 * gb, cores: 6)
        XCTAssertEqual(big.perfMode, "auto")
        XCTAssertTrue(big.parakeet)
        XCTAssertFalse(big.lowEnd)
        XCTAssertFalse(RecommendedSettings.compute(ramBytes: 4 * gb, cores: 6).parakeet)
    }

    func testRowsOnlyWhereDifferent() {
        let p = RecommendedSettings.compute(ramBytes: 8 * gb, cores: 6)
        XCTAssertTrue(RecommendedSettings.rows(profile: p, savedPerf: nil, earsOn: true, earsAllowed: true).isEmpty)
        XCTAssertTrue(RecommendedSettings.rows(profile: p, savedPerf: "auto", earsOn: false, earsAllowed: false).isEmpty)
        let rows = RecommendedSettings.rows(profile: p, savedPerf: "lite", earsOn: false, earsAllowed: true)
        XCTAssertEqual(rows.map(\.key), [.perf, .ears])
        XCTAssertEqual(rows[1].recommended, "parakeet")
        let small = RecommendedSettings.compute(ramBytes: 4 * gb, cores: 6)
        XCTAssertEqual(RecommendedSettings.rows(profile: small, savedPerf: "auto", earsOn: false, earsAllowed: true).first?.recommended, "apple")
    }

    func testDueOncePerMinor() {
        XCTAssertEqual(RecommendedSettings.majorMinor(of: "1.17.0-beta"), "1.17")
        XCTAssertTrue(RecommendedSettings.due(seen: nil, current: "1.17.0"))
        XCTAssertFalse(RecommendedSettings.due(seen: "1.17", current: "1.17.3"))
        XCTAssertTrue(RecommendedSettings.due(seen: "1.17", current: "1.18.0"))
    }
}
