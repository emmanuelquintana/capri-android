import XCTest
@testable import Capri

/// Notas de la 1.18.0 en iPhone: sin el reloj ni el modo coche, y con lo que solo trae iPhone, en los 9 idiomas.
final class NewsChangelog118Tests: XCTestCase {
    private func release(lines: Int) -> NewsRelease {
        NewsRelease(id: "1.18.0", lines: (0..<lines).map {
            NewsChange(id: $0, text: $0 == 0 ? "**Novedades**" : "cambio \($0)", isHeading: $0 == 0)
        })
    }

    func testEveryLanguageHasTheFourIPhoneLines() {
        for lang in ["es", "en", "fr", "pt", "ru", "vi", "ja", "de", "it"] {
            XCTAssertEqual(NewsChangelog.iPhone118Extra[lang]?.count, 4, lang)
        }
    }

    func testDropsWatchAndCarModeAndAddsIPhoneLines() {
        let out = NewsChangelog.onlyWhatIPhoneHas(release(lines: 34), lang: "es")
        // 1 encabezado + 4 de iPhone + 26 cambios de Android que iPhone tiene
        XCTAssertEqual(out.lines.count, 31)
        XCTAssertFalse(out.lines.contains { $0.text == "cambio 11" || $0.text == "cambio 12" || $0.text == "cambio 17" || $0.text == "cambio 19" || $0.text == "cambio 22" })
        XCTAssertTrue(out.lines[1].text.contains("llámame"))
    }

    func testAnotherSizeIsLeftAlone() {
        XCTAssertEqual(NewsChangelog.onlyWhatIPhoneHas(release(lines: 5), lang: "es").lines.count, 5)
    }
}
