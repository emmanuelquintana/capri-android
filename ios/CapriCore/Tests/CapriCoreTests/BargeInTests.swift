import XCTest
@testable import CapriCore

/// Los mismos casos que app/src/test/.../BargeInTest.kt (la versión de Android).
final class BargeInTests: XCTestCase {
    private let spoken = "hola como estas, te cuento lo que pediste"

    func testNothingBeforeSixHundredMilliseconds() {
        XCTAssertEqual(BargeIn.classify("para", spoken: spoken, elapsedMs: 599), .none)
        XCTAssertEqual(BargeIn.classify("para", spoken: spoken, elapsedMs: 600), .stop)
    }

    func testEveryLanguageStopPhraseIsObeyed() {
        for (lang, phrases) in BargeIn.stopPhrases {
            for phrase in phrases {
                XCTAssertEqual(BargeIn.classify(phrase, spoken: spoken, elapsedMs: 1_000), .stop, "\(lang): \(phrase)")
            }
        }
    }

    func testEveryLanguageChangePhraseIsObeyed() {
        for (lang, phrases) in BargeIn.changePhrases {
            for phrase in phrases {
                XCTAssertEqual(BargeIn.classify(phrase, spoken: spoken, elapsedMs: 1_000), .change, "\(lang): \(phrase)")
            }
        }
    }

    func testPunctuationAndAccentsDoNotMatter() {
        XCTAssertEqual(BargeIn.classify("¡ESPÉRA!", spoken: spoken, elapsedMs: 1_000), .change)
        XCTAssertEqual(BargeIn.classify("Stop!", spoken: "hello there friend", elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("Tais-toi", spoken: "bonjour", elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("Стоп", spoken: "привет", elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("Dừng lại!", spoken: "xin chào", elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("止めて", spoken: "はい", elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("ちょっと待って", spoken: "はい", elapsedMs: 1_000), .change)
    }

    func testAFragmentOfAPhraseIsNotACommand() {
        XCTAssertEqual(BargeIn.classify("para mí", spoken: spoken, elapsedMs: 1_000), .none)
        XCTAssertEqual(BargeIn.classify("espera un momento", spoken: spoken, elapsedMs: 1_000), .none)
        XCTAssertEqual(BargeIn.classify("ya no", spoken: spoken, elapsedMs: 1_000), .none)
        XCTAssertEqual(BargeIn.classify("", spoken: spoken, elapsedMs: 1_000), .none)
        XCTAssertEqual(BargeIn.classify("   ", spoken: spoken, elapsedMs: 1_000), .none)
    }

    func testMoreThanFourWordsIsNotACommand() {
        XCTAssertEqual(BargeIn.classify("por favor para de hablar ahora mismo", spoken: spoken, elapsedMs: 1_000), .none)
    }

    func testAPhraseInsideHerOwnWordsIsHerEcho() {
        XCTAssertEqual(BargeIn.classify("para", spoken: "bueno, para ti es facil", elapsedMs: 1_000), .none)
        XCTAssertEqual(BargeIn.classify("ya", spoken: "ya casi termino", elapsedMs: 1_000), .none)
        XCTAssertEqual(BargeIn.classify("espera", spoken: "espera un momento, por favor", elapsedMs: 1_000), .none)
        // una palabra que solo está dentro de otra no es su eco
        XCTAssertEqual(BargeIn.classify("para", spoken: "puedes parar cuando quieras", elapsedMs: 1_000), .stop)
        // el japonés no tiene espacios: lo suyo que contiene la frase es el eco
        XCTAssertEqual(BargeIn.classify("やめて", spoken: "はい、やめて下さい", elapsedMs: 1_000), .none)
    }

    func testHerNameFirstIsAlwaysObeyed() {
        XCTAssertEqual(BargeIn.classify("Capri, para", spoken: spoken, elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("Capri para", spoken: "bueno, para ti", elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("Capri espera", spoken: spoken, elapsedMs: 1_000), .change)
        XCTAssertEqual(BargeIn.classify("капри стоп", spoken: spoken, elapsedMs: 1_000), .stop)
        XCTAssertEqual(BargeIn.classify("カプリ、やめて", spoken: spoken, elapsedMs: 1_000), .stop)
        // su nombre solo no es una orden aquí: eso es el camino del nombre
        XCTAssertEqual(BargeIn.classify("Capri", spoken: spoken, elapsedMs: 1_000), .none)
    }
}
