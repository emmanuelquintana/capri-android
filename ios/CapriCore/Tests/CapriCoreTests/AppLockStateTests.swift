import XCTest
@testable import CapriCore

final class AppLockStateTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    func testStartsLockedWhenEnabled() {
        let state = AppLockState(enabled: true, graceIndex: 1)
        XCTAssertTrue(state.isLocked(now: now))
    }

    func testDisabledIsNeverLocked() {
        let state = AppLockState(enabled: false, graceIndex: 0)
        XCTAssertFalse(state.isLocked(now: now))
    }

    func testUnlockStaysOpenWhileUsed() {
        var state = AppLockState(enabled: true, graceIndex: 3)
        state.unlock()
        XCTAssertFalse(state.isLocked(now: now.addingTimeInterval(10 * 3600)))
    }

    func testLeaveWithZeroGraceLocksAfterSlack() {
        var state = AppLockState(enabled: true, graceIndex: 0)
        state.unlock()
        state.leave(now: now)
        XCTAssertFalse(state.isLocked(now: now.addingTimeInterval(1)), "volver en 1 s no pide código")
        XCTAssertTrue(state.isLocked(now: now.addingTimeInterval(3)), "pasada la holgura sí")
    }

    func testLeaveWithOneMinuteGrace() {
        var state = AppLockState(enabled: true, graceIndex: 1)
        state.unlock()
        state.leave(now: now)
        XCTAssertFalse(state.isLocked(now: now.addingTimeInterval(59)))
        XCTAssertTrue(state.isLocked(now: now.addingTimeInterval(61)))
    }

    func testLeaveWhileLockedDoesNotOpenTheApp() {
        var state = AppLockState(enabled: true, graceIndex: 3)
        state.leave(now: now) // la pantalla de bloqueo tapaba la app: no cuenta
        XCTAssertTrue(state.isLocked(now: now.addingTimeInterval(1)))
    }

    func testForegroundOpensWhenNotLocked() {
        var state = AppLockState(enabled: true, graceIndex: 3)
        state.unlock()
        state.leave(now: now)
        state.foreground(now: now.addingTimeInterval(60))
        XCTAssertFalse(state.isLocked(now: now.addingTimeInterval(10 * 3600)))
    }

    func testNextGraceCyclesAndKeepsOrder() {
        var state = AppLockState(enabled: true, graceIndex: 0)
        state.nextGrace(); XCTAssertEqual(state.graceIndex, 1)
        state.nextGrace(); XCTAssertEqual(state.graceIndex, 2)
        state.nextGrace(); XCTAssertEqual(state.graceIndex, 3)
        state.nextGrace(); XCTAssertEqual(state.graceIndex, 0)
    }

    func testOutOfRangeGraceIsClamped() {
        XCTAssertEqual(AppLockState(enabled: true, graceIndex: 99).graceIndex, 3)
        XCTAssertEqual(AppLockState(enabled: true, graceIndex: -4).graceIndex, 0)
    }

    func testSetGraceClampsAndSticks() {
        var state = AppLockState(enabled: true, graceIndex: 0)
        state.setGrace(2)
        XCTAssertEqual(state.graceIndex, 2)
        state.setGrace(7)
        XCTAssertEqual(state.graceIndex, 3)
    }
}
