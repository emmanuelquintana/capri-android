import XCTest
@testable import CapriCore

final class AccountPolicyTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    func testQuietWaitWithoutLastSaveIsTheWait() {
        XCTAssertEqual(AutosavePolicy.delay(wait: AutosavePolicy.quietInterval, now: now, lastSaved: nil), 900)
    }

    func testRecentSaveHoldsBackToTwoHours() {
        let lastSaved = now.addingTimeInterval(-600) // hace 10 min
        // el silencio (15 min) no basta: faltan 110 min para la siguiente copia
        XCTAssertEqual(AutosavePolicy.delay(wait: AutosavePolicy.quietInterval, now: now, lastSaved: lastSaved), 110 * 60, accuracy: 0.001)
    }

    func testOldSaveDoesNotDelayTheQuietWait() {
        let lastSaved = now.addingTimeInterval(-3 * 3600)
        XCTAssertEqual(AutosavePolicy.delay(wait: AutosavePolicy.quietInterval, now: now, lastSaved: lastSaved), 900)
    }

    func testQuotaRetryIsNinetyMinutes() {
        XCTAssertEqual(AutosavePolicy.delay(wait: AutosavePolicy.quotaRetry, now: now, lastSaved: nil), 90 * 60)
    }

    func testQuotaRetryStillRespectsTwoHoursSinceLastSave() {
        let lastSaved = now.addingTimeInterval(-10 * 60) // hace 10 min: faltan 110 min, más que los 90 del reintento
        XCTAssertEqual(AutosavePolicy.delay(wait: AutosavePolicy.quotaRetry, now: now, lastSaved: lastSaved), 110 * 60, accuracy: 0.001)
    }

    func testQuotaRetryWinsWhenTwoHoursAlreadyPassed() {
        let lastSaved = now.addingTimeInterval(-60 * 60) // hace 1 h: faltan 60 min, menos que los 90 del reintento
        XCTAssertEqual(AutosavePolicy.delay(wait: AutosavePolicy.quotaRetry, now: now, lastSaved: lastSaved), 90 * 60, accuracy: 0.001)
    }

    func testBackgroundFlushOnlyAfterTwoHours() {
        XCTAssertFalse(AutosavePolicy.mayFlushOnBackground(now: now, lastSaved: now.addingTimeInterval(-3600)))
        XCTAssertTrue(AutosavePolicy.mayFlushOnBackground(now: now, lastSaved: now.addingTimeInterval(-2 * 3600 - 1)))
        XCTAssertTrue(AutosavePolicy.mayFlushOnBackground(now: now, lastSaved: nil))
    }

    func testConstantsMatchAndroid() {
        XCTAssertEqual(AutosavePolicy.quietInterval, 900)
        XCTAssertEqual(AutosavePolicy.minGap, 7200)
        XCTAssertEqual(AutosavePolicy.quotaRetry, 5400)
    }
}
