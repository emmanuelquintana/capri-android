import XCTest
@testable import Capri

/// (1.17.2) Los textos de las pantallas nativas de Ajustes salen en los 9 idiomas.
final class SettingsTextTests: XCTestCase {
    func testTableHasNineLanguagesPerText() {
        XCTAssertGreaterThan(L10n.table.count, 500)
        for (es, row) in L10n.table {
            for lang in L10n.langs {
                XCTAssertFalse((row[lang] ?? "").isEmpty, "\(lang) vacío para: \(es)")
            }
        }
    }

    func testTranslatesAndFallsBack() {
        XCTAssertEqual(L10n.t("Rendimiento", lang: "es"), "Rendimiento")
        XCTAssertNotEqual(L10n.t("Rendimiento", lang: "en"), "Rendimiento")
        XCTAssertEqual(L10n.t("texto que no existe en la tabla", lang: "de"), "texto que no existe en la tabla")
    }
}
