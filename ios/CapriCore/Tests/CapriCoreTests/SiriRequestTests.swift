import XCTest
@testable import CapriCore

/// Pruebas de las peticiones que llegan desde Siri y Atajos por `capri://`.
final class SiriRequestTests: XCTestCase {
    /// Atajo para leer una URL de texto en las pruebas.
    private func parse(_ text: String) -> SiriRequest? {
        SiriRequest.parse(URL(string: text)!)
    }

    func testCleanTrimsAndReturnsNilWhenEmpty() {
        XCTAssertNil(SiriRequest.clean("  \n "))
        XCTAssertEqual(SiriRequest.clean("  hola \n"), "hola")
    }

    func testCleanCutsTextToMaxLength() {
        let long = String(repeating: "a", count: 2500)
        XCTAssertEqual(SiriRequest.clean(long)?.count, 2000)
        XCTAssertEqual(SiriRequest.clean(long), String(repeating: "a", count: SiriRequest.maxLength))
    }

    func testFromTextTrimsAndRejectsEmpty() {
        XCTAssertEqual(SiriRequest.fromText("  hola "), .ask("hola"))
        XCTAssertNil(SiriRequest.fromText(""))
    }

    func testParseTalkOpensListening() {
        XCTAssertEqual(parse("capri://talk"), .listen)
        XCTAssertEqual(parse("CAPRI://TALK"), .listen)
    }

    func testParseAskReadsAndDecodesText() {
        XCTAssertEqual(parse("capri://ask?text=hola%20mundo"), .ask("hola mundo"))
    }

    func testParseAskWithoutOrEmptyTextIsListen() {
        XCTAssertEqual(parse("capri://ask"), .listen)
        XCTAssertEqual(parse("capri://ask?text="), .listen)
    }

    func testParseRejectsOtherHostsAndSchemes() {
        XCTAssertNil(parse("capri://sleep/start"))
        XCTAssertNil(parse("capri://open"))
        XCTAssertNil(parse("https://talk"))
    }

    func testRoundTripAsk() {
        let original = "¿Qué hora es? 100% & más"
        let url = SiriRequest.ask(original).url!
        XCTAssertEqual(SiriRequest.parse(url), .ask(original))
    }

    func testRoundTripListen() {
        let url = SiriRequest.listen.url!
        XCTAssertEqual(SiriRequest.parse(url), .listen)
    }
}
