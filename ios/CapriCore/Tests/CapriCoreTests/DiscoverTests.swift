import XCTest
@testable import CapriCore

/// (1.18) Los mismos casos que app/src/test/.../DiscoverTest.kt.
final class DiscoverTests: XCTestCase {
    private let order = ["a", "b", "c"]
    private let w0: Int64 = 10 * Discover.weekMs + 1000 // un instante cualquiera de una semana
    private var w1: Int64 { w0 + Discover.weekMs }

    func testFirstPickIsTheFirstOneNotTried() {
        XCTAssertEqual(Discover.pick(tried: [], storedId: nil, storedWeek: 0, nowMs: w0, order: order), "a")
        XCTAssertEqual(Discover.pick(tried: ["a"], storedId: nil, storedWeek: 0, nowMs: w0, order: order), "b")
    }

    func testThePickHoldsAllWeek() {
        let pick = Discover.pick(tried: [], storedId: "a", storedWeek: Discover.week(w0), nowMs: w0 + 3 * 24 * 3600 * 1000, order: order)
        XCTAssertEqual(pick, "a")
    }

    func testANewWeekMovesOnEvenWithoutTryingIt() {
        let next = Discover.pick(tried: [], storedId: "a", storedWeek: Discover.week(w0), nowMs: w1, order: order)
        XCTAssertEqual(next, "b")
    }

    func testATriedPickIsReplacedAtOnce() {
        XCTAssertEqual(Discover.pick(tried: ["a"], storedId: "a", storedWeek: Discover.week(w0), nowMs: w0, order: order), "b")
    }

    func testEverythingTriedGivesNothing() {
        XCTAssertNil(Discover.pick(tried: ["a", "b", "c"], storedId: "c", storedWeek: Discover.week(w0), nowMs: w1, order: order))
    }

    func testTheLastOneLeftIsOfferedAgainRatherThanNothing() {
        XCTAssertEqual(Discover.pick(tried: ["a", "b"], storedId: "c", storedWeek: Discover.week(w0), nowMs: w1, order: order), "c")
    }

    func testWhatDoesNotApplyIsSkipped() {
        let pick = Discover.pick(tried: [], storedId: nil, storedWeek: 0, nowMs: w0, order: order) { $0 == "c" }
        XCTAssertEqual(pick, "c")
    }

    func testWeeksChangeEverySevenDays() {
        XCTAssertNotEqual(Discover.week(w0), Discover.week(w1))
        XCTAssertEqual(Discover.week(w0), Discover.week(w0 + 1000))
    }

    func testTheOrderHasNoDuplicatesAndCountsTried() {
        XCTAssertEqual(Discover.order.count, Set(Discover.order).count)
        XCTAssertEqual(Discover.order.count, 18)
        XCTAssertEqual(Discover.triedCount(tried: ["calendar", "lists", "nope"]), 2)
        XCTAssertFalse(Discover.order.isEmpty)
    }
}
