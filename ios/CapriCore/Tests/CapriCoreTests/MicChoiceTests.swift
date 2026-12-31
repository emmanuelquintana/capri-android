import XCTest
@testable import CapriCore

final class MicChoiceTests: XCTestCase {
    private let builtIn = MicPort(uid: "builtin", name: "iPhone", kind: "Integrado")
    private let bluetooth = MicPort(uid: "bt-1", name: "AirPods", kind: "Bluetooth")

    func testSavedPresentIsReturned() {
        XCTAssertEqual(MicChoice.resolve(saved: "bt-1", available: [builtIn, bluetooth]), bluetooth)
    }

    func testSavedGoneFallsBackToAutomatic() {
        XCTAssertNil(MicChoice.resolve(saved: "bt-1", available: [builtIn]))
    }

    func testSavedNilIsAutomatic() {
        XCTAssertNil(MicChoice.resolve(saved: nil, available: [builtIn, bluetooth]))
    }

    func testEmptyListIsAutomatic() {
        XCTAssertNil(MicChoice.resolve(saved: "bt-1", available: []))
    }
}
