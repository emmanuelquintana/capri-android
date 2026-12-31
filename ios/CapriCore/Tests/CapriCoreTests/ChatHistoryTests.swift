import XCTest
@testable import CapriCore

final class ChatHistoryTests: XCTestCase {
    private var directory: URL!

    override func setUpWithError() throws {
        try super.setUpWithError()
        directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("capri-history-tests-\(UUID().uuidString)", isDirectory: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: directory)
        directory = nil
        try super.tearDownWithError()
    }

    private var fileURL: URL {
        directory.appendingPathComponent("chat.json")
    }

    func testStartsEmptyWhenFileDoesNotExist() {
        let history = ChatHistory(fileURL: fileURL)
        XCTAssertTrue(history.messages.isEmpty)
    }

    func testAppendPersistsAndReloads() throws {
        let history = ChatHistory(fileURL: fileURL)
        try history.append(ChatMessage(role: "user", content: "hola"))
        try history.append(ChatMessage(role: "assistant", content: "¡hola!"))

        let reloaded = ChatHistory(fileURL: fileURL)
        XCTAssertEqual(reloaded.messages, [
            ChatMessage(role: "user", content: "hola"),
            ChatMessage(role: "assistant", content: "¡hola!"),
        ])
    }

    func testKeepsOnlyTheLastFiveHundredMessages() throws {
        let history = ChatHistory(fileURL: fileURL)
        for index in 0..<(ChatHistory.maxMessages + 10) {
            try history.append(ChatMessage(role: "user", content: "m\(index)"))
        }

        XCTAssertEqual(history.messages.count, 500)
        XCTAssertEqual(history.messages.first?.content, "m10")
        XCTAssertEqual(history.messages.last?.content, "m509")

        let reloaded = ChatHistory(fileURL: fileURL)
        XCTAssertEqual(reloaded.messages.count, 500)
        XCTAssertEqual(reloaded.messages.first?.content, "m10")
    }

    func testClearRemovesMessagesInMemoryAndOnDisk() throws {
        let history = ChatHistory(fileURL: fileURL)
        try history.append(ChatMessage(role: "user", content: "hola"))

        try history.clear()
        XCTAssertTrue(history.messages.isEmpty)
        XCTAssertTrue(ChatHistory(fileURL: fileURL).messages.isEmpty)
    }

    func testCorruptFileStartsEmpty() throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        try Data("esto no es json".utf8).write(to: fileURL)

        let history = ChatHistory(fileURL: fileURL)
        XCTAssertTrue(history.messages.isEmpty)
    }

    func testCreatesMissingDirectoryOnAppend() throws {
        let nested = directory.appendingPathComponent("a/b", isDirectory: true)
        let history = ChatHistory(fileURL: nested.appendingPathComponent("chat.json"))
        try history.append(ChatMessage(role: "user", content: "hola"))

        XCTAssertEqual(ChatHistory(fileURL: nested.appendingPathComponent("chat.json")).messages.count, 1)
    }
}
