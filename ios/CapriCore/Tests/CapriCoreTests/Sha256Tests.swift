import XCTest
@testable import CapriCore

final class Sha256Tests: XCTestCase {
    private var dir: URL!

    override func setUpWithError() throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: dir)
    }

    func testKnownVectorAbc() {
        XCTAssertEqual(
            Sha256Hex.of(Data("abc".utf8)),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        )
    }

    func testEmptyInput() {
        XCTAssertEqual(
            Sha256Hex.of(Data()),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        )
    }

    func testFileHashMatchesDataHashAcrossBlocks() throws {
        // 2,5 MiB: atraviesa varios bloques de 1 MiB.
        let data = Data(repeating: 0x61, count: 2_500_000)
        let url = dir.appendingPathComponent("big.bin")
        try data.write(to: url)
        XCTAssertEqual(try Sha256Hex.ofFile(url), Sha256Hex.of(data))
    }

    func testFileHashOfAbc() throws {
        let url = dir.appendingPathComponent("abc.txt")
        try Data("abc".utf8).write(to: url)
        XCTAssertEqual(
            try Sha256Hex.ofFile(url),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        )
    }
}
