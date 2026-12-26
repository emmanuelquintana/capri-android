import XCTest
@testable import Capri

/// (1.17.1) «Activado / Desactivado» sale en el idioma de la app, no siempre en español.
final class OnOffTextTests: XCTestCase {
    private let langs = ["es", "en", "fr", "pt", "ru", "vi", "ja", "de", "it"]

    func testEveryLanguageHasOnAndOff() {
        for lang in langs {
            let on = Ui17Text.text(.on, lang: lang)
            let off = Ui17Text.text(.off, lang: lang)
            XCTAssertFalse(on.isEmpty, "Falta «activado» en \(lang)")
            XCTAssertFalse(off.isEmpty, "Falta «desactivado» en \(lang)")
            XCTAssertNotEqual(on, off, "«activado» y «desactivado» iguales en \(lang)")
        }
    }

    func testEnglishIsNotSpanish() {
        XCTAssertEqual(Ui17Text.text(.on, lang: "en"), "On")
        XCTAssertEqual(Ui17Text.text(.off, lang: "en"), "Off")
        XCTAssertEqual(Ui17Text.text(.on, lang: "es"), "Activado")
        XCTAssertEqual(Ui17Text.text(.off, lang: "es"), "Desactivado")
    }

    /// Sin traducción cae a inglés (no a español).
    func testUnknownLanguageFallsBackToEnglish() {
        XCTAssertEqual(Ui17Text.text(.on, lang: "xx"), "On")
    }
}
