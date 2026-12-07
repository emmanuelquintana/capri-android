import XCTest
@testable import CapriCore

final class SecretStoreTests: XCTestCase {
    func testMissingSecretIsNil() throws {
        let store = InMemorySecretStore()
        XCTAssertNil(try store.get("pollinations"))
    }

    func testSetThenGet() throws {
        let store = InMemorySecretStore()
        try store.set("pollinations", "sk-uno")
        XCTAssertEqual(try store.get("pollinations"), "sk-uno")
    }

    func testSetOverwritesPreviousValue() throws {
        let store = InMemorySecretStore()
        try store.set("pollinations", "sk-uno")
        try store.set("pollinations", "sk-dos")
        XCTAssertEqual(try store.get("pollinations"), "sk-dos")
    }

    func testDeleteRemovesValue() throws {
        let store = InMemorySecretStore()
        try store.set("pollinations", "sk-uno")
        try store.delete("pollinations")
        XCTAssertNil(try store.get("pollinations"))
    }

    func testDeleteMissingSecretDoesNotThrow() {
        let store = InMemorySecretStore()
        XCTAssertNoThrow(try store.delete("no-existe"))
    }

    func testNamesAreIndependent() throws {
        let store = InMemorySecretStore(values: ["a": "1"])
        try store.set("b", "2")
        XCTAssertEqual(try store.get("a"), "1")
        XCTAssertEqual(try store.get("b"), "2")
    }
}
