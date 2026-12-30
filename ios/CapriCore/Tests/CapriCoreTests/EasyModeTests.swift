import XCTest
@testable import CapriCore

final class EasyModeTests: XCTestCase {
    override func tearDown() {
        EasyMode.set(false)
        super.tearDown()
    }

    func testScaled() {
        XCTAssertEqual(EasyMode.scaled(16, on: false), 16)
        XCTAssertEqual(EasyMode.scaled(16, on: true), 16 * EasyMode.scale, accuracy: 0.0001)
        XCTAssertEqual(EasyMode.scale, 1.3)
        XCTAssertEqual(EasyMode.pageZoom, 1.25)
    }

    func testSwitchPersists() {
        EasyMode.set(true)
        XCTAssertTrue(EasyMode.isOn)
        EasyMode.set(false)
        XCTAssertFalse(EasyMode.isOn)
    }

    func testTabsKept() {
        XCTAssertEqual(EasyMode.barSlots(on: true), [0, 1, 4])
        XCTAssertEqual(EasyMode.barSlots(on: false), [0, 1, 2, 3, 4])
    }

    func testHomeKeeps() {
        XCTAssertTrue(EasyMode.homeKeeps("community", on: false))
        XCTAssertFalse(EasyMode.homeKeeps("community", on: true))
        XCTAssertFalse(EasyMode.homeKeeps("commands", on: true))
        XCTAssertTrue(EasyMode.homeKeeps("memories", on: true))
        XCTAssertTrue(EasyMode.homeKeeps("unknown-block", on: true))
    }
}
